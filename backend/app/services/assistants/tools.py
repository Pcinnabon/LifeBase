"""What a connected assistant can do, as tools with names, descriptions and schemas.

A tool is a thin cover over one operation of the API: its schema is built from the OpenAPI
schema of that operation, and a call becomes a request to it with the assistant's own token.
So a tool can never do more than the API allows this connection, and it cannot fall behind.
A few have code of their own: those that show first what would be gone or what a friend would
get, and those of Watchlists, which find an entry by the member's own words.

Every answer goes through `answers.py`, which leaves out what an assistant may not see.

To give assistants a new operation: add it to `access.OPERATIONS` and to the file of its
section in `catalog/`.
"""

import hashlib
import hmac
import json
import uuid
from collections.abc import AsyncIterator, Mapping
from dataclasses import dataclass
from time import time
from typing import Any
from urllib.parse import quote

import httpx2
from fastapi import FastAPI

from app.core.config import Settings
from app.models import AssistantPermission
from app.services.assistants.access import OPERATIONS
from app.services.assistants.answers import for_assistant
from app.services.assistants.catalog import TOOLS, deleting
from app.services.assistants.connections import BY_TOOL, CONFIRMED, Caller
from app.services.assistants.tool import Arguments, Result, Tool

__all__ = ["TOOLS", "Call", "Result", "Tool", "find_tool", "schema_of", "tools_of"]

# A preview of what a deletion takes away is good for this long.
CONFIRM_SECONDS = 600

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
    # Without any argument it is asked without a body at all.
    body_is_optional: bool
    # What the errors of this operation mean, by status.
    errors: dict[str, str]

    def takes_text(self, name: str) -> bool:
        found = self.schema["properties"][name]
        kinds = {one.get("type") for one in [found, *found.get("anyOf", [])]}
        return "string" in kinds and not kinds & {"object", "array"}


def _body_of(schema: dict[str, Any]) -> dict[str, Any]:
    """The object a request takes; null may stand beside it when it may be left out."""
    if "properties" in schema:
        return schema
    return next(one for one in schema["anyOf"] if "properties" in one)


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
            request_body = operation.get("requestBody", {})
            content = request_body.get("content", {})
            if body := content.get("application/json"):
                schema = _body_of(_inlined(body["schema"], parts))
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
                body_is_optional=not request_body.get("required", False),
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
    given = caller.connection.permissions
    return [tool for tool in TOOLS if tool.is_for(given)]


def _without(schema: Any, names: frozenset[str]) -> Any:
    """A schema without the arguments an assistant does not get."""
    if isinstance(schema, list):
        return [_without(one, names) for one in schema]
    if not isinstance(schema, dict):
        return schema
    left = {key: _without(value, names) for key, value in schema.items()}
    if isinstance(properties := schema.get("properties"), dict):
        left["properties"] = {
            name: _without(value, names) for name, value in properties.items() if name not in names
        }
        if "required" in schema:
            left["required"] = [name for name in schema["required"] if name not in names]
    return left


def _schema_of_choices(app: FastAPI, choices: Mapping[str, str]) -> dict[str, Any]:
    """What every one of the operations takes, and which of them it is."""
    schemas = [endpoints(app)[operation].schema for operation in choices.values()]
    properties = {"action": {"type": "string", "enum": list(choices)}}
    for schema in schemas:
        properties |= schema["properties"]
    needed = set.intersection(*(set(schema.get("required", [])) for schema in schemas))
    return {
        "type": "object",
        "properties": properties,
        "required": ["action", *(name for name in properties if name in needed)],
        "additionalProperties": False,
    }


