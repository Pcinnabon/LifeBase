"""What a connected assistant can do, as tools with names, descriptions and schemas.

A tool is a thin cover over one operation of the API: its schema is built from the OpenAPI
schema of that operation, and a call becomes a request to it with the assistant's own token.
So a tool can never do more than the API allows this connection, and it cannot fall behind.
Two tools have code of their own: `send_statement` (a file does not fit into a tool) and
`delete` (it shows first what would be gone).

To give assistants a new operation: add it to `access.OPERATIONS` and to `TOOLS`.
"""

import hashlib
import hmac
import json
from collections.abc import Mapping
from dataclasses import dataclass
from time import time
from typing import Any
from urllib.parse import quote

import httpx2
from fastapi import FastAPI

from app.core.config import Settings
from app.models import AssistantPermission
from app.services.assistants.access import DELETE, OPERATIONS, WRITE
from app.services.assistants.connections import Caller, issue_upload_pass
from app.services.assistants.guide import full_guide

# A preview of what a deletion takes away is good for this long.
CONFIRM_SECONDS = 600


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    # The operation of the API behind it; null: code of its own.
    operation: str | None = None
    permission: AssistantPermission = AssistantPermission.EXPENSES_READ
    schema: dict[str, Any] | None = None


@dataclass(frozen=True)
class Result:
    status: int
    data: Any

    @property
    def is_error(self) -> bool:
        return self.status >= 400


def _tool(name: str, operation: str, description: str) -> Tool:
    return Tool(name, description, operation, OPERATIONS[operation])


