"""Statements that an assistant has read itself and sends as data. Everything is made up."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT
from tests.conftest import SignedInUser

STATEMENTS = "/api/v1/expenses/statements"
SEED = REPO_ROOT / "seed" / "expenses"

SHOP = {"date": "2026-12-02", "amount": -5000, "name": "SHOP 7", "operation": "purchase"}
COFFEE = {"date": "2026-12-03", "amount": -3900.5, "name": "KOFE 3", "operation": "purchase"}
TAXI = {"date": "2026-12-04", "amount": -1200, "name": "TAXI", "operation": "purchase"}
SALARY = {"date": "2026-12-05", "amount": 200000, "name": "Salary", "operation": "incoming"}
REFUND = {"date": "2026-12-06", "amount": 1000, "name": "SHOP 7", "operation": "refund"}
PENDING = {"date": "2026-12-07", "amount": -700, "name": "CINEMA", "operation": "pending"}


@pytest.fixture
def client(
    make_client: Callable[[], TestClient], auth_settings: None, db_session: Session
) -> TestClient:
    return make_client()


def statement(*operations: dict[str, Any], **more: Any) -> dict[str, Any]:
    return {
        "bank": "Demo Bank",
        "last_digits": "4321",
        "currency": "KZT",
        "operations": list(operations or (SHOP, COFFEE, TAXI, SALARY)),
        **more,
    }


def send(client: TestClient, user: SignedInUser, body: dict[str, Any]) -> Any:
    return client.post(f"{STATEMENTS}/operations", json=body, headers=user.headers)


def mistakes(response: Any) -> list[tuple[Any, ...]]:
    assert response.status_code == 422, response.text
    assert response.json()["error"]["code"] == "expense_statement_wrong"
    return [
        (".".join(map(str, one["loc"][1:])), one["type"], one.get("expected"), one.get("actual"))
        for one in response.json()["error"]["details"]
    ]


def total(client: TestClient, user: SignedInUser) -> int:
    path = "/api/v1/expenses/transactions"
    found: int = client.get(path, headers=user.headers).json()["total"]
    return found


@pytest.mark.parametrize(
    "printed",
    [
        {},
        {"total_out": 10100.5, "total_in": 200000},
        {"total_out": "10100.50"},
        {"balance_before": 1000, "balance_after": 190899.5},
        {"balance_before": -50, "balance_after": 189849.5, "total_in": 200000},
    ],
)
def test_operations_that_agree_with_the_bank_are_added(
    client: TestClient, user_a: SignedInUser, printed: dict[str, Any]
) -> None:
    added = send(client, user_a, statement(**printed))
    assert added.status_code == 200, added.text
    said = added.json()
    assert (said["status"], said["count"], said["added"]) == ("added", 4, 4)
    # Null when the statement has no totals: the member can see that nothing checked it.
    assert said["gap_minor"] == (0 if printed else None)
    assert (said["account_name"], said["last_digits"]) == ("Demo Bank", ["4321"])
    listed = client.get("/api/v1/expenses/transactions", headers=user_a.headers).json()["items"]
    assert -390050 in {one["amount_minor"] for one in listed}


def test_a_bank_may_count_refunds_and_purchases_in_process_in_its_own_way(
    client: TestClient, user_a: SignedInUser
) -> None:
    rows = (SHOP, REFUND, PENDING, SALARY)
    for total_out, total_in in ((5700, 201000), (4700, 200000), (5000, 201000), (4000, 200000)):
        body = statement(*rows, total_out=total_out, total_in=total_in)
        assert send(client, user_a, body).json()["gap_minor"] == 0, total_out
    assert mistakes(send(client, user_a, statement(*rows, total_out=4700, total_in=201000)))


@pytest.mark.parametrize(
    ("printed", "expected"),
    [
        ({"total_out": 11300.5}, ("total_out", "sum_mismatch", "11300.50", "10100.50")),
        ({"total_in": 1}, ("total_in", "sum_mismatch", "1.00", "200000.00")),
        (
            {"balance_before": 0, "balance_after": 1},
            ("balance_after", "sum_mismatch", "1.00", "189899.50"),
        ),
        ({"balance_after": 1}, ("balance_before", "missing", None, None)),
    ],
)
def test_nothing_is_added_until_the_totals_agree(
    client: TestClient,
    user_a: SignedInUser,
    printed: dict[str, Any],
    expected: tuple[Any, ...],
) -> None:
    assert mistakes(send(client, user_a, statement(**printed))) == [expected]
    assert total(client, user_a) == 0


def test_the_member_can_add_it_as_it_is(client: TestClient, user_a: SignedInUser) -> None:
    body = statement(total_out=11300.5, as_is=True)
    added = send(client, user_a, body).json()
    assert (added["status"], added["added"], added["gap_minor"]) == ("added", 4, 120000)
    [kept] = client.get(STATEMENTS, headers=user_a.headers).json()["items"]
    assert kept["gap_minor"] == 120000
    # It is about the totals only: a row with a mistake is never taken.
    wrong = statement({**SHOP, "amount": 5000}, as_is=True)
    assert mistakes(send(client, user_a, wrong))[0][1] == "wrong_sign"


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        ({"amount": 5000}, ("operations.1.amount", "wrong_sign", "minus", "5000.00")),
        (
            {"operation": "incoming"},
            ("operations.1.amount", "wrong_sign", "plus", "-5000.00"),
        ),
        ({"amount": 0}, ("operations.1.amount", "zero", None, None)),
        ({"date": "2025-12-02"}, ("operations.1.date", "outside_period", None, "2025-12-02")),
        ({"date": "2999-12-02"}, ("operations.1.date", "future", None, "2999-12-02")),
    ],
)
def test_every_wrong_row_is_named(
    client: TestClient, user_a: SignedInUser, change: dict[str, Any], expected: tuple[Any, ...]
) -> None:
    body = statement(COFFEE, {**SHOP, **change}, first="2026-12-01", last="2026-12-20")
    assert mistakes(send(client, user_a, body)) == [expected]
    assert total(client, user_a) == 0


@pytest.mark.parametrize(
    "change",
    [
        {"amount": -5000.123},
        {"amount": "five"},
        {"name": " "},
        {"operation": "unknown"},
        {"currency": "tenge"},
        {"id": "x"},
    ],
)
def test_a_row_in_the_wrong_shape_is_told_by_its_place(
    client: TestClient, user_a: SignedInUser, change: dict[str, Any]
) -> None:
    refused = send(client, user_a, statement(COFFEE, {**SHOP, **change}))
    assert refused.status_code == 422
    error = refused.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"][0]["loc"][:3] == ["body", "operations", 1]


def test_wrong_statements_as_a_whole(client: TestClient, user_a: SignedInUser) -> None:
    turned = statement(first="2026-12-20", last="2026-12-01")
    assert ("last", "before_first", None, None) in mistakes(send(client, user_a, turned))
    wrong: list[dict[str, Any]] = [
        {"last_digits": "4000123412341234"},
        {"operations": []},
        {"bank": ""},
    ]
    for change in wrong:
        assert send(client, user_a, statement(**change)).status_code == 422, change
    nobody = statement(bank="7d1c6f0e-3a55-4c6f-9f0e-0d2f5a1b9c11")
    assert send(client, user_a, nobody).json()["error"]["code"] == "expense_not_found"


def test_the_same_card_never_counts_twice(client: TestClient, user_a: SignedInUser) -> None:
    assert send(client, user_a, statement()).json()["added"] == 4
    # Read again a little differently, and the bank called by another name.
    again = statement({**SHOP, "name": "SHOP 7 ALMATY"}, COFFEE, TAXI, SALARY, bank="DEMO")
    assert send(client, user_a, again).json()["repeated"] == 4
    # The digits of the account and not of the card, in other words again.
    other = statement(bank="Demo JSC", last_digits="9999")
    assert mistakes(send(client, user_a, other)) == [
        ("bank", "same_card", "Demo Bank", "Demo JSC"),
        ("last_digits", "same_card", "4321", "9999"),
    ]
    assert total(client, user_a) == 4
    # Another card of the same bank with operations of its own.
    second = [{**SHOP, "amount": -one} for one in (10, 20, 30, 40)]
    assert send(client, user_a, statement(*second, last_digits="9999")).json()["added"] == 4


def test_the_file_and_the_assistant_read_the_same_card(
    client: TestClient, user_a: SignedInUser
) -> None:
    """The website reads the file of a bank it knows; the assistant sends the same rows."""
    file = {"file": ("s.pdf", (SEED / "statement-freedom.pdf").read_bytes(), "application/pdf")}
    read = client.post(STATEMENTS, files=file, headers=user_a.headers).json()
    assert read["added"] > 3
    listed = client.get(
        "/api/v1/expenses/transactions", params={"limit": 100}, headers=user_a.headers
    ).json()["items"]
    rows = [
        {
            "date": one["date"],
            "amount": one["amount_minor"] / 100,
            "currency": one["currency"],
            "name": one["name"] or "?",
            "operation": "pending" if one["pending"] else "own",
        }
        for one in listed
    ]
    for bank in ("freedom", "Freedom", "Some other name"):
        sent = statement(*rows, bank=bank, last_digits=read["last_digits"][0])
        assert send(client, user_a, sent).json()["repeated"] == read["added"], bank


def test_a_bank_taught_later_takes_the_card_over(client: TestClient, user_a: SignedInUser) -> None:
    template = (SEED / "template-other.json").read_text(encoding="utf-8")
    data = (SEED / "statement-other.pdf").read_bytes()
    checked = client.post(
        "/api/v1/expenses/banks/check",
        files={"file": ("s.pdf", data, "application/pdf")},
        data={"template": template},
        headers=user_a.headers,
    ).json()
    name = checked["template"]["bank"]
    assert send(client, user_a, statement(bank=name)).json()["account_name"] == name
    made = client.post(
        "/api/v1/expenses/banks", json={"template": checked["template"]}, headers=user_a.headers
    )
    assert made.status_code == 201, made.text
    for bank in (made.json()["id"], name.upper()):
        again = send(client, user_a, statement(bank=bank))
        assert again.json()["repeated"] == 4, bank


def test_statements_of_two_members_never_meet(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    assert send(client, user_a, statement()).json()["added"] == 4
    # Not repeated, not the same card, and no word about the other's.
    other = send(client, user_b, statement(bank="Demo JSC", last_digits="9999"))
    assert (other.json()["added"], other.json()["account_name"]) == (4, "Demo JSC")
    assert (total(client, user_a), total(client, user_b)) == (4, 4)
    # The same digits at another bank: found among one's own cards only.
    same = [{**SHOP, "amount": -one} for one in (10, 20, 30, 40)]
    card = send(client, user_b, statement(*same, bank="Other Bank"))
    assert (card.json()["added"], card.json()["account_name"]) == (4, "Other Bank")
    assert (total(client, user_a), total(client, user_b)) == (4, 8)
    [mine] = client.get(STATEMENTS, headers=user_a.headers).json()["items"]
    gone = client.delete(f"{STATEMENTS}/{mine['id']}", headers=user_b.headers)
    assert gone.status_code == 404