def schema_of(app: FastAPI, tool: Tool, caller: Caller) -> dict[str, Any]:
    if tool.name == deleting.DELETE:
        return deleting.schema(caller.connection.permissions)
    if tool.schema is not None:
        return tool.schema
    if tool.choices is not None:
        schema = _schema_of_choices(app, tool.choices)
    else:
        assert tool.operation is not None
        schema = endpoints(app)[tool.operation].schema
    if tool.in_words:
        told = {
            name: {"type": "object", "description": words} for name, words in tool.in_words.items()
        }
        schema = {**schema, "properties": {**schema["properties"], **told}}
    if tool.page is not None:
        limit = {**schema["properties"]["limit"], "default": tool.page}
        schema = {**schema, "properties": {**schema["properties"], "limit": limit}}
    hidden = tool.hides | ({"id"} if tool.new_id else frozenset())
    return schema if not hidden else _without(schema, hidden)


def find_tool(caller: Caller, name: str) -> Tool | None:
    tool = _BY_NAME.get(name)
    return tool if tool in tools_of(caller) else None


# ---- Calls ----


def _named(value: Any, names: frozenset[str]) -> set[str]:
    """Which of these names stand in the arguments, at any depth."""
    if isinstance(value, list):
        return set().union(*(_named(one, names) for one in value))
    if not isinstance(value, Mapping):
        return set()
    return set(names & value.keys()).union(*(_named(one, names) for one in value.values()))


def _wrong(name: str, **more: Any) -> Result:
    return Result(422, {"error": {"code": "validation_error"}, "wrong": name, **more})


def _misfit(schema: Mapping[str, Any], arguments: Arguments) -> Result | None:
    """The arguments of a tool with code of its own: the ones it has, and every needed one."""
    takes = schema["properties"]
    for name in schema.get("required", []):
        if name not in arguments:
            return _wrong(name, missing=name)
    if unknown := sorted(arguments.keys() - takes.keys()):
        answer = {"error": {"code": "validation_error"}, "unknown": unknown}
        return Result(422, {**answer, "takes": sorted(takes)})
    return None


class StoppedError(Exception):
    """The API refused a request in the middle of a tool: its answer is the tool's."""

    def __init__(self, answer: Result) -> None:
        super().__init__(answer.status)
        self.answer = answer


