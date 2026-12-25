"""Receipts read by an assistant: the request, reading the answer whatever shape it has,
and adding what the member has looked through. Made-up data."""

import json
import re
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ExpenseRule, Locale, User
from app.services.assistant_requests import TEXTS_DIR
from app.services.expenses import receipts
from app.services.expenses.ofd import ParsedReceipt, ReceiptLink
from app.services.expenses.statements import Operation, ParsedStatement, StatementRow
from tests.conftest import SignedInUser

API = "/api/v1/expenses"
DAY = "2026-12-20"
# Numbers with a right last digit: made up.
BIN = "010140000004"
EAN = "4006381333931"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def raw(**changes: Any) -> dict[str, Any]:
    return {
        "seller": "Birch",
        "bin": None,
        "address": "1 Example Street",
        "date": DAY,
        "time": "18:05",
        "currency": "KZT",
        "total": 1870.0,
        "payment": "card",
        "refund": False,
        "category": "groceries",
        "items": [
            {"name": "Milk 1 l", "quantity": 2, "total": 1120, "category": "groceries"},
            {"name": "Dish sponges", "quantity": 1, "total": 750, "category": "home"},
        ],
        **changes,
    }


def document(*found: dict[str, Any]) -> str:
    return json.dumps({"format": "lifebase.receipts", "version": 1, "receipts": found})


def check(client: TestClient, user: SignedInUser, text: str) -> Any:
    response = client.post(f"{API}/receipts/check", json={"text": text}, headers=user.headers)
    assert response.status_code == 200, response.text
    return response.json()


def read(client: TestClient, user: SignedInUser, **changes: Any) -> Any:
    [one] = check(client, user, document(raw(**changes)))["receipts"]
    return one


def chosen(one: dict[str, Any], **changes: Any) -> dict[str, Any]:
    """A receipt as the website sends it after the member has looked it through."""
    return {key: value for key, value in one.items() if key not in ("known", "here")} | changes


def add(client: TestClient, user: SignedInUser, *found: dict[str, Any]) -> Any:
    response = client.post(f"{API}/receipts/batch", json={"receipts": found}, headers=user.headers)
    assert response.status_code == 201, response.text
    return response.json()


def rows(client: TestClient, user: SignedInUser) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = client.get(f"{API}/transactions", headers=user.headers).json()[
        "items"
    ]
    return found


def categories(client: TestClient, user: SignedInUser) -> dict[str, str]:
    found = client.get(f"{API}/categories", headers=user.headers).json()["items"]
    return {row["code"] or row["name"]: row["id"] for row in found}


def upload(
    client: TestClient, user: SignedInUser, monkeypatch: pytest.MonkeyPatch, *names: str
) -> None:
    """A statement with purchases of 1870 at these shops, a day later."""
    parsed = ParsedStatement("freedom", "Card", "1234", None, None)
    day = date.fromisoformat(DAY) + timedelta(days=1)
    kind = Operation.PURCHASE
    parsed.rows = [StatementRow(day, -187000, "KZT", kind.value, kind, name) for name in names]
    monkeypatch.setattr("app.services.expenses.banks.parse_statements", lambda data, bank: [parsed])
    files = {"file": ("statement.pdf", b"%PDF", "application/pdf")}
    response = client.post(f"{API}/statements", files=files, headers=user.headers)
    assert response.status_code == 200, response.text


# ---- The request ----


@pytest.mark.parametrize("locale", list(Locale))
def test_the_example_of_the_request_is_an_answer_the_section_reads(
    client: TestClient, user_a: SignedInUser, locale: Locale
) -> None:
    client.patch("/api/v1/auth/me", json={"locale": locale.value}, headers=user_a.headers)
    text = client.get(f"{API}/receipts/assistant-request", headers=user_a.headers).json()["text"]
    template = (TEXTS_DIR / f"receipts.{locale}.md").read_text(encoding="utf-8")
    assert text.startswith(template.splitlines()[0])
    assert "{{" not in text
    assert "- `groceries`\n- `cafes`\n" in text
    result = check(client, user_a, text)
    [one] = result["receipts"]
    assert (one["total_minor"], one["date"], one["time"]) == (187000, "2026-12-24", "18:05")
    assert sum(item["total_minor"] for item in one["items"]) == one["total_minor"]
    mine = categories(client, user_a)
    assert [item["category_id"] for item in one["items"]] == [mine["groceries"], mine["home"]]


