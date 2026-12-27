"""Assistants a member connects: keys, links (OAuth), tools over MCP and plain requests, and
above all what an assistant cannot do. Everything here is made up."""

import base64
import hashlib
import json
from collections.abc import Callable
from datetime import timedelta
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import select, update
from sqlalchemy.orm import Session

import app.main as main
from app.core.config import REPO_ROOT, get_settings
from app.models import AssistantAction, AssistantConnection, ExpenseWaitingStatement
from app.models.common import utc_now
from app.routers import mcp
from app.services.assistants import connections, sign_in, tools
from app.services.assistants.access import OPERATIONS, OWN_OPERATIONS
from app.services.assistants.guide import MAX_SHORT_GUIDE, short_guide
from app.services.expenses import waiting
from tests.conftest import TEST_SECRET_KEY, SignedInUser

API = "/api/v1"
TOOLS = f"{API}/assistant/tools"
SEED = REPO_ROOT / "seed" / "expenses"
FREEDOM = (SEED / "statement-freedom.pdf").read_bytes()
OTHER_BANK = (SEED / "statement-other.pdf").read_bytes()
ALL = ["expenses:read", "expenses:write", "expenses:delete"]
CLAUDE = "https://claude.ai/api/mcp/auth_callback"
VERIFIER = "made-up-verifier-made-up-verifier-made-up-verifier"
CHALLENGE = (
    base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()
)
Headers = dict[str, str]


@pytest.fixture
def client(
    make_client: Callable[[], TestClient], auth_settings: None, db_session: Session
) -> TestClient:
    return make_client()


def bearer(token: str) -> Headers:
    return {"Authorization": f"Bearer {token}"}


def make_key(
    client: TestClient, user: SignedInUser, permissions: list[str] | None = None
) -> dict[str, Any]:
    response = client.post(
        f"{API}/assistant/connections",
        json={"name": "Claude Code", "permissions": permissions or ALL},
        headers=user.headers,
    )
    assert response.status_code == 201, response.text
    created: dict[str, Any] = response.json()
    return created


@pytest.fixture
def key(client: TestClient, user_a: SignedInUser) -> Headers:
    return bearer(make_key(client, user_a)["key"])


def use(client: TestClient, key: Headers, tool: str, /, **arguments: Any) -> Any:
    response = client.post(f"{API}/assistant/tools/{tool}", json=arguments, headers=key)
    assert response.status_code < 400, response.text
    return response.json()


def rpc(
    client: TestClient, key: Headers, method: str, more: Headers | None = None, **params: Any
) -> Any:
    return client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params},
        headers={**key, **(more or {})},
    )


def add_coffee(client: TestClient, headers: Headers) -> str:
    response = client.post(
        f"{API}/expenses/transactions",
        json={"date": "2026-12-01", "amount_minor": 90000, "name": "Coffee House"},
        headers=headers,
    )
    assert response.status_code == 201, response.text
    created: str = response.json()["id"]
    return created


# ---- What an assistant may do ----