TOOLS: tuple[Tool, ...] = (
    Tool(
        "read_guide",
        "How to work with LifeBase: statements step by step, receipts, questions, deleting. "
        "Read it once before you add or change anything.",
        schema={"type": "object", "properties": {}, "additionalProperties": False},
    ),
    _tool(
        "get_overview",
        "get_expense_overview",
        "A month at a glance: spent and earned, by category with limits, by day, against the "
        "month before, monthly payments, how many questions are open.",
    ),
    _tool(
        "list_transactions",
        "list_expense_transactions",
        "Purchases, income and transfers, the newest first. Filter by month, kind, category, "
        "shop (`key`) or words (`q`). `total` says how many there are in all pages.",
    ),
    _tool(
        "get_transaction",
        "get_expense_transaction",
        "One transaction with its receipt and products.",
    ),
    _tool(
        "add_transaction",
        "create_expense_transaction",
        "Write down one purchase or income by hand. Not for receipts and statements: they "
        "have tools of their own.",
    ),
    _tool(
        "update_transaction",
        "update_expense_transaction",
        "Correct a transaction: its kind, category, name or note; the date and the sum only "
        "of one written by hand. `remember` teaches the section for the same shop, `past` "
        "changes earlier ones too: use them only when the member wants that.",
    ),
    _tool(
        "list_questions",
        "list_expense_questions",
        "What the section does not know: transfers to people, unknown operations, new shops.",
    ),
    _tool(
        "answer_question",
        "answer_expense_question",
        "Answer one question by its `key`. The answer is remembered for the next ones unless "
        "`remember` is false. Ask the member about people and transfers, never guess them.",
    ),
    _tool("undo_answer", "undo_expense_answer", "Take an answer back: its question is open again."),
    _tool("list_rules", "list_expense_rules", "What the section has learned from answers."),
    _tool("update_rule", "update_expense_rule", "Change a remembered answer."),
    _tool(
        "list_categories",
        "list_expense_categories",
        "Categories with their monthly limits. `name` is null for a starting one: use `code`.",
    ),
    _tool("add_category", "create_expense_category", "Add a category."),
    _tool("update_category", "update_expense_category", "Rename a category or set its limit."),
    _tool("list_shops", "list_expense_sellers", "Shops: how much was spent at each in a period."),
    _tool(
        "get_shop",
        "get_expense_seller",
        "One shop for all time: by month, what was bought there, the purchases.",
    ),
    _tool("list_products", "list_expense_products", "Products of receipts: spent on each."),
    _tool("get_product", "get_expense_product", "One product: its prices and purchases over time."),
    _tool("update_product", "update_expense_product", "Name a product or give it a category."),
    _tool(
        "get_receipt_format",
        "get_expense_receipts_request",
        "The format in which `check_receipts` takes receipts, with the member's categories.",
    ),
    _tool(
        "check_receipts",
        "check_expense_receipts",
        "Step 1 of adding receipts you have read from photos: send them as JSON text, get them "
        "back understood, with categories and a mark `here` on ones added before. Stores "
        "nothing.",
    ),
    _tool(
        "add_receipts",
        "add_expense_receipts",
        "Step 2: add the receipts `check_receipts` has returned, without `known` and `here`. "
        "Each joins its purchase of a statement when there is one.",
    ),
    _tool(
        "add_receipt_by_link",
        "add_expense_receipt",
        "Add a fiscal receipt by the link in its QR code. Better than a photo when there is "
        "one: every product is exact.",
    ),
    Tool(
        "send_statement",
        "Step 1 of adding a bank statement: a ready command that sends the PDF from your "
        "shell. The member's file goes to their LifeBase and waits there for a day. Without a "
        "shell that reaches LifeBase, ask the member to send the file on the website.",
        permission=WRITE,
        schema={"type": "object", "properties": {}, "additionalProperties": False},
    ),
    _tool(
        "list_waiting_statements",
        "list_expense_waiting_statements",
        "Statements that were sent and wait to be added.",
    ),
    _tool(
        "add_statement",
        "add_expense_waiting_statement",
        "Step 2: add a waiting statement. `partly` means that something could not be read and "
        "nothing was added: `lines`, `gap_minor` and `request` say what is missing.",
    ),
    _tool(
        "read_statement_text",
        "read_expense_waiting_statement",
        "The words of a waiting statement, in parts, to find what is missing.",
    ),
    _tool(
        "check_statement_answer",
        "check_expense_waiting_statement",
        "Step 3, after `partly`: try the operations you have found. Only those the file "
        "itself confirms count. Then call `add_statement` with the same `answer`.",
    ),
    _tool("list_banks", "list_expense_banks", "Banks whose statements can be read."),
    _tool(
        "get_bank_format",
        "get_expense_bank_request",
        "How to describe the statement of a bank that is not in the list.",
    ),
    _tool(
        "check_bank",
        "check_expense_waiting_bank",
        "Try your description of a new bank on a waiting statement: what would be read, and "
        "whether it agrees with the bank's own totals. Stores nothing.",
    ),
    _tool(
        "add_bank",
        "add_expense_bank",
        "Keep the `template` that `check_bank` has returned. Then add the statement with the "
        "`bank` you get.",
    ),
    _tool(
        "drop_statement",
        "drop_expense_waiting_statement",
        "Forget a waiting statement: the file is deleted, nothing is added.",
    ),
    _tool("list_statements", "list_expense_statements", "Statements added before."),
    Tool(
        "delete",
        "Delete something for good. The first call deletes nothing: it shows what would be "
        "gone and gives `confirm`. Show that to the member, and call again with `confirm` only "
        "after they say yes to exactly this.",
        permission=DELETE,
        schema={
            "type": "object",
            "properties": {
                "what": {
                    "type": "string",
                    "enum": [
                        "transaction",
                        "receipt",
                        "statement",
                        "category",
                        "rule",
                        "bank",
                    ],
                    "description": "`receipt` leaves the purchase when a statement has it; "
                    "`statement` takes back everything it added.",
                },
                "id": {
                    "type": "string",
                    "description": "Its id; for a receipt the id of its transaction.",
                },
                "confirm": {
                    "type": "string",
                    "description": "From the first call, after the member's yes.",
                },
            },
            "required": ["what", "id"],
            "additionalProperties": False,
        },
    ),
)
_BY_NAME = {tool.name: tool for tool in TOOLS}


# ---- Schemas from OpenAPI ----


def _inlined(schema: Any, parts: Mapping[str, Any]) -> Any:
    """Without references: not every assistant follows them."""
    if isinstance(schema, list):
        return [_inlined(one, parts) for one in schema]
    if not isinstance(schema, dict):
        return schema
    if "$ref" in schema:
        rest = {key: value for key, value in schema.items() if key != "$ref"}
        found = parts[schema["$ref"].rpartition("/")[2]]
        return _inlined({**found, **rest}, parts)
    return {
        # Titles only repeat the names. A property may be called "title", too.
        key: _inlined(value, parts)
        for key, value in schema.items()
        if key != "title" or not isinstance(value, str)
    }