def test_the_request_calls_categories_as_the_member_does(
    client: TestClient, user_a: SignedInUser
) -> None:
    mine = categories(client, user_a)
    client.patch(
        f"{API}/categories/{mine['fun']}", json={"name": "Going out"}, headers=user_a.headers
    )
    client.post(
        f"{API}/categories", json={"name": "Garden", "icon": "tools"}, headers=user_a.headers
    )
    text = client.get(f"{API}/receipts/assistant-request", headers=user_a.headers).json()["text"]
    assert "- `Going out`" in text and "- `Garden`" in text and "- `fun`" not in text
    garden = categories(client, user_a)["Garden"]
    assert read(client, user_a, category="garden ")["category_id"] == garden
    # The assistant may know the starting name too.
    assert read(client, user_a, category="fun")["category_id"] == mine["fun"]


# ---- Reading the answer ----


def test_an_answer_in_several_pieces_with_words_around(
    client: TestClient, user_a: SignedInUser
) -> None:
    text = (
        "Here are [two] receipts:\n```json\n"
        + document(raw())
        + "\n```\nand the rest as a list\n"
        + json.dumps([raw(seller="Oak", total=5), "note"])
        + "\n"
        + json.dumps(raw(seller="Pine", total=6))
        + "\nLoad the file into LifeBase."
    )
    result = check(client, user_a, "\ufeff" + text)
    assert [one["seller"] for one in result["receipts"]] == ["Birch", "Oak", "Pine"]
    assert result["problem"] is None
    # Looking through stores nothing.
    assert rows(client, user_a) == []


@pytest.mark.parametrize(
    ("text", "problem", "near", "line"),
    [
        ("I see no pictures.", "no_json", None, None),
        ("[" * 500, "no_json", None, None),
        (document(raw(), raw(seller="Oak"))[:-60], "cut", "Oak", None),
        ("[" + json.dumps(raw()) + ', {"seller": "Oak", "total": 5', "cut", "Oak", None),
        ('{"receipts": [\n{"seller": "Birch",\n"total": five}]}', "broken", "Birch", 3),
        ('{"receipts": ' + "[" * 200_000 + "]" * 200_000 + "}", "broken", None, None),
        ('{"total": ' + "9" * 5000 + "}", "broken", None, None),
        ('{"format": "lifebase.program", "workouts": []}', "foreign", None, None),
        ("[1, 2]", "foreign", None, None),
        (document(), "empty", None, None),
        (document(*[raw()] * 101), "too_many", None, None),
        (document(raw(items=[{"name": "Milk", "total": 1}] * 501)), "too_many", None, None),
    ],
)
def test_an_answer_that_cannot_be_used(
    client: TestClient,
    user_a: SignedInUser,
    text: str,
    problem: str,
    near: str | None,
    line: int | None,
) -> None:
    result = check(client, user_a, text)
    assert date.fromisoformat(result.pop("today"))
    assert result == {
        "receipts": [],
        "problem": problem,
        "near": near,
        "line": line,
    }


@pytest.mark.parametrize(
    ("value", "minor"),
    [
        (1010.5, 101050),
        ("1 020,50 \u20b8", 102050),
        ("1,010.50", 101050),
        ("1.010", 101000),
        ("19,9", 1990),
        ("3964", 396400),
        (0.1 + 0.2, 30),
        (0, None),
        (-5, None),
        ("-5", None),
        (True, None),
        (None, None),
        ("none", None),
        (1e300, None),
        ([5], None),
    ],
)
def test_sums(client: TestClient, user_a: SignedInUser, value: Any, minor: int | None) -> None:
    assert read(client, user_a, total=value)["total_minor"] == minor


