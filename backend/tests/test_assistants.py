"""Assistants a member connects: keys, links (OAuth), tools over MCP and plain requests, and
above all what an assistant cannot do. Everything here is made up."""

import base64
import hashlib
import json
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import select, update
from sqlalchemy.orm import Session

import app.main as main
from app.core import assistant_log
from app.core.config import REPO_ROOT, get_settings
from app.models import AssistantAction, AssistantConnection, AssistantPermission, User
from app.models.common import utc_now
from app.routers import mcp
from app.services import account_deletion, users
from app.services.assistants import connections, sign_in, tools
from app.services.assistants.access import LEFT_OUT, OPERATIONS, OWN_OPERATIONS
from app.services.assistants.guide import MAX_SHORT_GUIDE, short_guide
from tests.conftest import TEST_SECRET_KEY, SignedInUser

API = "/api/v1"
TOOLS = f"{API}/assistant/tools"
ALL = ["expenses:read", "expenses:write", "expenses:delete"]
EVERY = [one.value for one in AssistantPermission]
CLAUDE = "https://claude.ai/api/mcp/auth_callback"
VERIFIER = "made-up-verifier-made-up-verifier-made-up-verifier"
CHALLENGE = (
    base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest()).rstrip(b"=").decode()
)
Headers = dict[str, str]


@pytest.fixture(autouse=True)
def december(monkeypatch: pytest.MonkeyPatch) -> None:
    """The member's today stays near the made-up purchases: products are listed for 30 days."""
    day = datetime(2026, 12, 25, 12, tzinfo=UTC)
    monkeypatch.setattr("app.services.local_dates.utc_now", lambda: day)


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
    client: TestClient, user_a: SignedInUser
) -> None:
    """Every operation of the API with a key that has every permission. Past the tools only
    Expenses is open."""
    key = bearer(make_key(client, user_a, EVERY)["key"])
    paths = client.get("/openapi.json").json()["paths"]
    closed = 0
    for path, methods in paths.items():
        for method, operation in methods.items():
            if not operation.get("security"):
                continue
            name = operation["operationId"]
            if name in OWN_OPERATIONS or path.startswith(f"{API}/expenses") and name in OPERATIONS:
                continue
            response = client.request(
                method.upper(), path.replace("{", "").replace("}", ""), headers=key
            )
            assert response.status_code == 403, (name, response.text)
            assert response.json()["error"]["code"] == "assistant_not_allowed", name
            closed += 1
    assert closed > 150


# Where an endpoint of a section or of the plan can stand.
SECTION_PATHS = (
    "/expenses",
    "/plan/",
    "/personal/",
    "/storage/",
    "/programs",
    "/program-samples",
    "/sessions",
    "/workouts/",
    "/stats/",
    "/body-weight",
    "/watchlists",
    "/titles",
    "/labels",
    "/genres",
    "/media/",
)


def test_every_operation_of_the_sections_is_decided_about(client: TestClient) -> None:
    """A new endpoint of a section is given to assistants or left out on purpose."""
    named = {
        operation["operationId"]
        for path, methods in client.get("/openapi.json").json()["paths"].items()
        if path.removeprefix(API).startswith(SECTION_PATHS)
        for operation in methods.values()
    }
    assert named == set(OPERATIONS) | LEFT_OUT
    assert not set(OPERATIONS) & LEFT_OUT