@dataclass(frozen=True)
class Endpoint:
    """How to call an operation, and what it takes."""

    method: str
    path: str
    # Where every argument goes: "path", "query" or "body".
    places: dict[str, str]
    schema: dict[str, Any]
    # What the errors of this operation mean, by status.
    errors: dict[str, str]

    def takes_text(self, name: str) -> bool:
        found = self.schema["properties"][name]
        return "string" in {one.get("type") for one in [found, *found.get("anyOf", [])]}


def endpoints(app: FastAPI) -> dict[str, Endpoint]:
    """Every operation an assistant may use, from the schema of this application."""
    cached: dict[str, Endpoint] | None = getattr(app.state, "assistant_endpoints", None)
    if cached is not None:
        return cached
    document = app.openapi()
    parts = document["components"]["schemas"]
    found = {}
    for path, methods in document["paths"].items():
        for method, operation in methods.items():
            if operation.get("operationId") not in OPERATIONS:
                continue
            properties: dict[str, Any] = {}
            required: list[str] = []
            places = {}
            for one in operation.get("parameters", []):
                name = one["name"]
                properties[name] = _inlined(one["schema"], parts)
                if "description" in one:
                    properties[name]["description"] = one["description"]
                places[name] = one["in"]
                if one.get("required"):
                    required.append(name)
            content = operation.get("requestBody", {}).get("content", {})
            if body := content.get("application/json"):
                schema = _inlined(body["schema"], parts)
                properties |= schema["properties"]
                required += schema.get("required", [])
                places |= dict.fromkeys(schema["properties"], "body")
            found[operation["operationId"]] = Endpoint(
                method=method.upper(),
                path=path,
                places=places,
                schema={
                    "type": "object",
                    "properties": properties,
                    **({"required": required} if required else {}),
                    "additionalProperties": False,
                },
                errors={
                    status: answer["description"]
                    for status, answer in operation["responses"].items()
                    if status[0] in "45"
                },
            )
    app.state.assistant_endpoints = found
    return found


def tools_of(caller: Caller) -> list[Tool]:
    """In one order every time, so a client can keep the list."""
    if caller.only is not None:
        return []
    return [tool for tool in TOOLS if tool.permission in caller.connection.permissions]


def schema_of(app: FastAPI, tool: Tool) -> dict[str, Any]:
    if tool.schema is not None:
        return tool.schema
    assert tool.operation is not None
    return endpoints(app)[tool.operation].schema


def find_tool(caller: Caller, name: str) -> Tool | None:
    tool = _BY_NAME.get(name)
    return tool if tool in tools_of(caller) else None


# ---- Calls ----