@dataclass(frozen=True)
class Call:
    """One call of an assistant: everything goes through the API with its own token."""

    app: FastAPI
    settings: Settings
    caller: Caller
    token: str

    @property
    def permissions(self) -> frozenset[AssistantPermission]:
        return self.caller.connection.permissions

    async def run(self, tool: Tool, arguments: dict[str, Any]) -> Result:
        try:
            return await self._run(tool, arguments)
        except StoppedError as stopped:
            return stopped.answer

    async def _run(self, tool: Tool, arguments: dict[str, Any]) -> Result:
        if unknown := sorted(_named(arguments, tool.hides)):
            schema = schema_of(self.app, tool, self.caller)
            answer = {"error": {"code": "validation_error"}, "unknown": unknown}
            return Result(422, {**answer, "takes": sorted(schema["properties"])})
        if tool.schema is not None and (bad := _misfit(tool.schema, arguments)):
            return bad
        if tool.before is not None and (stop := await tool.before(self, arguments)):
            return stop
        if tool.run is not None:
            return await tool.run(self, arguments)
        operation = tool.operation
        if tool.choices is not None:
            arguments = dict(arguments)
            action = arguments.pop("action", None)
            if not isinstance(action, str) or action not in tool.choices:
                return _wrong("action", takes=list(tool.choices))
            operation = tool.choices[action]
        if tool.new_id:
            arguments = {**arguments, "id": str(uuid.uuid4())}
        if tool.page is not None:
            arguments = {"limit": tool.page, **arguments}
        assert operation is not None
        return await self.request(operation, arguments)

    async def request(self, operation: str, arguments: Arguments) -> Result:
        """Ask the API. What an assistant may not see is left out of the answer."""
        answer = await self.raw(operation, arguments)
        section = OPERATIONS[operation].section
        return Result(answer.status, for_assistant(section, answer.data, self.permissions))

    async def raw(self, operation: str, arguments: Arguments) -> Result:
        """The whole answer of the API, to decide by. Never goes to the assistant."""
        endpoint = endpoints(self.app)[operation]
        unknown = sorted(set(arguments) - set(endpoint.places))
        if unknown:
            answer = {"error": {"code": "validation_error"}, "unknown": unknown}
            return Result(422, {**answer, "takes": sorted(endpoint.places)})
        path, body = endpoint.path, {}
        query: dict[str, str | list[str]] = {}
        for name, value in arguments.items():
            match endpoint.places[name]:
                case "path" if str(value) in ("", ".", ".."):
                    # Would lead to another address.
                    return _wrong(name)
                case "path":
                    path = path.replace("{" + name + "}", quote(str(value), safe=""))
                case "query" if isinstance(value, list):
                    query[name] = [str(one) for one in value]
                case "query":
                    if value is not None:
                        query[name] = json.dumps(value) if isinstance(value, bool) else str(value)
                case _ if endpoint.takes_text(name) and isinstance(value, dict | list):
                    # Receipts are text with JSON inside: assistants often send the JSON itself.
                    body[name] = json.dumps(value, ensure_ascii=False)
                case _:
                    body[name] = value
        for name, place in endpoint.places.items():
            if place == "path" and name not in arguments:
                return _wrong(name, missing=name)
        sends_body = bool(body) or not endpoint.body_is_optional
        transport = httpx2.ASGITransport(app=self.app, raise_app_exceptions=False)
        before = BY_TOOL.set(True)
        try:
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
        finally:
            BY_TOOL.reset(before)
        if not response.content:
            # An answer without a body may not get one: a server breaks off a 204 with words.
            return Result(200, {"done": True})
        data: Any = response.json()
        result = Result(response.status_code, data)
        if result.is_error and (meaning := endpoint.errors.get(str(response.status_code))):
            # The codes in words: an assistant has no translations of ours. A field in the wrong
            # shape is told by its details, not by what else this status may mean here.
            shape = data.get("error", {}).get("code") == "validation_error"
            if not shape or "validation_error" in meaning:
                data["meaning"] = meaning
        return result

    async def every(self, operation: str, **arguments: Any) -> AsyncIterator[Any]:
        """The records of a list, page after page; a list without pages gives everything."""
        offset = 0
        pages = "offset" in endpoints(self.app)[operation].places
        while True:
            more = {"limit": 100, "offset": offset} if pages else {}
            page = await self.request(operation, {**arguments, **more})
            if page.is_error:
                raise StoppedError(page)
            for one in page.data["items"]:
                yield one
            offset += len(page.data["items"])
            if not page.data["items"] or not pages or offset >= page.data["total"]:
                return

    # ---- Asking first ----

    async def confirmed(self, operation: str, arguments: Arguments) -> Result:
        """The only way to an operation that deletes (`Caller.may`)."""
        before = CONFIRMED.set(True)
        try:
            return await self.request(operation, arguments)
        finally:
            CONFIRMED.reset(before)

    def _confirmation(self, what: str, window: int) -> str:
        assert self.settings.secret_key is not None
        said = f"{self.caller.connection.id}:{what}:{window}"
        key = self.settings.secret_key.get_secret_value().encode()
        return hmac.new(key, said.encode(), hashlib.sha256).hexdigest()[:12]

    def question(self, what: str, given: Any, shown: dict[str, Any]) -> Result | None:
        """What to ask the member first, or null when `given` is the code of this question.
        The code is for exactly what was shown: when that has changed, the question is new."""
        what += ":" + json.dumps(shown, sort_keys=True)
        window = int(time()) // CONFIRM_SECONDS
        good = [self._confirmation(what, one) for one in (window, window - 1)]
        confirm = str(given or "").encode()
        if any(hmac.compare_digest(confirm, one.encode()) for one in good):
            return None
        return Result(
            200,
            {
                **shown,
                "confirm": good[0],
                "next": "Nothing has changed yet. Show this to the member. Call again with "
                "`confirm` only after they say yes to exactly this.",
            },
        )