def test_everything_but_the_listed_operations_is_closed(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    """Every operation of the API with a key that has every permission."""
    paths = client.get("/openapi.json").json()["paths"]
    closed = 0
    for path, methods in paths.items():
        for method, operation in methods.items():
            if not operation.get("security"):
                continue
            name = operation["operationId"]
            if name in OPERATIONS or name in OWN_OPERATIONS:
                assert path.startswith((f"{API}/expenses", f"{API}/assistant/tools")), name
                continue
            response = client.request(
                method.upper(), path.replace("{", "").replace("}", ""), headers=key
            )
            assert response.status_code == 403, (name, response.text)
            assert response.json()["error"]["code"] == "assistant_not_allowed", name
            closed += 1
    assert closed > 100


def test_every_operation_of_expenses_is_decided_about(client: TestClient) -> None:
    """A new endpoint of the section is given to assistants or left out on purpose."""
    named = {
        operation["operationId"]
        for path, methods in client.get("/openapi.json").json()["paths"].items()
        if path.startswith(f"{API}/expenses")
        for operation in methods.values()
    }
    assert named == set(OPERATIONS)


@pytest.mark.parametrize(
    ("permissions", "read", "write", "delete"),
    [
        (["expenses:read"], 200, 403, 403),
        (["expenses:read", "expenses:write"], 200, 201, 403),
        # Whoever may delete has to see what: reading comes with it.
        (["expenses:delete"], 200, 403, 204),
        (ALL, 200, 201, 204),
    ],
)
def test_the_member_chooses_what_an_assistant_may_do(
    client: TestClient,
    user_a: SignedInUser,
    permissions: list[str],
    read: int,
    write: int,
    delete: int,
) -> None:
    transaction_id = add_coffee(client, user_a.headers)
    key = bearer(make_key(client, user_a, permissions)["key"])
    path = f"{API}/expenses/transactions"
    body = {"date": "2026-12-01", "amount_minor": 100, "name": "Shop"}

    assert client.get(path, headers=key).status_code == read
    assert client.post(path, json=body, headers=key).status_code == write
    assert client.delete(f"{path}/{transaction_id}", headers=key).status_code == delete

    offered = {one["name"] for one in use_list(client, key)}
    assert ("add_transaction" in offered) == (write == 201)
    assert ("delete" in offered) == (delete == 204)
    refused = client.post(f"{API}/assistant/tools/nothing", json={}, headers=key)
    assert refused.status_code == 404


def use_list(client: TestClient, key: Headers) -> list[dict[str, Any]]:
    response = client.get(f"{API}/assistant/tools", headers=key)
    assert response.status_code == 200, response.text
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def test_an_assistant_sees_only_its_member(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    theirs = add_coffee(client, user_b.headers)
    file = {"file": ("b.pdf", FREEDOM, "application/pdf")}
    path = f"{API}/expenses/waiting-statements"
    waits = client.post(path, files=file, headers=user_b.headers).json()["id"]

    assert use(client, key, "list_transactions")["total"] == 0
    assert use(client, key, "list_waiting_statements")["total"] == 0
    for name, arguments in (
        ("get_transaction", {"transaction_id": theirs}),
        ("update_transaction", {"transaction_id": theirs, "note": "mine"}),
        ("delete", {"what": "transaction", "id": theirs}),
        ("add_statement", {"waiting_id": waits}),
        ("read_statement_text", {"waiting_id": waits}),
        ("check_statement_answer", {"waiting_id": waits, "answer": '{"operations": []}'}),
        ("check_bank", {"waiting_id": waits, "template": "{}"}),
        ("drop_statement", {"waiting_id": waits}),
    ):
        response = client.post(f"{API}/assistant/tools/{name}", json=arguments, headers=key)
        assert response.status_code == 404, (name, response.text)

    mine = client.get(f"{API}/assistant/connections", headers=user_a.headers).json()
    [connection] = mine["items"]
    for method, end in (("GET", "/actions"), ("DELETE", "")):
        address = f"{API}/assistant/connections/{connection['id']}{end}"
        assert client.request(method, address, headers=user_b.headers).status_code == 404
    listed = client.get(f"{API}/assistant/connections", headers=user_b.headers).json()
    assert (listed["total"], listed["address"]) == (0, "http://localhost:5173/mcp")


# ---- Keys ----


def test_a_key_is_shown_once_and_stored_as_a_hash(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    created = make_key(client, user_a, ["expenses:write"])
    key = created["key"]
    assert key.startswith("lbk_") and created["text"].count(key) >= 2
    assert "{{" not in created["text"]
    assert created["connection"]["permissions"] == ["expenses:read", "expenses:write"]

    [row] = db_session.scalars(select(AssistantConnection))
    assert row.token_hash == hashlib.sha256(key.encode()).hexdigest()
    listed = client.get(f"{API}/assistant/connections", headers=user_a.headers).text
    assert key not in listed and "hash" not in listed


def test_a_key_ends(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    created = make_key(client, user_a)
    key = bearer(created["key"])
    path = f"{API}/expenses/overview"
    assert client.get(path, headers=key).status_code == 200
    listed = client.get(f"{API}/assistant/connections", headers=user_a.headers).json()
    assert listed["items"][0]["last_used_at"] is not None

    past = utc_now() - timedelta(minutes=1)
    db_session.execute(update(AssistantConnection).values(expires_at=past))
    db_session.commit()
    assert client.get(path, headers=key).status_code == 401
    assert connections.purge(db_session) == 1
    db_session.commit()

    created = make_key(client, user_a)
    key = bearer(created["key"])
    address = f"{API}/assistant/connections/{created['connection']['id']}"
    assert client.delete(address, headers=key).status_code == 403
    assert client.delete(address, headers=user_a.headers).status_code == 204
    assert client.get(path, headers=key).status_code == 401
    assert client.get(path, headers=bearer("lbk_made-up")).status_code == 401


def test_a_disabled_or_leaving_member_has_no_assistants(
    client: TestClient, key: Headers, user_a: SignedInUser, db_session: Session
) -> None:
    path = f"{API}/expenses/overview"
    user_a.user.deletion_scheduled_at = utc_now()
    db_session.commit()
    assert client.get(path, headers=key).json()["error"]["code"] == "account_pending_deletion"
    user_a.user.deletion_scheduled_at = None
    user_a.user.is_active = False
    db_session.commit()
    assert client.get(path, headers=key).status_code == 401


def test_limits(
    make_client: Callable[[], TestClient], user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_ASSISTANT_CONNECTIONS", "1")
    monkeypatch.setenv("RATE_LIMIT_ASSISTANT", "2/1h")
    client = make_client()
    key = bearer(make_key(client, user_a)["key"])
    more = client.post(
        f"{API}/assistant/connections",
        json={"name": "Second", "permissions": ALL},
        headers=user_a.headers,
    )
    assert more.json()["error"]["code"] == "assistant_limit_reached"
    codes = [client.get(f"{API}/expenses/overview", headers=key).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


# ---- Tools ----


def test_tools_take_what_the_operation_takes(client: TestClient, key: Headers) -> None:
    listed = {one["name"]: one for one in use_list(client, key)}
    assert list(listed) == [tool.name for tool in tools.TOOLS]
    assert "$ref" not in json.dumps(listed)
    schema = listed["add_transaction"]["input_schema"]
    assert set(schema["required"]) == {"date", "amount_minor"}
    assert "transaction_id" in listed["update_transaction"]["input_schema"]["required"]
    wrong = client.post(f"{TOOLS}/add_statement", json={"statement_id": "x"}, headers=key)
    assert wrong.json()["unknown"] == ["statement_id"]
    assert "waiting_id" in wrong.json()["takes"]
    # A tool of the list that nothing runs, or an operation nobody can reach, is a mistake;
    # the ones without a tool take a file or are the same as another tool.
    used = {tool.operation for tool in tools.TOOLS if tool.operation}
    without = {
        "get_expense_suggestions",
        "keep_expense_waiting_statement",
        "upload_expense_statement",
        "check_expense_statement",
        "check_expense_bank",
        "merge_expense_products",
        "delete_expense_transaction",
        "delete_expense_receipt",
        "delete_expense_statement",
        "delete_expense_bank",
        "delete_expense_rule",
        "delete_expense_category",
    }
    assert used == set(OPERATIONS) - without


def test_an_assistant_writes_reads_and_corrects(client: TestClient, key: Headers) -> None:
    added = use(client, key, "add_transaction", date="2026-12-01", amount_minor=90000, name="Cafe")
    categories = use(client, key, "list_categories")["items"]
    coffee = next(one["id"] for one in categories if one["code"] == "cafes")
    changed = use(client, key, "update_transaction", transaction_id=added["id"], category_id=coffee)
    assert (changed["category_id"], changed["amount_minor"]) == (coffee, -90000)
    found = use(client, key, "list_transactions", month="2026-12", without_category=False)
    assert [one["name"] for one in found["items"]] == ["Cafe"]
    assert use(client, key, "get_overview", month="2026-12")["spent_minor"] == 90000

    wrong = client.post(
        f"{API}/assistant/tools/add_transaction",
        json={"date": "2999-01-01", "amount_minor": 1, "name": "Cafe"},
        headers=key,
    )
    assert wrong.status_code == 422
    assert wrong.json()["error"]["code"] == "expense_future_date"
    assert "not come yet" in wrong.json()["meaning"]
    for arguments in ({"no_such": 1}, {}):
        path = f"{API}/assistant/tools/get_transaction"
        assert client.post(path, json=arguments, headers=key).status_code == 422
    assert "send_statement" in use(client, key, "read_guide")["guide"]


def test_an_assistant_brings_receipts(client: TestClient, key: Headers) -> None:
    assert "lifebase.receipts" in use(client, key, "get_receipt_format")["text"]
    receipt = {
        "seller": "Corner Shop",
        "date": "2026-12-01",
        "total": 1870,
        "payment": "cash",
        "items": [{"name": "Milk", "quantity": 2, "total": 1870}],
    }
    text = json.dumps({"format": "lifebase.receipts", "receipts": [receipt]})
    [read] = use(client, key, "check_receipts", text=text)["receipts"]
    assert (read["total_minor"], read.pop("known"), read.pop("here")) == (187000, False, False)
    assert use(client, key, "add_receipts", receipts=[read])["added"] == 1
    assert use(client, key, "add_receipts", receipts=[read])["skipped"] == 1
    assert use(client, key, "check_receipts", text=text)["receipts"][0]["here"] is True


def test_a_field_in_the_wrong_shape_is_told_by_its_details(
    client: TestClient, key: Headers
) -> None:
    answer = client.post(f"{TOOLS}/add_receipts", json={"receipts": [{}]}, headers=key).json()
    assert answer["error"]["details"]
    assert "meaning" not in answer


def test_deleting_shows_first(client: TestClient, key: Headers, user_a: SignedInUser) -> None:
    first, second = add_coffee(client, user_a.headers), add_coffee(client, user_a.headers)
    asked = use(client, key, "delete", what="transaction", id=first)
    assert (asked["deleted"], asked["would_delete"]["name"]) == (False, "Coffee House")
    # A yes to one thing is not a yes to another.
    other = use(client, key, "delete", what="transaction", id=second, confirm=asked["confirm"])
    assert other["deleted"] is False
    assert use(client, key, "list_transactions")["total"] == 2
    done = use(client, key, "delete", what="transaction", id=first, confirm=asked["confirm"])
    assert done == {"deleted": True}
    assert use(client, key, "list_transactions")["total"] == 1


def test_deleting_from_lists(client: TestClient, key: Headers) -> None:
    category = use(client, key, "add_category", name="Hobby")["id"]
    asked = use(client, key, "delete", what="category", id=category)
    assert asked["would_delete"]["name"] == "Hobby"
    use(client, key, "delete", what="category", id=category, confirm=asked["confirm"])
    names = [one["name"] for one in use(client, key, "list_categories")["items"]]
    assert "Hobby" not in names
    for arguments, status in (
        ({"what": "category", "id": category}, 404),
        # A bank the section knows is nobody's to delete.
        ({"what": "bank", "id": "freedom"}, 404),
        ({"what": "receipt", "id": category}, 404),
        ({"what": "account", "id": category}, 422),
    ):
        response = client.post(f"{API}/assistant/tools/delete", json=arguments, headers=key)
        assert response.status_code == status, arguments


# ---- Statements ----


def upload_pass(client: TestClient, key: Headers) -> Headers:
    command = use(client, key, "send_statement")["command"]
    return bearer(command.partition("Bearer ")[2].partition("'")[0])


def send(client: TestClient, headers: Headers, data: bytes, **form: str) -> Any:
    files = {"file": ("statement.pdf", data, "application/pdf")}
    path = f"{API}/expenses/waiting-statements"
    return client.post(path, files=files, data=form, headers=headers)


def test_a_statement_from_the_file_to_the_transactions(
    client: TestClient, key: Headers, db_session: Session
) -> None:
    sent = send(client, upload_pass(client, key), FREEDOM)
    assert sent.status_code == 201, sent.text
    waiting_id = sent.json()["id"]
    text = use(client, key, "read_statement_text", waiting_id=waiting_id)
    assert text["next"] is None and " KZT " in text["text"]
    added = use(client, key, "add_statement", waiting_id=waiting_id, bank="freedom")
    assert added["status"] == "added" and added["added"] > 0
    assert use(client, key, "list_transactions")["total"] == added["added"]
    # The file is gone together with the need for it.
    assert db_session.scalars(select(ExpenseWaitingStatement)).all() == []
    again = send(client, key, FREEDOM).json()["id"]
    assert use(client, key, "add_statement", waiting_id=again)["added"] == 0


def test_a_statement_read_in_part_waits_for_the_rest(
    client: TestClient, key: Headers, monkeypatch: pytest.MonkeyPatch
) -> None:
    from tests.test_expense_statements import KOFE, MISPRINT, SHOP, WORDS, found, text_of

    monkeypatch.setattr(
        "app.services.expenses.banks.parse_statements",
        lambda data, bank: __import__(
            "app.services.expenses.statements", fromlist=["parse_text"]
        ).parse_text(WORDS, data.decode().removeprefix("%PDF")),
    )
    waiting_id = send(client, key, f"%PDF{text_of(SHOP, MISPRINT)}".encode()).json()["id"]
    partly = use(client, key, "add_statement", waiting_id=waiting_id)
    assert (partly["status"], partly["added"], partly["gap_minor"]) == ("partly", 0, 390000)
    assert use(client, key, "list_transactions")["total"] == 0

    invented = json.dumps(found({**KOFE, "amount": -5000}))
    checked = use(client, key, "check_statement_answer", waiting_id=waiting_id, answer=invented)
    assert (checked["problem"], len(checked["refused"])) == ("nothing_new", 1)
    answer = json.dumps(found(KOFE))
    checked = use(client, key, "check_statement_answer", waiting_id=waiting_id, answer=answer)
    assert (checked["whole"], checked["found_total"]) == (True, 1)
    added = use(client, key, "add_statement", waiting_id=waiting_id, answer=answer)
    assert (added["status"], added["added"]) == ("added", 2)


def test_an_assistant_teaches_a_new_bank(client: TestClient, key: Headers) -> None:
    template = (SEED / "template-other.json").read_text(encoding="utf-8")
    waiting_id = send(client, key, OTHER_BANK).json()["id"]
    assert "lifebase.bank" in use(client, key, "get_bank_format")["text"]
    wrong = use(client, key, "check_bank", waiting_id=waiting_id, template="{}")
    assert wrong["problem"] == "foreign"
    checked = use(client, key, "check_bank", waiting_id=waiting_id, template=template)
    assert checked["whole"] is True
    # The same description as JSON, not as text with JSON inside, is understood too.
    as_json = json.loads(template)
    assert use(client, key, "check_bank", waiting_id=waiting_id, template=as_json) == checked
    bank = use(client, key, "add_bank", template=checked["template"])["id"]
    added = use(client, key, "add_statement", waiting_id=waiting_id, bank=bank)
    assert (added["status"], added["added"]) == ("added", checked["count"])


def test_a_pass_for_files_opens_nothing_else(
    client: TestClient, user_a: SignedInUser, key: Headers
) -> None:
    given = upload_pass(client, key)
    for method, path in (
        ("GET", "/expenses/overview"),
        ("GET", "/expenses/waiting-statements"),
        ("POST", "/expenses/transactions"),
        ("GET", "/assistant/tools"),
        ("GET", "/auth/me"),
    ):
        assert client.request(method, API + path, headers=given).status_code == 403, path
    # It ends together with the connection.
    [connection] = client.get(f"{API}/assistant/connections", headers=user_a.headers).json()[
        "items"
    ]
    client.delete(f"{API}/assistant/connections/{connection['id']}", headers=user_a.headers)
    assert send(client, given, FREEDOM).status_code == 401
    assert send(client, bearer("lbu_made-up"), FREEDOM).status_code == 401


def test_waiting_files_are_few_and_short_lived(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    assert send(client, user_a.headers, b"not a pdf").json()["error"]["code"] == "statement_unknown"
    assert send(client, user_a.headers, FREEDOM, bank="nobody").status_code == 404
    codes = {send(client, user_a.headers, FREEDOM).status_code for _ in range(waiting.MAX_WAITING)}
    assert codes == {201}
    full = send(client, user_a.headers, FREEDOM)
    assert full.json()["error"]["code"] == "expense_waiting_limit_reached"
    db_session.execute(update(ExpenseWaitingStatement).values(expires_at=utc_now()))
    db_session.commit()
    path = f"{API}/expenses/waiting-statements"
    assert client.get(path, headers=user_a.headers).json()["total"] == 0
    assert waiting.purge(db_session) == waiting.MAX_WAITING
    db_session.commit()
    kept = send(client, user_a.headers, FREEDOM).json()["id"]
    assert client.delete(f"{path}/{kept}", headers=user_a.headers).status_code == 204
    assert client.delete(f"{path}/{kept}", headers=user_a.headers).status_code == 404


# ---- The log ----


def test_the_member_sees_what_an_assistant_changed(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    created = make_key(client, user_a, ["expenses:read", "expenses:write"])
    key = bearer(created["key"])
    transaction_id = use(
        client, key, "add_transaction", date="2026-12-01", amount_minor=100, name="Secret shop"
    )["id"]
    use(client, key, "list_transactions")
    client.delete(f"{API}/expenses/transactions/{transaction_id}", headers=key)

    address = f"{API}/assistant/connections/{created['connection']['id']}/actions"
    listed = client.get(address, headers=user_a.headers)
    assert [(one["operation"], one["status_code"]) for one in listed.json()["items"]] == [
        ("delete_expense_transaction", 403),
        ("create_expense_transaction", 201),
    ]
    assert "Secret shop" not in listed.text
    # The member's own changes are not an assistant's.
    add_coffee(client, user_a.headers)
    assert client.get(address, headers=user_a.headers).json()["total"] == 2
    old = utc_now() - connections.KEEP_ACTIONS - timedelta(days=1)
    db_session.execute(update(AssistantAction).values(created_at=old))
    connections.purge(db_session)
    db_session.commit()
    assert client.get(address, headers=user_a.headers).json()["total"] == 0


# ---- MCP ----


def test_mcp_with_a_handshake(client: TestClient, key: Headers) -> None:
    started = rpc(client, key, "initialize", protocolVersion="2025-06-18").json()["result"]
    assert started["protocolVersion"] == "2025-06-18"
    assert started["instructions"] == short_guide()
    note = {"jsonrpc": "2.0", "method": "notifications/initialized"}
    assert client.post("/mcp", json=note, headers=key).status_code == 202
    version = {"MCP-Protocol-Version": "2025-06-18"}
    listed = rpc(client, key, "tools/list", version).json()["result"]["tools"]
    hints = {one["name"]: one["annotations"] for one in listed}
    assert hints["get_overview"]["readOnlyHint"] is True
    assert hints["add_receipts"]["readOnlyHint"] is False
    assert [name for name, one in hints.items() if one["destructiveHint"]] == ["delete"]

    called = rpc(
        client,
        key,
        "tools/call",
        version,
        name="add_transaction",
        arguments={"date": "2026-12-01", "amount_minor": 5000, "name": "Coffee"},
    ).json()["result"]
    assert called["isError"] is False
    assert json.loads(called["content"][0]["text"])["amount_minor"] == -5000
    failed = rpc(client, key, "tools/call", name="get_transaction", arguments={}).json()
    assert failed["result"]["isError"] is True
    unknown = rpc(client, key, "tools/call", name="drop_tables", arguments={}).json()
    assert unknown["error"]["code"] == -32602
    assert rpc(client, key, "ping").json()["result"] == {}


def modern(method: str, name: str | None = None) -> tuple[Headers, dict[str, Any]]:
    headers = {"MCP-Protocol-Version": "2026-07-28", "Mcp-Method": method}
    if name:
        headers["Mcp-Name"] = name
    return headers, {"io.modelcontextprotocol/protocolVersion": "2026-07-28"}


def test_mcp_without_a_handshake(client: TestClient, key: Headers) -> None:
    headers, meta = modern("server/discover")
    found = rpc(client, key, "server/discover", headers, _meta=meta).json()["result"]
    assert found["supportedVersions"][0] == "2026-07-28"
    assert found["resultType"] == "complete"
    headers, meta = modern("tools/list")
    listed = rpc(client, key, "tools/list", headers, _meta=meta).json()["result"]
    assert listed["cacheScope"] == "private" and len(listed["tools"]) == len(tools.TOOLS)
    headers, meta = modern("tools/call", "get_overview")
    params: dict[str, Any] = {"name": "get_overview", "arguments": {}, "_meta": meta}
    assert rpc(client, key, "tools/call", headers, **params).json()["result"]["isError"] is False

    wrong = rpc(client, key, "tools/call", {**headers, "Mcp-Name": "delete"}, **params)
    assert (wrong.status_code, wrong.json()["error"]["code"]) == (400, -32020)
    old = rpc(client, key, "tools/list", {"MCP-Protocol-Version": "1999-01-01"})
    assert (old.status_code, old.json()["error"]["code"]) == (400, -32022)
    headers, meta = modern("resources/list")
    missing = rpc(client, key, "resources/list", headers, _meta=meta)
    assert (missing.status_code, missing.json()["error"]["code"]) == (404, -32601)


def test_mcp_refuses(client: TestClient, key: Headers, user_a: SignedInUser) -> None:
    # A session of the website is not an assistant's.
    for headers in ({}, bearer("lbk_made-up"), user_a.headers):
        refused = rpc(client, headers, "tools/list")
        assert refused.status_code == 401
        assert "/.well-known/oauth-protected-resource" in refused.headers["www-authenticate"]
    assert rpc(client, key, "tools/list", {"Origin": "https://example.com"}).status_code == 403
    assert client.get("/mcp", headers=key).status_code == 405
    for body in (b"{", b"[]", b'{"jsonrpc": "2.0"}', b'{"jsonrpc":"2.0","method":"x","params":[]}'):
        assert client.post("/mcp", content=body, headers=key).status_code == 400


def test_the_short_guide_is_not_cut() -> None:
    assert len(short_guide().encode()) <= MAX_SHORT_GUIDE


# ---- Connecting by a link ----


def register(client: TestClient, *addresses: str) -> Any:
    body = {"client_name": "Claude", "redirect_uris": list(addresses or [CLAUDE])}
    return client.post("/oauth/register", json=body)


def request_of(client: TestClient, address: str = CLAUDE, **changes: str) -> dict[str, str]:
    registered = "http://localhost/callback" if "localhost" in address else address
    return {
        "response_type": "code",
        "client_id": register(client, registered).json()["client_id"],
        "redirect_uri": address,
        "code_challenge": CHALLENGE,
        "code_challenge_method": "S256",
        "state": "made-up-state",
        "scope": " ".join(ALL),
        "resource": "http://localhost:5173/mcp",
        **changes,
    }


def answer(
    client: TestClient, user: SignedInUser, params: dict[str, str], permissions: list[str]
) -> Any:
    return client.post(
        f"{API}/assistant/requests",
        json={"params": params, "permissions": permissions},
        headers=user.headers,
    )


def code_of(url: str) -> str:
    return parse_qs(urlsplit(url).query)["code"][0]


def tokens(client: TestClient, params: dict[str, str], **form: str) -> Any:
    return client.post(
        "/oauth/token",
        data={
            "grant_type": "authorization_code",
            "client_id": params["client_id"],
            "redirect_uri": params["redirect_uri"],
            "code_verifier": VERIFIER,
            **form,
        },
    )


@pytest.mark.parametrize("address", [CLAUDE, "http://localhost:43117/callback"])
def test_a_member_connects_an_assistant_by_a_link(
    client: TestClient, user_a: SignedInUser, address: str
) -> None:
    resource = client.get("/.well-known/oauth-protected-resource").json()
    assert resource["resource"] == "http://localhost:5173/mcp"
    server = client.get("/.well-known/oauth-authorization-server").json()
    assert server["issuer"] == resource["authorization_servers"][0]
    assert server["code_challenge_methods_supported"] == ["S256"]

    params = request_of(client, address)
    body = {"params": params}
    path = f"{API}/assistant/requests/check"
    asked = client.post(path, json=body, headers=user_a.headers).json()
    assert asked == {
        "name": "Claude",
        "host": urlsplit(address).netloc,
        "local": "localhost" in address,
        "permissions": ALL,
    }
    # The member gives less than was asked for.
    url = answer(client, user_a, params, ["expenses:write"]).json()["url"]
    query = parse_qs(urlsplit(url).query)
    assert url.startswith(address)
    assert (query["state"], query["iss"]) == (["made-up-state"], ["http://localhost:5173"])
    # Nothing is connected until the assistant comes with the code.
    mine = f"{API}/assistant/connections"
    assert client.get(mine, headers=user_a.headers).json()["total"] == 0

    given = tokens(client, params, code=code_of(url)).json()
    assert given["scope"] == "expenses:read expenses:write"
    access = bearer(given["access_token"])
    names = {one["name"] for one in rpc(client, access, "tools/list").json()["result"]["tools"]}
    assert "add_receipts" in names and "delete" not in names
    [connection] = client.get(mine, headers=user_a.headers).json()["items"]
    assert (connection["kind"], connection["name"]) == ("link", "Claude")
    # A code works once.
    assert tokens(client, params, code=code_of(url)).json() == {"error": "invalid_grant"}


def test_tokens_of_a_link_are_renewed(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    params = request_of(client)
    code = code_of(answer(client, user_a, params, ALL).json()["url"])
    first = tokens(client, params, code=code).json()
    renew = {"grant_type": "refresh_token", "refresh_token": first["refresh_token"]}
    second = tokens(client, params, **renew).json()
    assert (
        client.get(f"{API}/expenses/overview", headers=bearer(first["access_token"])).status_code
        == 401
    )
    # The answer was lost on its way: the same token works once more within a minute.
    third = tokens(client, params, **renew).json()
    assert (
        client.get(f"{API}/expenses/overview", headers=bearer(third["access_token"])).status_code
        == 200
    )
    assert second["access_token"] != third["access_token"]

    long_ago = utc_now() - timedelta(minutes=5)
    db_session.execute(
        update(AssistantConnection).values(
            refreshed_at=long_ago,
            previous_refresh_token_hash=connections.hash_secret(first["refresh_token"]),
        )
    )
    db_session.commit()
    assert tokens(client, params, **renew).json() == {"error": "invalid_grant"}
    assert (
        client.get(f"{API}/expenses/overview", headers=bearer(third["access_token"])).status_code
        == 401
    )


@pytest.mark.parametrize(
    "form",
    [
        {"code_verifier": "another"},
        {"redirect_uri": "http://localhost/callback"},
        {"client_id": "another"},
        {"code": "lbc_made-up"},
    ],
)
def test_a_code_alone_is_not_enough(
    client: TestClient, user_a: SignedInUser, form: dict[str, str]
) -> None:
    params = request_of(client)
    code = code_of(answer(client, user_a, params, ALL).json()["url"])
    refused = tokens(client, params, **{"code": code, **form})
    assert (refused.status_code, refused.json()) == (400, {"error": "invalid_grant"})


def test_other_requests_for_tokens_are_refused(client: TestClient) -> None:
    params = request_of(client)
    assert tokens(client, params, grant_type="password").json()["error"] == "unsupported_grant_type"
    wrong = tokens(client, params, resource="https://example.com/mcp")
    assert wrong.json()["error"] == "invalid_target"
    unknown = tokens(client, params, grant_type="refresh_token", refresh_token="lbr_made-up")
    assert unknown.json()["error"] == "invalid_grant"


@pytest.mark.parametrize(
    "address",
    [
        "https://example.com/callback",
        "http://claude.ai/callback",
        "https://claude.ai.example.com/callback",
        "https://claude.ai@example.com/callback",
        "https://example.com\\@claude.ai/callback",
        "https://claude.ai:8443/callback",
        "http://localhost@example.com/callback",
        "http://localhost.example.com/callback",
        "https://claude.ai/callback#part",
        "javascript:alert(1)",
        "",
    ],
)
def test_nobody_else_gets_a_member_back(client: TestClient, address: str) -> None:
    refused = register(client, address)
    assert (refused.status_code, refused.json()) == (400, {"error": "invalid_redirect_uri"})


def test_a_request_out_of_order_never_leads_anywhere(
    client: TestClient, user_a: SignedInUser
) -> None:
    for changes in (
        {"client_id": "made-up"},
        {"redirect_uri": "https://example.com/callback"},
        {"redirect_uri": "https://claude.ai/another"},
        {"redirect_uri": "http://localhost:1/callback"},
        {"code_challenge_method": "plain"},
        {"code_challenge": "short"},
        {"response_type": "token"},
        {"resource": "https://example.com/mcp"},
    ):
        params = {**request_of(client), **changes}
        for response in (
            answer(client, user_a, params, ALL),
            client.post(
                f"{API}/assistant/requests/check", json={"params": params}, headers=user_a.headers
            ),
        ):
            assert response.status_code == 400, changes
            assert response.json()["error"]["code"] == "assistant_request_invalid"
    for body in (b"{", b"[]", b'{"redirect_uris": "x"}', b"{}"):
        assert client.post("/oauth/register", content=body).status_code == 400


def test_a_member_says_no(client: TestClient, user_a: SignedInUser) -> None:
    url = answer(client, user_a, request_of(client), []).json()["url"]
    assert parse_qs(urlsplit(url).query)["error"] == ["access_denied"]
    assert "code" not in parse_qs(urlsplit(url).query)


def test_a_scope_nobody_knows_changes_nothing(auth_settings: None) -> None:
    settings, secret = get_settings(), SecretStr(TEST_SECRET_KEY)
    params = {
        "response_type": "code",
        "client_id": sign_in.register(settings, secret, None, [CLAUDE]),
        "redirect_uri": CLAUDE,
        "code_challenge": CHALLENGE,
        "code_challenge_method": "S256",
        "scope": "offline_access",
    }
    asked = sign_in.read_request(params, settings, secret)
    assert sorted(asked.permissions) == sorted(ALL)


def test_nothing_else_is_open_outside_the_schema() -> None:
    """Addresses the OpenAPI schema does not show: `test_access.py` cannot see them."""
    for router in (*main.PUBLIC_ROUTERS, *main.PROTECTED_ROUTERS):
        assert all(route.include_in_schema for route in router.routes)  # type: ignore[attr-defined]
    hidden = {
        (method, route.path)  # type: ignore[attr-defined]
        for route in mcp.router.routes
        for method in route.methods  # type: ignore[attr-defined]
    }
    assert hidden == {
        ("POST", "/mcp"),
        ("GET", "/mcp"),
        ("DELETE", "/mcp"),
        ("GET", "/.well-known/oauth-protected-resource"),
        ("GET", "/.well-known/oauth-protected-resource/mcp"),
        ("GET", "/.well-known/oauth-authorization-server"),
        ("POST", "/oauth/register"),
        ("POST", "/oauth/token"),
    }