@pytest.mark.parametrize(
    ("permissions", "read", "write", "delete"),
    [
        (["expenses:read"], 200, 403, 404),
        (["expenses:read", "expenses:write"], 200, 201, 404),
        # Whoever may delete has to see what: reading comes with it.
        (["expenses:delete"], 200, 403, 200),
        (ALL, 200, 201, 200),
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
    asked = client.post(
        f"{TOOLS}/delete", json={"what": "transaction", "id": transaction_id}, headers=key
    )
    assert asked.status_code == delete

    offered = {one["name"] for one in use_list(client, key)}
    assert ("add_transaction" in offered) == (write == 201)
    assert ("delete" in offered) == (delete == 200)
    refused = client.post(f"{API}/assistant/tools/nothing", json={}, headers=key)
    assert refused.status_code == 404


def test_deleting_is_only_behind_the_question(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    """The member was promised to see first what would be gone: a request past the tools does
    not work, though the key may delete."""
    transaction_id = add_coffee(client, user_a.headers)
    straight = f"{API}/expenses/transactions/{transaction_id}"
    for method, path in (
        ("DELETE", straight),
        ("DELETE", f"{API}/expenses/categories/{transaction_id}"),
        ("POST", f"{API}/expenses/products/{transaction_id}/merge"),
    ):
        refused = client.request(method, path, json={}, headers=key)
        assert refused.json()["error"]["code"] == "assistant_not_allowed", path
    asked = use(client, key, "delete", what="transaction", id=transaction_id)
    # A confirmed request opens nothing for the next one.
    use(client, key, "delete", what="transaction", id=transaction_id, confirm=asked["confirm"])
    another = f"{API}/expenses/transactions/{add_coffee(client, user_a.headers)}"
    assert client.delete(another, headers=key).status_code == 403


def use_list(client: TestClient, key: Headers) -> list[dict[str, Any]]:
    response = client.get(f"{API}/assistant/tools", headers=key)
    assert response.status_code == 200, response.text
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def test_an_assistant_sees_only_its_member(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    theirs = add_coffee(client, user_b.headers)
    path = f"{API}/expenses/statements"
    added = client.post(f"{path}/operations", json=statement(), headers=user_b.headers)
    assert added.status_code == 200, added.text
    [sent] = client.get(path, headers=user_b.headers).json()["items"]
    for name, total in (("Milk", 100), ("Bread", 200)):
        body = {"receipts": [receipt(name, total)]}
        batch = f"{API}/expenses/receipts/batch"
        assert client.post(batch, json=body, headers=user_b.headers).status_code == 201
    products = client.get(f"{API}/expenses/products?period=all", headers=user_b.headers).json()[
        "items"
    ]
    first, second = (one["id"] for one in products)
    listed = client.get(f"{API}/expenses/transactions", headers=user_b.headers).json()["items"]
    with_receipt = next(one["id"] for one in listed if one["name"] == "Corner Shop")
    made = {"name": "Hobby"}
    category = client.post(f"{API}/expenses/categories", json=made, headers=user_b.headers)

    assert use(client, key, "list_transactions")["total"] == 0
    assert use(client, key, "list_statements")["total"] == 0
    use(client, key, "add_receipts", receipts=[receipt("Tea", 300)])
    [mine] = use(client, key, "list_products", period="all")["items"]
    for name, arguments in (
        ("get_transaction", {"transaction_id": theirs}),
        ("update_transaction", {"transaction_id": theirs, "note": "mine"}),
        ("delete", {"what": "transaction", "id": theirs}),
        ("delete", {"what": "statement", "id": sent["id"]}),
        ("delete", {"what": "receipt", "id": with_receipt}),
        ("delete", {"what": "category", "id": category.json()["id"]}),
        ("get_product", {"product_id": first}),
        ("merge_products", {"product_id": first, "other_id": second}),
        ("merge_products", {"product_id": mine["id"], "other_id": first}),
        ("merge_products", {"product_id": first, "other_id": mine["id"]}),
    ):
        response = client.post(f"{API}/assistant/tools/{name}", json=arguments, headers=key)
        assert response.status_code == 404, (name, response.text)

    path = f"{API}/assistant/connections"
    [connection] = client.get(path, headers=user_a.headers).json()["items"]
    for method, end in (("GET", "/actions"), ("DELETE", "")):
        address = f"{API}/assistant/connections/{connection['id']}{end}"
        assert client.request(method, address, headers=user_b.headers).status_code == 404
    # There was something to see and to disconnect.
    seen = client.get(f"{path}/{connection['id']}/actions", headers=user_a.headers).json()
    assert seen["total"] > 0
    assert use(client, key, "list_products", period="all")["total"] == 1
    listed = client.get(f"{API}/assistant/connections", headers=user_b.headers).json()
    assert (listed["total"], listed["address"]) == (0, "http://localhost:5173/mcp")


# ---- Keys ----


def test_a_key_is_shown_once_and_stored_as_a_hash(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    created = make_key(client, user_a, ["expenses:write"])
    key = created["key"]
    assert key.startswith("lbk_") and created["text"].count(key) == 1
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


def test_leaving_and_being_disabled_disconnect_for_good(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    """Coming back opens nothing by itself: neither a key nor a link just agreed to."""
    params = request_of(client)
    given = [AssistantPermission.EXPENSES_READ]
    for leave, come_back in (
        (
            lambda: account_deletion.request_deletion(
                db_session, user_a.user, confirm_email=user_a.user.email, grace_days=7
            ),
            lambda: account_deletion.cancel_deletion(db_session, user_a.user),
        ),
        (
            lambda: users.set_active(db_session, user_a.user.email, active=False),
            lambda: users.set_active(db_session, user_a.user.email, active=True),
        ),
    ):
        _, secret = connections.create_key(db_session, user_a.user, name="Demo", permissions=given)
        asked = sign_in.read_request(params, get_settings(), SecretStr(TEST_SECRET_KEY))
        code = code_of(sign_in.allow(db_session, user_a.user, asked, given, get_settings()))
        leave()
        come_back()
        db_session.commit()
        assert client.get(f"{API}/expenses/overview", headers=bearer(secret)).status_code == 401
        assert tokens(client, params, code=code).json() == {"error": "invalid_grant"}


def test_a_new_assistant_takes_the_place_of_the_former(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    path = f"{API}/expenses/overview"
    theirs = bearer(make_key(client, user_b)["key"])
    former = bearer(make_key(client, user_a)["key"])
    params = request_of(client)
    code = code_of(answer(client, user_a, params, ALL).json()["url"])
    # Nobody is replaced until the assistant has come for its token.
    assert client.get(path, headers=former).status_code == 200
    link = bearer(tokens(client, params, code=code).json()["access_token"])
    assert client.get(path, headers=former).status_code == 401
    assert client.get(path, headers=link).status_code == 200

    latest = bearer(make_key(client, user_a)["key"])
    codes = [client.get(path, headers=one).status_code for one in (former, link, latest, theirs)]
    assert codes == [401, 401, 200, 200]
    assert client.get(f"{API}/assistant/connections", headers=user_a.headers).json()["total"] == 1


def test_a_key_works_for_ninety_days(client: TestClient, user_a: SignedInUser) -> None:
    connection = make_key(client, user_a)["connection"]
    days = datetime.fromisoformat(connection["expires_at"]) - datetime.fromisoformat(
        connection["created_at"]
    )
    assert abs(days - timedelta(days=90)) < timedelta(minutes=1)
    longer = {"name": "Demo", "permissions": ALL, "days": 365}
    refused = client.post(f"{API}/assistant/connections", json=longer, headers=user_a.headers)
    assert refused.status_code == 422


def test_requests_are_limited(
    make_client: Callable[[], TestClient], user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("RATE_LIMIT_ASSISTANT", "2/1h")
    client = make_client()
    key = bearer(make_key(client, user_a)["key"])
    codes = [client.get(f"{API}/expenses/overview", headers=key).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


# ---- Tools ----


def test_tools_take_what_the_operation_takes(client: TestClient, user_a: SignedInUser) -> None:
    key = bearer(make_key(client, user_a, EVERY)["key"])
    listed = {one["name"]: one for one in use_list(client, key)}
    assert list(listed) == [tool.name for tool in tools.TOOLS]
    assert "$ref" not in json.dumps(listed)
    schema = listed["add_transaction"]["input_schema"]
    assert set(schema["required"]) == {"date", "amount_minor"}
    assert "transaction_id" in listed["update_transaction"]["input_schema"]["required"]
    wrong = client.post(f"{TOOLS}/add_statement", json={"file": "x"}, headers=key)
    assert wrong.json()["unknown"] == ["file"]
    assert "operations" in wrong.json()["takes"]
    # An operation nobody can reach is a mistake; the ones without a tool over them are asked by
    # tools with code of their own.
    used = {tool.operation for tool in tools.TOOLS if tool.operation}
    used |= {one for tool in tools.TOOLS if tool.choices for one in tool.choices.values()}
    without = {name for name, needed in OPERATIONS.items() if needed.is_deleting} | {
        "get_expense_suggestions",
        "list_titles",
        "get_title",
        "create_title",
        "update_title",
        "rate_title",
        "remove_title_rating",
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
    assert "add_statement" in use(client, key, "read_guide")["guide"]


def receipt(product: str, total: int = 187000) -> dict[str, Any]:
    return {
        "seller": "Corner Shop",
        "date": "2026-12-01",
        "total_minor": total,
        "items": [{"name": product, "quantity": 2, "total_minor": total}],
    }


def test_an_assistant_brings_receipts(client: TestClient, key: Headers) -> None:
    assert "lifebase.receipts" in use(client, key, "get_receipt_format")["text"]
    read_from_photo = {
        "seller": "Corner Shop",
        "date": "2026-12-01",
        "total": 1870,
        "payment": "cash",
        "items": [{"name": "Milk", "quantity": 2, "total": 1870}],
    }
    text = json.dumps({"format": "lifebase.receipts", "receipts": [read_from_photo]})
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


def test_letters_spoiled_on_the_way_are_explained(client: TestClient, key: Headers) -> None:
    """What `curl` of Windows sends for a name that is not Latin."""
    path = f"{TOOLS}/add_transaction"
    spoiled = '{"date": "2026-12-01", "amount_minor": 100, "name": "Caf\u00e9"}'.encode("latin-1")
    for body in (spoiled, b"{", b"[]"):
        refused = client.post(path, content=body, headers=key)
        assert (refused.status_code, refused.json()["error"]["code"]) == (400, "bad_request")
        assert "--data-binary" in refused.json()["meaning"]
    # A tool without arguments may come without a body.
    assert client.post(f"{TOOLS}/list_categories", headers=key).status_code == 200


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


def test_a_yes_is_for_what_was_shown(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    coffee = {"what": "transaction", "id": add_coffee(client, user_a.headers)}
    asked = use(client, key, "delete", **coffee)
    use(client, key, "update_transaction", transaction_id=coffee["id"], note="With friends")
    # It has changed since the member saw it, so they are asked again.
    again = use(client, key, "delete", **coffee, confirm=asked["confirm"])
    assert (again["deleted"], again["would_delete"]["note"]) == (False, "With friends")

    # The code of a former connection, and of another member's.
    latest = bearer(make_key(client, user_a)["key"])
    theirs = bearer(make_key(client, user_b)["key"])
    other = use(client, theirs, "delete", what="transaction", id=add_coffee(client, user_b.headers))
    for code in (again["confirm"], other["confirm"]):
        assert use(client, latest, "delete", **coffee, confirm=code)["deleted"] is False
    assert use(client, latest, "list_transactions")["total"] == 1


@pytest.mark.parametrize("wrong", ["", ".", ".."])
def test_an_id_never_leads_to_another_address(client: TestClient, key: Headers, wrong: str) -> None:
    for tool, arguments in (
        ("get_transaction", {"transaction_id": wrong}),
        ("delete", {"what": "transaction", "id": wrong}),
        ("merge_products", {"product_id": wrong, "other_id": wrong}),
    ):
        answer = client.post(f"{TOOLS}/{tool}", json=arguments, headers=key)
        assert answer.status_code in (404, 422), (tool, answer.text)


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


def test_two_products_become_one_after_a_yes(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    for name, total in (("Milk", 100), ("Cow milk", 200)):
        use(client, key, "add_receipts", receipts=[receipt(name, total)])
    found = {
        one["name"]: one["id"] for one in use(client, key, "list_products", period="all")["items"]
    }
    both = {"product_id": found["Milk"], "other_id": found["Cow milk"]}
    asked = use(client, key, "merge_products", **both)
    assert (asked["merged"], asked["goes"]["name"]) == (False, "Cow milk")
    assert use(client, key, "list_products", period="all")["total"] == 2
    # The code is for this pair and this direction.
    turned = {"product_id": both["other_id"], "other_id": both["product_id"]}
    assert use(client, key, "merge_products", **turned, confirm=asked["confirm"])["merged"] is False
    assert use(client, key, "merge_products", **both, confirm=asked["confirm"]) == {"merged": True}
    assert use(client, key, "list_products", period="all")["total"] == 1

    writer = bearer(make_key(client, user_a, ["expenses:read", "expenses:write"])["key"])
    assert "merge_products" not in {one["name"] for one in use_list(client, writer)}


# ---- Statements ----


def statement(**changes: Any) -> dict[str, Any]:
    """Made up, like everything here."""
    return {
        "bank": "Demo Bank",
        "last_digits": "4321",
        "first": "2026-12-01",
        "last": "2026-12-20",
        "currency": "KZT",
        "total_out": 8900,
        "total_in": 200000,
        "operations": [
            {"date": "2026-12-02", "amount": -5000, "name": "SHOP 7", "operation": "purchase"},
            {"date": "2026-12-03", "amount": -3900, "name": "KOFE 3", "operation": "purchase"},
            {"date": "2026-12-05", "amount": 200000, "name": "Salary", "operation": "incoming"},
        ],
        **changes,
    }


def test_a_statement_is_corrected_until_it_agrees(client: TestClient, key: Headers) -> None:
    whole = statement()
    partly = statement(operations=[whole["operations"][0], whole["operations"][2]])
    path = f"{TOOLS}/add_statement"
    refused = client.post(path, json=partly, headers=key)
    assert refused.status_code == 422
    assert refused.json()["error"] == {
        "code": "expense_statement_wrong",
        "details": [
            {
                "loc": ["body", "total_out"],
                "type": "sum_mismatch",
                "expected": "8900.00",
                "actual": "5000.00",
            }
        ],
    }
    assert "missing, read twice or read wrong" in refused.json()["meaning"]
    assert use(client, key, "list_transactions")["total"] == 0

    added = use(client, key, "add_statement", **whole)
    assert (added["status"], added["added"], added["gap_minor"]) == ("added", 3, 0)
    assert use(client, key, "add_statement", **whole)["repeated"] == 3
    assert use(client, key, "list_transactions")["total"] == 3
    [kept] = use(client, key, "list_statements")["items"]
    assert (kept["account_name"], kept["last_digits"]) == ("Demo Bank", "4321")


def test_a_correction_is_not_in_the_log(
    client: TestClient, key: Headers, db_session: Session
) -> None:
    client.post(f"{TOOLS}/add_statement", json=statement(total_out=1), headers=key)
    assert db_session.scalars(select(AssistantAction)).all() == []


def test_an_assistant_cannot_use_a_bank_of_another_member(
    client: TestClient, key: Headers, user_b: SignedInUser
) -> None:
    seed = REPO_ROOT / "seed" / "expenses"
    checked = client.post(
        f"{API}/expenses/banks/check",
        files={"file": ("s.pdf", (seed / "statement-other.pdf").read_bytes(), "application/pdf")},
        data={"template": (seed / "template-other.json").read_text(encoding="utf-8")},
        headers=user_b.headers,
    ).json()
    made = client.post(
        f"{API}/expenses/banks", json={"template": checked["template"]}, headers=user_b.headers
    ).json()
    assert made["id"] not in {one["id"] for one in use(client, key, "list_banks")["items"]}
    for tool, arguments in (
        ("add_statement", statement(bank=made["id"])),
        ("delete", {"what": "bank", "id": made["id"]}),
    ):
        refused = client.post(f"{TOOLS}/{tool}", json=arguments, headers=key)
        assert refused.status_code == 404, refused.text
    assert use(client, key, "list_transactions")["total"] == 0


def test_an_assistant_never_sends_a_file(client: TestClient, key: Headers) -> None:
    files = {"file": ("statement.pdf", b"%PDF demo", "application/pdf")}
    for path in ("/expenses/statements", "/expenses/statements/check", "/expenses/banks/check"):
        refused = client.post(API + path, files=files, headers=key)
        assert refused.json()["error"]["code"] == "assistant_not_allowed", path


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


def test_a_change_of_one_just_disconnected_does_not_fail(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    connection, _ = connections.create_key(db_session, user_a.user, name="Demo", permissions=[])
    db_session.commit()
    db_session.refresh(connection)
    db_session.expunge(connection)
    caller = connections.Caller(connection, user_a.user)
    connections.end_all(db_session, user_a.user.id)
    db_session.commit()
    assistant_log._write(caller, "add_expense_statement", 200)
    assert db_session.scalars(select(AssistantAction)).all() == []


# ---- MCP ----


def test_mcp_with_a_handshake(client: TestClient, key: Headers) -> None:
    started = rpc(client, key, "initialize", protocolVersion="2025-06-18").json()["result"]
    assert started["protocolVersion"] == "2025-06-18"
    assert started["instructions"] == short_guide(tuple(map(AssistantPermission, ALL)))
    note = {"jsonrpc": "2.0", "method": "notifications/initialized"}
    assert client.post("/mcp", json=note, headers=key).status_code == 202
    version = {"MCP-Protocol-Version": "2025-06-18"}
    listed = rpc(client, key, "tools/list", version).json()["result"]["tools"]
    hints = {one["name"]: one["annotations"] for one in listed}
    assert hints["get_overview"]["readOnlyHint"] is True
    assert hints["add_receipts"]["readOnlyHint"] is False
    gone = [name for name, one in hints.items() if one["destructiveHint"]]
    assert gone == ["merge_products", "delete"]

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
    assert listed["cacheScope"] == "private"
    assert len(listed["tools"]) == len(use_list(client, key))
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
    assert len(short_guide(tuple(AssistantPermission)).encode()) <= MAX_SHORT_GUIDE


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
    assert second["access_token"] != first["access_token"]
    # The answer was lost on its way, or two renew at once: the same new tokens for a minute.
    assert tokens(client, params, **renew).json() == second
    # And they stay good after that: neither of the two answers has spoiled the other.
    db_session.execute(
        update(AssistantConnection).values(refreshed_at=utc_now() - timedelta(minutes=5))
    )
    db_session.commit()
    third = tokens(client, params, **{**renew, "refresh_token": second["refresh_token"]}).json()
    assert third["access_token"] not in (first["access_token"], second["access_token"])
    assert (
        client.get(f"{API}/expenses/overview", headers=bearer(third["access_token"])).status_code
        == 200
    )
    # Somebody else has only one of the two parts: the token and the ID it was given to.
    assert tokens(
        client,
        params,
        grant_type="refresh_token",
        refresh_token=third["refresh_token"],
        client_id="another",
    ).json() == {"error": "invalid_grant"}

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


def test_nothing_is_renewed_after_the_end(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    params = request_of(client)

    def connect() -> dict[str, str]:
        code = code_of(answer(client, user_a, params, ALL).json()["url"])
        given = tokens(client, params, code=code).json()
        return {"grant_type": "refresh_token", "refresh_token": given["refresh_token"]}

    def is_refused(form: dict[str, str]) -> bool:
        return bool(tokens(client, params, **form).json() == {"error": "invalid_grant"})

    replaced, renew = connect(), connect()
    assert is_refused(replaced)
    waiting = {"code": code_of(answer(client, user_a, params, ALL).json()["url"])}
    for changes in ({"deletion_scheduled_at": utc_now()}, {"is_active": False}):
        db_session.execute(update(User).values(**changes))
        db_session.commit()
        assert is_refused(renew) and is_refused(waiting), changes
        db_session.execute(update(User).values(deletion_scheduled_at=None, is_active=True))
        db_session.commit()
    [connection] = client.get(f"{API}/assistant/connections", headers=user_a.headers).json()[
        "items"
    ]
    address = f"{API}/assistant/connections/{connection['id']}"
    assert client.delete(address, headers=user_a.headers).status_code == 204
    # The one the member has agreed to but that has not come yet is off, too.
    assert is_refused(renew) and is_refused(waiting)


def test_the_latest_yes_wins(client: TestClient, user_a: SignedInUser) -> None:
    params = request_of(client)

    def agree() -> str:
        return code_of(answer(client, user_a, params, ALL).json()["url"])

    earlier, later = agree(), agree()
    assert "access_token" in tokens(client, params, code=earlier).json()
    # The one agreed to later still may come and take the place.
    assert "access_token" in tokens(client, params, code=later).json()
    # The member has changed their mind and made a key: the link does not push it out.
    left = agree()
    key = bearer(make_key(client, user_a)["key"])
    assert tokens(client, params, code=left).json() == {"error": "invalid_grant"}
    assert client.get(f"{API}/expenses/overview", headers=key).status_code == 200


def test_the_member_sees_everything_that_is_given(client: TestClient, user_a: SignedInUser) -> None:
    path = f"{API}/assistant/requests/check"
    params = {**request_of(client), "scope": "expenses:write"}
    asked = client.post(path, json={"params": params}, headers=user_a.headers).json()
    assert asked["permissions"] == ["expenses:read", "expenses:write"]
    # More than was asked for is not given, whatever the answer says.
    code = code_of(answer(client, user_a, params, [*ALL, "health:read"]).json()["url"])
    scope = tokens(client, params, code=code).json()["scope"]
    assert scope == "expenses:read expenses:write"
    url = answer(client, user_a, params, ["expenses:delete"]).json()["url"]
    assert "error=access_denied" in url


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
        "http://claude.ai/api/mcp/auth_callback",
        "https://claude.ai.example.com/api/mcp/auth_callback",
        "https://claude.ai@example.com/api/mcp/auth_callback",
        "https://example.com\\@claude.ai/api/mcp/auth_callback",
        "https://claude.ai:8443/api/mcp/auth_callback",
        # The host is known, the page is not: it could send a visitor on.
        "https://claude.ai/redirect",
        "https://claude.ai/api/mcp/auth_callback?next=https://example.com",
        "https://claude.ai/api/mcp/auth_callback/../../redirect",
        "https://chatgpt.com/connector/oauth/",
        "https://chatgpt.com/connector/oauth/../../redirect",
        "https://chatgpt.com/connector/oauth/%2e%2e",
        # Google serves other people's programs from the same host.
        "https://oauth-redirect.googleusercontent.com/r/somebody-elses-project",
        "https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-1/../x",
        "http://localhost@example.com/callback",
        "http://localhost.example.com/callback",
        "https://claude.ai/api/mcp/auth_callback#part",
        "javascript:alert(1)",
        "",
    ],
)
def test_nobody_else_gets_a_member_back(client: TestClient, address: str) -> None:
    refused = register(client, address)
    assert (refused.status_code, refused.json()) == (400, {"error": "invalid_redirect_uri"})


GEMINI = "https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-0a1b"


@pytest.mark.parametrize(
    "address",
    [
        "https://claude.com/api/mcp/auth_callback",
        "https://chatgpt.com/connector_platform_oauth_redirect",
        "https://chatgpt.com/connector/oauth/a1B2_c3-d4",
        GEMINI,
        GEMINI.replace("/r/", "/a/"),
    ],
)
def test_the_addresses_of_known_assistants(
    client: TestClient, user_a: SignedInUser, address: str
) -> None:
    url = answer(client, user_a, request_of(client, address), ALL).json()["url"]
    assert url.startswith(f"{address}?code=")


def test_only_the_known_ones_of_several_addresses_are_taken(
    client: TestClient, user_a: SignedInUser
) -> None:
    """Gemini also sends the addresses of its tests, all in one request."""
    tests = GEMINI.replace("oauth-redirect", "oauth-redirect-test")
    registered = register(client, GEMINI, tests, "https://example.com/callback").json()
    assert registered["redirect_uris"] == [GEMINI]
    changes = {"client_id": registered["client_id"]}
    assert answer(client, user_a, request_of(client, GEMINI, **changes), ALL).status_code == 200
    for address in (tests, "https://example.com/callback"):
        params = request_of(client, GEMINI, **changes, redirect_uri=address)
        assert answer(client, user_a, params, ALL).status_code == 400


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


def test_only_an_access_token_opens_the_api(client: TestClient, user_a: SignedInUser) -> None:
    params = request_of(client)
    code = code_of(answer(client, user_a, params, ALL).json()["url"])
    given = tokens(client, params, code=code).json()
    # The ID of an assistant is signed with the same key as a session of a member.
    for other in (params["client_id"], code, given["refresh_token"]):
        for path in ("/expenses/overview", "/auth/me", "/assistant/tools"):
            assert client.get(API + path, headers=bearer(other)).status_code == 401, path
        assert rpc(client, bearer(other), "tools/list").status_code == 401


def test_a_member_says_no(client: TestClient, user_a: SignedInUser) -> None:
    url = answer(client, user_a, request_of(client), []).json()["url"]
    assert parse_qs(urlsplit(url).query)["error"] == ["access_denied"]
    assert "code" not in parse_qs(urlsplit(url).query)


def test_a_scope_nobody_knows_changes_nothing(auth_settings: None) -> None:
    settings, secret = get_settings(), SecretStr(TEST_SECRET_KEY)
    params = {
        "response_type": "code",
        "client_id": sign_in.register(settings, secret, None, [CLAUDE])[0],
        "redirect_uri": CLAUDE,
        "code_challenge": CHALLENGE,
        "code_challenge_method": "S256",
        "scope": "offline_access",
    }
    asked = sign_in.read_request(params, settings, secret)
    assert sorted(asked.permissions) == sorted(EVERY)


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