@dataclass(frozen=True)
class Call:
    """One call of an assistant: everything goes through the API with its own token."""

    app: FastAPI
    settings: Settings
    caller: Caller
    token: str

    async def run(self, tool: Tool, arguments: dict[str, Any]) -> Result:
        if tool.name == "read_guide":
            return Result(200, {"guide": full_guide(self.caller.user.locale)})
        if tool.name == "send_statement":
            return self._send_statement()
        if tool.name == "delete":
            return await self._delete(arguments)
        assert tool.operation is not None
        return await self._request(tool.operation, arguments)

    async def _request(self, operation: str, arguments: Mapping[str, Any]) -> Result:
        endpoint = endpoints(self.app)[operation]
        unknown = sorted(set(arguments) - set(endpoint.places))
        if unknown:
            answer = {"error": {"code": "validation_error"}, "unknown": unknown}
            return Result(422, {**answer, "takes": sorted(endpoint.places)})
        path, query, body = endpoint.path, {}, {}
        for name, value in arguments.items():
            match endpoint.places[name]:
                case "path":
                    path = path.replace("{" + name + "}", quote(str(value), safe=""))
                case "query":
                    if value is not None:
                        query[name] = json.dumps(value) if isinstance(value, bool) else str(value)
                case _ if endpoint.takes_text(name) and isinstance(value, dict | list):
                    # A template or an answer is text with JSON inside: assistants often send
                    # the JSON itself.
                    body[name] = json.dumps(value, ensure_ascii=False)
                case _:
                    body[name] = value
        if "{" in path:
            return Result(422, {"error": {"code": "validation_error"}, "missing": "id"})
        sends_body = "body" in endpoint.places.values()
        transport = httpx2.ASGITransport(app=self.app, raise_app_exceptions=False)
        async with httpx2.AsyncClient(
            transport=transport, base_url=self.settings.public_url, timeout=None
        ) as client:
            response = await client.request(
                endpoint.method,
                path,
                params=query,
                json=body if sends_body else None,
                headers={"Authorization": f"Bearer {self.token}"},
            )
        data: dict[str, Any] = response.json() if response.content else {"done": True}
        result = Result(response.status_code, data)
        if result.is_error and (meaning := endpoint.errors.get(str(response.status_code))):
            # The codes in words: an assistant has no translations of ours. A field in the wrong
            # shape is told by its details, not by what else this status may mean here.
            shape = data.get("error", {}).get("code") == "validation_error"
            if not shape or "validation_error" in meaning:
                data["meaning"] = meaning
        return result

    def _send_statement(self) -> Result:
        assert self.settings.secret_key is not None
        upload_pass = issue_upload_pass(self.caller.connection, self.settings.secret_key)
        path = endpoints(self.app)["list_expense_waiting_statements"].path
        address = self.settings.public_url + path
        return Result(
            200,
            {
                "command": f"curl -sS -H 'Authorization: Bearer {upload_pass}' "
                f"-F 'file=@statement.pdf;type=application/pdf' '{address}'",
                "note": "Put the path of the PDF in place of statement.pdf, one file at a "
                "time. The pass works for 15 minutes and for sending files only. The answer "
                "has an `id`: it is the `waiting_id` of the other tools.",
                "without_shell": f"{self.settings.public_url}/expenses/upload",
            },
        )

    # ---- Deleting ----

    def _confirmation(self, what: str, found_id: str, window: int) -> str:
        assert self.settings.secret_key is not None
        said = f"{self.caller.connection.id}:{what}:{found_id}:{window}"
        key = self.settings.secret_key.get_secret_value().encode()
        return hmac.new(key, said.encode(), hashlib.sha256).hexdigest()[:12]

    async def _find(self, operation: str, found_id: str) -> Any:
        """A record of a list by its id; a list without pages gives everything at once."""
        offset = 0
        while True:
            pages = "offset" in endpoints(self.app)[operation].places
            page = await self._request(operation, {"limit": 100, "offset": offset} if pages else {})
            if page.is_error:
                return None
            items = page.data["items"]
            for one in items:
                if one["id"] == found_id:
                    return one
            offset += len(items)
            if not items or not pages or offset >= page.data["total"]:
                return None

    async def _delete(self, arguments: Mapping[str, Any]) -> Result:
        what, found_id = str(arguments.get("what")), str(arguments.get("id"))
        lists = {
            "statement": ("list_expense_statements", "delete_expense_statement", "statement_id"),
            "category": ("list_expense_categories", "delete_expense_category", "category_id"),
            "rule": ("list_expense_rules", "delete_expense_rule", "rule_id"),
            "bank": ("list_expense_banks", "delete_expense_bank", "bank_id"),
        }
        target: Any
        if what in ("transaction", "receipt"):
            shown = await self._request("get_expense_transaction", {"transaction_id": found_id})
            target = None if shown.is_error else shown.data
            operation, name = "delete_expense_transaction", "transaction_id"
            if what == "receipt" and target is not None:
                target = target["receipt"]
                operation, name = "delete_expense_receipt", "receipt_id"
        elif what in lists:
            listed, operation, name = lists[what]
            target = await self._find(listed, found_id)
        else:
            return Result(422, {"error": {"code": "validation_error"}, "wrong": "what"})
        if target is None or target.get("own") is False:
            return Result(404, {"error": {"code": "expense_not_found"}})
        window = int(time()) // CONFIRM_SECONDS
        confirm = str(arguments.get("confirm") or "")
        good = [self._confirmation(what, found_id, one) for one in (window, window - 1)]
        if not any(hmac.compare_digest(confirm.encode(), one.encode()) for one in good):
            return Result(
                200,
                {
                    "deleted": False,
                    "would_delete": target,
                    "confirm": good[0],
                    "next": "Show this to the member. Call again with `confirm` only after "
                    "they say yes to deleting exactly this.",
                },
            )
        done = await self._request(operation, {name: target["id"]})
        return done if done.is_error else Result(200, {"deleted": True})