@pytest.mark.parametrize(
    ("field", "value", "found"),
    [
        ("date", "24.12.2026", "2026-12-24"),
        ("date", "2026-12-24T18:05", "2026-12-24"),
        ("date", "2026-02-30", None),
        ("date", "yesterday", None),
        ("date", 20261224, None),
        ("time", "9:05:33", "09:05"),
        ("time", "25:00", None),
        ("time", None, None),
        ("currency", "usd", "USD"),
        ("currency", "\u20b8", "KZT"),
        ("currency", None, "KZT"),
        ("seller", "  Birch \n market ", "Birch market"),
        ("seller", "", None),
        ("seller", {"name": "Birch"}, None),
        ("seller", "Bi\ud83drch\0", "Birch"),
        ("bin", BIN, BIN),
        ("bin", int("9" + BIN[1:]), None),
        ("bin", "010140000010", None),
        ("bin", "000000000000", None),
        # The first set of weights gives 10 here, so the second one decides.
        ("bin", "050000000009", "050000000009"),
        ("bin", "050000000000", None),
        ("refund", "no", False),
        ("refund", True, True),
        ("category", "groceries, home", None),
        ("category", ["groceries"], None),
        ("items", None, []),
        ("items", ["Milk"], []),
    ],
)
def test_other_fields(
    client: TestClient, user_a: SignedInUser, field: str, value: Any, found: Any
) -> None:
    name = {"bin": "seller_bin", "category": "category_id"}.get(field, field)
    assert read(client, user_a, **{field: value})[name] == found


def test_rows(client: TestClient, user_a: SignedInUser) -> None:
    items = [
        {"name": "Cheese", "quantity": "0,512 kg", "total": "2 100,00", "barcode": EAN},
        {"name": "Tea", "quantity": None, "total": None, "barcode": EAN[:-1] + "0"},
        {"name": None, "quantity": -1, "total": 5, "barcode": 40063813},
        {"quantity": "many", "total": 5, "barcode": "00000000"},
    ]
    found = read(client, user_a, items=items)["items"]
    assert [(item["quantity"], item["total_minor"], item["gtin"]) for item in found] == [
        (0.512, 210000, "0" + EAN),
        (1, 0, None),
        (1, 500, None),
        (1, 500, None),
    ]
    assert [item["name"] for item in found] == ["Cheese", "Tea", None, None]


# ---- Adding ----


def test_several_receipts_at_once(client: TestClient, user_a: SignedInUser) -> None:
    mine = categories(client, user_a)
    found = check(
        client,
        user_a,
        document(
            raw(payment="cash"),
            raw(seller="Oak", total=500, items=[], category=None),
            raw(),
        ),
    )["receipts"]
    assert [one["here"] for one in found] == [False, False, True]
    assert [one["cash"] for one in found] == [True, False, False]
    result = add(client, user_a, *map(chosen, found))
    # The third is the first one, photographed twice. Oak has no category: a question.
    assert result == {"added": 2, "matched": 0, "skipped": 1, "to_review": 1}
    birch = next(row for row in rows(client, user_a) if row["name"] == "Birch")
    assert (birch["category_id"], birch["cash"], birch["source"]) == (
        mine["groceries"],
        True,
        "receipt",
    )
    details = client.get(f"{API}/transactions/{birch['id']}", headers=user_a.headers).json()
    assert [item["category_id"] for item in details["receipt"]["items"]] == [
        mine["groceries"],
        mine["home"],
    ]
    # The section is on, and the answer about the shop is a rule.
    [rule] = client.get(f"{API}/rules", headers=user_a.headers).json()["items"]
    assert (rule["name"], rule["category_id"]) == ("Birch", mine["groceries"])

    # Next time the shop is known: the member's answer stands, whatever the assistant says.
    again = read(client, user_a, date="2026-12-21", category="cafes")
    assert (again["known"], again["category_id"], again["here"]) == (
        True,
        mine["groceries"],
        False,
    )
    add(client, user_a, chosen(again, category_id=mine["cafes"]))
    assert {row["category_id"] for row in rows(client, user_a) if row["name"] == "Birch"} == {
        mine["groceries"]
    }


def test_the_shops_name_gives_a_category_when_the_assistant_does_not(
    client: TestClient, user_a: SignedInUser
) -> None:
    one = read(client, user_a, seller="Corner Coffee", category=None)
    assert one["category_id"] == categories(client, user_a)["cafes"]


def test_it_joins_the_purchase_of_a_statement(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    upload(client, user_a, monkeypatch, "BIRCH MARKET", "BIRCH MARKET", "OAK")
    mine = categories(client, user_a)
    result = add(client, user_a, chosen(read(client, user_a, bin=BIN)))
    assert (result["added"], result["matched"]) == (1, 1)
    # One answer settles the shop's other purchase too; Oak is still a question.
    assert result["to_review"] == 1
    found = rows(client, user_a)
    assert len(found) == 3
    settled = [row["category_id"] for row in found if row["name"] != "OAK"]
    assert settled == [mine["groceries"]] * 2
    # Both names of the shop are known from now on.
    keys = select(ExpenseRule.key).where(ExpenseRule.user_id == user_a.user.id)
    assert set(db_session.scalars(keys)) == {f"bin:{BIN}", "shop:birch market"}


def test_the_same_answer_of_two_members(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    upload(client, user_a, monkeypatch, "BIRCH MARKET")
    add(client, user_a, chosen(read(client, user_a, bin=BIN)))
    before = rows(client, user_a)
    # B knows nothing about the shop, the receipt or the purchase of A.
    one = read(client, user_b, bin=BIN)
    assert one["here"] is False
    result = add(client, user_b, chosen(one))
    assert (result["added"], result["matched"], result["skipped"]) == (1, 0, 0)
    assert [row["name"] for row in rows(client, user_b)] == ["Birch"]
    assert rows(client, user_a) == before


def test_a_receipt_that_looks_the_same_only_on_the_members_word(
    client: TestClient, user_a: SignedInUser
) -> None:
    one = read(client, user_a)
    add(client, user_a, chosen(one))
    assert read(client, user_a)["here"] is True
    # A receipt without its time could be the one that is here.
    assert read(client, user_a, time=None)["here"] is True
    assert read(client, user_a, time="18:06")["here"] is False
    assert add(client, user_a, chosen(one))["skipped"] == 1
    assert add(client, user_a, chosen(one, again=True))["added"] == 1
    assert len(rows(client, user_a)) == 2


def test_the_link_of_a_receipt_an_assistant_has_read(
    db_session: Session, user_a: SignedInUser
) -> None:
    session, user = db_session, db_session.get_one(User, user_a.user.id)
    parsed = ParsedReceipt("Birch", None, None, date(2026, 12, 20), "18:05", 187000, False, False)
    receipts.add_receipt(session, user, None, parsed)
    link = ReceiptLink("010100000001", "100000000001", parsed.date)
    with pytest.raises(receipts.ReceiptExistsError):
        receipts.add_receipt(session, user, link, parsed)
    # Two receipts of one minute with numbers of their own are different purchases.
    later = ParsedReceipt("Birch", None, None, date(2026, 12, 21), "18:05", 187000, False, False)
    receipts.add_receipt(session, user, link, later)
    other = ReceiptLink("010100000001", "100000000002", later.date)
    receipts.add_receipt(session, user, other, later)


def test_what_cannot_be_added(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    good = chosen(read(client, user_a))
    theirs = categories(client, user_b)["groceries"]
    refused: list[tuple[dict[str, Any], int]] = [
        ({"date": (date.today() + timedelta(days=3)).isoformat()}, 422),
        ({"date": None}, 422),
        ({"total_minor": None}, 422),
        ({"total_minor": 0}, 422),
        ({"seller": " "}, 422),
        ({"category_id": theirs}, 404),
        ({"items": [{"name": "Milk", "total_minor": 5, "category_id": theirs}]}, 404),
    ]
    for changes, status in refused:
        # All or none: the good one is not added either.
        response = client.post(
            f"{API}/receipts/batch",
            json={"receipts": [good, {**good, "time": "10:00", **changes}]},
            headers=user_a.headers,
        )
        assert response.status_code == status, changes
    assert rows(client, user_a) == []
    long = client.post(
        f"{API}/receipts/check", json={"text": " " * 1_000_001}, headers=user_a.headers
    )
    assert long.status_code == 422


def test_the_requests_say_the_same_in_every_language() -> None:
    def shape(locale: Locale) -> list[str]:
        text = (TEXTS_DIR / f"receipts.{locale}.md").read_text(encoding="utf-8")
        return re.findall(r"`([a-z_.]+)`|\{\{(\w+)\}\}", text)

    assert shape(Locale.EN) == shape(Locale.RU)
