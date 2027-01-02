"""The section Expenses through the API: statements, what the section learns, receipts,
products, categories, the overview. Made-up data from seed/expenses."""

import json
import uuid
from collections.abc import Callable, Iterator
from datetime import date, timedelta
from typing import Any

import httpx2
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.cli.load_demo_expenses import main as load_demo_expenses
from app.core.config import REPO_ROOT, get_settings
from app.core.http import get_http_client
from app.models import (
    ExpenseCategory,
    ExpenseReceipt,
    ExpenseRule,
    ExpenseStatement,
    User,
    UserSection,
)
from app.models.common import utc_now
from app.services.expenses import categories as categories_service
from app.services.expenses import statements
from app.services.expenses.statements import Operation, ParsedStatement, StatementRow
from tests.conftest import SignedInUser

SEED = REPO_ROOT / "seed" / "expenses"
EXAMPLE = json.loads((SEED / "statement-freedom.json").read_text(encoding="utf-8"))
API = "/api/v1/expenses"
LINK = "https://cabinet.wofd.kz/consumer?i=100000000001&f=010100000001&s=3964.00&t=20261224T180540"

Tapes = dict[str, Any]


@pytest.fixture
def tapes() -> Tapes:
    """Answers of the fiscal operator by the number of a receipt."""
    return {"100000000001": json.loads((SEED / "receipt-wofd.json").read_text(encoding="utf-8"))}


@pytest.fixture
def client(make_client: Callable[[], TestClient], tapes: Tapes) -> TestClient:
    client = make_client()

    def answer(request: httpx2.Request) -> httpx2.Response:
        assert request.url.host == "cabinet.wofd.kz"
        found = tapes.get(request.url.params["ticketNumber"])
        if isinstance(found, int):
            return httpx2.Response(found)
        return httpx2.Response(200, json=found if found is not None else {"found": 0})

    def fake() -> Iterator[httpx2.Client]:
        with httpx2.Client(transport=httpx2.MockTransport(answer)) as http:
            yield http

    app = client.app
    assert isinstance(app, FastAPI)
    app.dependency_overrides[get_http_client] = fake
    return client


def upload(client: TestClient, user: SignedInUser, data: bytes) -> Any:
    return client.post(
        f"{API}/statements",
        files={"file": ("statement.pdf", data, "application/pdf")},
        headers=user.headers,
    )


@pytest.fixture
def pdf() -> bytes:
    return (SEED / "statement-freedom.pdf").read_bytes()


@pytest.fixture
def card(monkeypatch: pytest.MonkeyPatch) -> Callable[..., bytes]:
    """A statement with the given rows, without drawing a PDF."""

    def _card(*rows: tuple[str, int, Operation, str], currency: str = "KZT") -> bytes:
        parsed = ParsedStatement("freedom", "Card", "1234", None, None)
        parsed.rows = [
            StatementRow(date.fromisoformat(day), amount, currency, kind.value, kind, details)
            for day, amount, kind, details in rows
        ]
        monkeypatch.setattr(
            "app.services.expenses.banks.parse_statements", lambda data, bank: [parsed]
        )
        return b"%PDF"

    return _card


def get(client: TestClient, user: SignedInUser, path: str, **params: Any) -> Any:
    response = client.get(f"{API}/{path}", params=params, headers=user.headers)
    assert response.status_code == 200, response.text
    return response.json()


def categories(client: TestClient, user: SignedInUser) -> dict[str, str]:
    return {row["code"]: row["id"] for row in get(client, user, "categories")["items"]}


def reply(client: TestClient, user: SignedInUser, key: str, code: str | None, **more: Any) -> Any:
    body = {"key": key, "kind": "expense" if code else "transfer", **more}
    if code:
        body["category_id"] = categories(client, user)[code]
    return client.post(f"{API}/answers", json=body, headers=user.headers)


def code_of(response: Any) -> str:
    return str(response.json()["error"]["code"])


PURCHASE, TRANSFER, INCOMING = Operation.PURCHASE, Operation.TRANSFER, Operation.INCOMING


def test_a_statement_is_read_and_added_once(
    client: TestClient, user_a: SignedInUser, pdf: bytes
) -> None:
    first = upload(client, user_a, pdf)
    assert first.status_code == 200
    statement = first.json()
    assert (statement["status"], statement["last_digits"]) == ("added", ["1234"])
    assert (statement["first"], statement["last"]) == ("2026-12-01", "2026-12-24")
    assert (statement["count"], statement["added"], statement["repeated"]) == (24, 24, 0)
    assert (statement["gap_minor"], statement["lines"], statement["request"]) == (0, [], None)
    assert statement["to_review"] == 21
    assert statement["questions"] == get(client, user_a, "questions")["total"]

    # The section turned on by itself.
    me = client.get("/api/v1/auth/me", headers=user_a.headers).json()
    assert "expenses" in me["enabled_sections"]

    again = upload(client, user_a, pdf).json()
    assert (again["status"], again["added"], again["repeated"]) == ("added", 0, 24)
    assert get(client, user_a, "transactions")["total"] == 24
    # It brought nothing, so there is nothing to take back.
    [kept] = get(client, user_a, "statements")["items"]
    assert (kept["added"], kept["gap_minor"], kept["currency"]) == (24, 0, "KZT")
    assert (kept["period_first"], kept["period_last"]) == ("2026-12-01", "2026-12-24")


def test_only_statements_are_read(client: TestClient, user_a: SignedInUser) -> None:
    assert code_of(upload(client, user_a, b"not a pdf")) == "statement_unknown"
    assert code_of(upload(client, user_a, b"%PDF-1.4 broken")) == "statement_unknown"
    big = upload(client, user_a, b"%PDF" + b"0" * statements.MAX_STATEMENT_BYTES)
    assert (big.status_code, code_of(big)) == (413, "file_too_large")


@pytest.mark.parametrize(
    ("error", "code"),
    [
        (statements.StatementLockedError, "statement_locked"),
        (statements.StatementNoTextError, "statement_no_text"),
        (statements.StatementEmptyError, "statement_empty"),
    ],
)
def test_a_file_says_why_it_does_not_fit(
    client: TestClient,
    user_a: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
    error: type[Exception],
    code: str,
) -> None:
    def fails(data: bytes, bank: str) -> list[ParsedStatement]:
        raise error

    monkeypatch.setattr("app.services.expenses.banks.parse_statements", fails)
    response = upload(client, user_a, b"%PDF")
    assert (response.status_code, code_of(response)) == (400, code)


def test_one_answer_settles_a_shop_for_good(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-11-02", -5000, PURCHASE, "TOO BEREZKA MARKET 14 ALMATY KZ"),
            ("2026-11-05", -7000, PURCHASE, "BEREZKA MARKET 2 ALMATY KZ"),
            ("2026-11-06", -900, PURCHASE, "KIOSK 1 ALMATY KZ"),
        ),
    )
    questions = get(client, user_a, "questions")
    assert questions["total"] == 2
    shop = questions["items"][0]
    assert (shop["about"], shop["name"], shop["count"]) == ("merchant", "BEREZKA MARKET 2", 2)
    assert shop["amount_minor"] == -12000
    # The name speaks of food: the section offers the category, the member decides.
    assert shop["suggested_category_id"] == categories(client, user_a)["groceries"]

    answered = reply(client, user_a, shop["key"], "groceries", name="Berezka").json()
    assert (answered["updated"], answered["left"]) == (2, 1)

    # The next statement does not ask.
    result = upload(
        client, user_a, card(("2026-12-01", -1000, PURCHASE, "BEREZKA MARKET 7 ASTANA KZ"))
    ).json()
    assert result["to_review"] == 0
    row = get(client, user_a, "transactions")["items"][0]
    assert (row["name"], row["review"]) == ("Berezka", None)
    assert row["category_id"] == categories(client, user_a)["groceries"]

    # Answered: there is no question any more, and the answer says what it has settled.
    assert code_of(reply(client, user_a, shop["key"], "home")) == "expense_not_found"
    [rule] = get(client, user_a, "rules", q="berez")["items"]
    assert (rule["settled"], rule["answered_at"][:4]) == (3, str(utc_now().year))

    # Forgotten: asked again, what is settled stays.
    gone = client.delete(f"{API}/rules/{rule['id']}", headers=user_a.headers)
    assert gone.status_code == 204
    again = upload(
        client, user_a, card(("2026-12-02", -1000, PURCHASE, "BEREZKA MARKET 7 ASTANA KZ"))
    ).json()
    assert again["to_review"] == 1


def test_an_answer_for_once_makes_no_rule(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(client, user_a, card(("2026-11-02", -5000, PURCHASE, "KIOSK KZ")))
    key = get(client, user_a, "questions")["items"][0]["key"]
    answered = reply(client, user_a, key, "other", remember=False).json()
    assert (answered["updated"], answered["left"]) == (1, 0)
    assert get(client, user_a, "rules")["total"] == 0
    assert code_of(reply(client, user_a, key, "other")) == "expense_not_found"


def test_a_shop_can_stay_without_a_category(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    def answer(key: str) -> Any:
        body = {"key": key, "kind": "expense"}
        return client.post(f"{API}/answers", json=body, headers=user_a.headers)

    upload(
        client,
        user_a,
        card(
            ("2026-11-02", -5000, PURCHASE, "KIOSK KZ"), ("2026-11-02", -700, TRANSFER, "Anna K.")
        ),
    )
    transfer, shop = (row["key"] for row in get(client, user_a, "questions")["items"])
    # Money for a person is spending only when the member says on what.
    assert (code_of(answer(transfer)), answer(shop).status_code) == ("validation_error", 200)
    # The answer holds for the purchases to come, and can get a category later.
    upload(client, user_a, card(("2026-11-03", -6000, PURCHASE, "KIOSK KZ")))
    assert [row["key"] for row in get(client, user_a, "questions")["items"]] == [transfer]
    without = get(client, user_a, "transactions", without_category=True)["items"]
    assert [(row["name"], row["amount_minor"]) for row in without] == [
        ("KIOSK", -6000),
        ("KIOSK", -5000),
    ]
    [rule] = get(client, user_a, "rules")["items"]
    assert (rule["category_id"], rule["settled"]) == (None, 2)
    changed = client.patch(
        f"{API}/rules/{rule['id']}",
        json={
            "kind": "expense",
            "category_id": categories(client, user_a)["groceries"],
            "past": True,
        },
        headers=user_a.headers,
    ).json()
    assert changed["updated"] == 2


@pytest.mark.parametrize("remember", [True, False])
def test_an_answer_without_a_category_outlives_the_confirmation(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes], remember: bool
) -> None:
    """The bank confirms a purchase later: it is not asked about again, and an answer that
    was for once is not remembered because of that."""
    upload(client, user_a, card(("2026-11-02", -5000, Operation.PENDING, "KIOSK KZ")))
    [asked] = get(client, user_a, "questions")["items"]
    answer = {"key": asked["key"], "kind": "expense", "remember": remember}
    assert client.post(f"{API}/answers", json=answer, headers=user_a.headers).status_code == 200
    upload(client, user_a, card(("2026-11-02", -5000, PURCHASE, "KIOSK KZ")))
    assert get(client, user_a, "questions")["total"] == 0
    [row] = get(client, user_a, "transactions")["items"]
    assert (row["pending"], row["category_id"]) == (False, None)
    assert get(client, user_a, "rules")["total"] == int(remember)


def test_transfers_do_not_count_until_the_member_says_so(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-11-02", -5000, TRANSFER, "Anna K."),
            ("2026-11-03", 90000, INCOMING, "Example Soft LLP"),
            ("2026-11-04", -700, Operation.OWN, "to a deposit"),
            ("2026-11-05", -800, Operation.CASH, "ATM"),
            ("2026-11-06", 30, Operation.REWARD, "cashback"),
            ("2026-11-07", -60, Operation.UNKNOWN, "for the card"),
        ),
    )
    month = get(client, user_a, "overview", month="2026-11")
    # Interest is income. Nothing else counts until the member says what it was.
    assert (month["spent_minor"], month["income_minor"], month["questions"]) == (0, 30, 4)
    about = {row["about"]: row["key"] for row in get(client, user_a, "questions")["items"]}
    assert list(about) == ["sender", "person", "cash", "operation"]

    reply(client, user_a, about["person"], "home")
    client.post(
        f"{API}/answers", json={"key": about["sender"], "kind": "income"}, headers=user_a.headers
    )
    month = get(client, user_a, "overview", month="2026-11")
    assert (month["spent_minor"], month["income_minor"]) == (5000, 90030)


def test_a_purchase_in_process_becomes_final(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(client, user_a, card(("2026-11-02", -5000, Operation.PENDING, "KIOSK KZ")))
    [row] = get(client, user_a, "transactions")["items"]
    assert row["pending"] is True

    final = upload(client, user_a, card(("2026-11-04", -5000, PURCHASE, "KIOSK KZ"))).json()
    assert (final["added"], final["repeated"]) == (0, 1)
    [row] = get(client, user_a, "transactions")["items"]
    assert (row["pending"], row["date"]) == (False, "2026-11-04")

    # Final on the same day: the row is the same one.
    upload(client, user_a, card(("2026-11-08", -90, Operation.PENDING, "KIOSK KZ")))
    upload(client, user_a, card(("2026-11-08", -90, PURCHASE, "KIOSK KZ")))
    rows = get(client, user_a, "transactions")["items"]
    assert [row["pending"] for row in rows] == [False, False]


def test_equal_purchases_of_one_day_are_two(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    coffee = ("2026-11-02", -500, PURCHASE, "KIOSK KZ")
    upload(client, user_a, card(coffee))
    second = upload(client, user_a, card(coffee, coffee)).json()
    assert (second["added"], second["repeated"]) == (1, 1)
    # A row the reader names differently this time is still the same purchase.
    other = upload(client, user_a, card(coffee, ("2026-11-02", -500, PURCHASE, "KI0SK"))).json()
    assert (other["added"], other["repeated"]) == (0, 2)


def test_an_answer_is_taken_back(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-11-02", -5000, PURCHASE, "KIOSK KZ"),
            ("2026-11-03", 400, Operation.REFUND, "KIOSK KZ"),
            ("2026-11-04", -9000, TRANSFER, "Anna K."),
        ),
    )
    asked = get(client, user_a, "questions")["items"]
    # What does not count yet goes before a purchase that does.
    assert [one["about"] for one in asked] == ["person", "merchant"]
    before = get(client, user_a, "transactions")["items"]
    given = [
        reply(client, user_a, asked[0]["key"], "gifts", note="For mom", name="Anna").json(),
        reply(client, user_a, asked[1]["key"], "cafes", name="The kiosk").json(),
    ]
    person = get(client, user_a, "transactions", q="for mom")["items"][0]
    assert (person["name"], person["kind"], person["note"]) == ("Anna", "expense", "For mom")
    assert get(client, user_a, "rules")["total"] == 2

    # Only the member who gave an answer takes it back.
    for answered in given:
        path = f"{API}/answers/{answered['id']}"
        assert client.delete(path, headers=user_b.headers).status_code == 404
        assert client.delete(path, headers=user_a.headers).status_code == 204
        assert client.delete(path, headers=user_a.headers).status_code == 404
    assert get(client, user_a, "rules")["total"] == 0
    after = get(client, user_a, "transactions")["items"]
    # A note is the member's own words: it stays.
    assert after[0].pop("note") == "For mom" and before[0].pop("note") is None
    assert after == before
    again = get(client, user_a, "questions")["items"]
    assert [one["key"] for one in again] == [one["key"] for one in asked]

    # Another answer without a note keeps the words, empty words take them away.
    for note, kept in ((None, "For mom"), ("", None)):
        answered = reply(client, user_a, asked[0]["key"], "gifts", note=note).json()
        assert get(client, user_a, "transactions")["items"][0]["note"] == kept
        client.delete(f"{API}/answers/{answered['id']}", headers=user_a.headers)


def test_a_question_has_the_whole_words_of_every_transfer(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    """Two people in one other bank are two questions, two transfers to one of them are one."""
    first, second, _, again = EXAMPLE["transfers"]["to_another_bank"]
    upload(
        client,
        user_a,
        card(
            ("2026-12-08", -40000, TRANSFER, first),
            ("2026-12-17", -12200, TRANSFER, second),
            ("2026-12-19", -5000, TRANSFER, again),
        ),
    )
    asked = get(client, user_a, "questions")["items"]
    assert [
        [(one["date"], one["details"]) for one in question["transactions"]] for question in asked
    ] == [[("2026-12-08", first), ("2026-12-19", again)], [("2026-12-17", second)]]
    # An answer about one says nothing about the other.
    reply(client, user_a, asked[0]["key"], None)
    [left] = get(client, user_a, "questions")["items"]
    assert (left["key"], left["details"]) == (asked[1]["key"], second)


def test_transfers_to_one_person_can_differ(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-11-04", -1500, TRANSFER, "Anna K."),
            ("2026-11-12", -2500, TRANSFER, "Anna K."),
            ("2026-11-27", -2000, TRANSFER, "Anna K."),
        ),
    )
    [question] = get(client, user_a, "questions")["items"]
    listed = question["transactions"]
    assert [(one["date"], one["amount_minor"]) for one in listed] == [
        ("2026-11-04", -1500),
        ("2026-11-12", -2500),
        ("2026-11-27", -2000),
    ]
    one = {"transaction_id": listed[1]["id"], "remember": False}
    answered = reply(client, user_a, question["key"], "gifts", **one).json()
    assert (answered["updated"], answered["left"]) == (1, 1)
    assert code_of(reply(client, user_a, question["key"], "gifts", **one)) == "expense_not_found"
    assert code_of(reply(client, user_b, question["key"], None, **one)) == "expense_not_found"
    [question] = get(client, user_a, "questions")["items"]
    assert (question["count"], question["amount_minor"]) == (2, -3500)
    assert get(client, user_a, "overview", month="2026-11")["spent_minor"] == 2500
    # Nothing is remembered: the next transfer is asked about too.
    result = upload(client, user_a, card(("2026-12-04", -700, TRANSFER, "Anna K."))).json()
    assert (result["to_review"], get(client, user_a, "rules")["total"]) == (1, 0)


def test_cash_is_spent_only_when_the_member_says_so(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    cash = Operation.CASH
    upload(
        client,
        user_a,
        card(("2026-11-08", -20000, cash, "ATM 1"), ("2026-11-09", -300, cash, "ATM 2")),
    )
    [question] = get(client, user_a, "questions")["items"]
    assert (question["about"], question["count"]) == ("cash", 2)
    body = {"key": question["key"], "kind": "expense"}
    assert client.post(f"{API}/answers", json=body, headers=user_a.headers).status_code == 200
    month = get(client, user_a, "overview", month="2026-11")
    [total] = month["categories"]
    assert total == {
        "category_id": categories(client, user_a)["other"],
        "spent_minor": 20300,
        "limit_minor": None,
    }
    # One answer for every withdrawal, and each keeps its own name.
    rows = get(client, user_a, "transactions")["items"]
    assert [row["name"] for row in rows] == ["ATM 2", "ATM 1"]
    # The category can be gone: cash still counts.
    gone = f"{API}/categories/{total['category_id']}"
    client.delete(gone, headers=user_a.headers)
    assert client.post(f"{API}/answers", json=body, headers=user_a.headers).status_code == 200
    assert get(client, user_a, "overview", month="2026-11")["spent_minor"] == 20300


def test_an_answer_can_be_changed(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    kiosk = [(f"2026-11-0{day}", -100 * day, PURCHASE, "KIOSK KZ") for day in range(1, 5)]
    upload(client, user_a, card(*kiosk))
    codes = categories(client, user_a)
    reply(client, user_a, "shop:kiosk", "cafes")
    rows = get(client, user_a, "transactions")["items"]
    by_hand = f"{API}/transactions/{rows[0]['id']}"
    client.patch(by_hand, json={"category_id": codes["gifts"]}, headers=user_a.headers)
    [rule] = get(client, user_a, "rules")["items"]
    # The one corrected by hand does not hold the answer any more.
    assert rule["settled"] == 3
    path = f"{API}/rules/{rule['id']}"

    def change(code: str | None, **more: Any) -> Any:
        body = {"kind": "expense", "category_id": code and codes[code], **more}
        return client.patch(path, json=body, headers=user_a.headers)

    def held() -> list[str]:
        names = {value: code for code, value in codes.items()}
        items = get(client, user_a, "transactions")["items"]
        return [names[row["category_id"]] for row in items]

    only_new = change("home").json()
    assert (only_new["updated"], only_new["rule"]["settled"]) == (0, 0)
    assert held() == ["gifts", "cafes", "cafes", "cafes"]
    # What it held before is not its answer now, so nothing is left to move.
    assert change("fun", past=True).json()["updated"] == 0
    change("cafes")
    moved = change("groceries", past=True).json()
    assert (moved["updated"], moved["rule"]["settled"]) == (3, 3)
    assert held() == ["gifts", "groceries", "groceries", "groceries"]
    # A shop may lose its category; the answer still moves what it holds.
    assert change(None, past=True).json()["updated"] == 3
    assert change(None, kind="transfer", past=True).json()["updated"] == 3
    assert get(client, user_a, "overview", month="2026-11")["spent_minor"] == 400


def test_refunds_reduce_spending(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-11-02", -5000, PURCHASE, "SHOES KZ"),
            ("2026-11-03", 2000, Operation.REFUND, "SHOES KZ"),
        ),
    )
    reply(client, user_a, "shop:shoes", "clothes")
    month = get(client, user_a, "overview", month="2026-11")
    assert month["spent_minor"] == 3000
    [total] = month["categories"]
    assert (total["category_id"], total["spent_minor"]) == (
        categories(client, user_a)["clothes"],
        3000,
    )


def test_a_receipt_joins_its_purchase_and_splits_it(
    client: TestClient, user_a: SignedInUser, pdf: bytes
) -> None:
    upload(client, user_a, pdf)
    reply(client, user_a, "shop:berezka supermarket", "groceries")
    before = get(client, user_a, "overview", month="2026-12")

    added = client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    assert added.status_code == 201, added.text
    assert added.json()["matched"] is True
    receipt = added.json()["receipt"]
    assert (receipt["date"], receipt["time"], receipt["total_minor"]) == (
        "2026-12-24",
        "18:05",
        396400,
    )
    assert [item["total_minor"] for item in receipt["items"]] == [51000, 118400, 93000, 134000]
    assert receipt["items"][2]["name"] is None

    # Nothing is counted twice; the wine left the groceries.
    after = get(client, user_a, "overview", month="2026-12")
    assert after["spent_minor"] == before["spent_minor"]
    codes = categories(client, user_a)
    spent = {row["category_id"]: row["spent_minor"] for row in after["categories"]}
    was = {row["category_id"]: row["spent_minor"] for row in before["categories"]}
    assert spent[codes["alcohol"]] == 134000
    assert spent[codes["groceries"]] == was[codes["groceries"]] - 134000
    assert sum(spent.values()) == after["spent_minor"]

    # The purchase is found by its category and by a product.
    found = get(client, user_a, "transactions", category_id=codes["alcohol"])
    assert [row["items_count"] for row in found["items"]] == [4]
    apple = receipt["items"][1]["name"].split()[0].upper()
    # It says which one, when the purchase itself does not have the word.
    [by_product] = get(client, user_a, "transactions", q=apple)["items"]
    assert by_product["found_product"] == receipt["items"][1]["name"]
    by_name = get(client, user_a, "transactions", q=by_product["name"])["items"]
    assert by_product["id"] in {row["id"] for row in by_name}
    assert {row["found_product"] for row in by_name} == {None}

    again = client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    assert (again.status_code, code_of(again)) == (409, "receipt_exists")

    # Without the receipt the purchase stays: the statement has it.
    gone = client.delete(f"{API}/receipts/{receipt['id']}", headers=user_a.headers)
    assert gone.status_code == 204
    assert get(client, user_a, "transactions")["total"] == 24


def rule_keys(session: Session, user: SignedInUser) -> set[str]:
    return set(session.scalars(select(ExpenseRule.key).where(ExpenseRule.user_id == user.user.id)))


def test_a_receipt_waits_for_its_statement(
    client: TestClient, db_session: Session, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    added = client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers).json()
    assert added["matched"] is False
    [question] = get(client, user_a, "questions")["items"]
    assert question["key"] == "bin:000140000001"
    reply(client, user_a, question["key"], "groceries")

    result = upload(client, user_a, card(("2026-12-25", -396400, PURCHASE, "BEREZKA KZ"))).json()
    # One purchase, settled already; the bank's name of the shop is learned from it.
    assert result["to_review"] == 0
    [row] = get(client, user_a, "transactions")["items"]
    assert (row["source"], row["items_count"]) == ("statement", 4)
    assert rule_keys(db_session, user_a) == {"bin:000140000001", "shop:berezka"}

    # Taking the upload back leaves the purchase with its receipt.
    [statement] = get(client, user_a, "statements")["items"]
    path = f"{API}/statements/{statement['id']}"
    assert client.delete(path, headers=user_a.headers).status_code == 204
    assert client.delete(path, headers=user_a.headers).status_code == 404
    [row] = get(client, user_a, "transactions")["items"]
    assert row["source"] == "receipt"
    details = get(client, user_a, f"transactions/{row['id']}")
    receipt_id = details["receipt"]["id"]
    client.delete(f"{API}/receipts/{receipt_id}", headers=user_a.headers)
    assert get(client, user_a, "transactions")["total"] == 0


def test_two_names_of_a_shop_are_one_answer(
    client: TestClient, db_session: Session, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-12-24", -396400, PURCHASE, "BEREZKA KZ"),
            ("2026-12-26", -50000, PURCHASE, "BEREZKA KZ"),
        ),
    )
    reply(client, user_a, "shop:berezka", "groceries")
    client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    both = {"bin:000140000001", "shop:berezka"}
    assert rule_keys(db_session, user_a) == both
    page = get(client, user_a, "rules")
    [rule] = page["items"]
    assert (page["total"], rule["key"], rule["settled"]) == (1, "shop:berezka", 2)

    # Changed and forgotten together.
    codes = categories(client, user_a)
    changed = client.patch(
        f"{API}/rules/{rule['id']}",
        json={"kind": "expense", "category_id": codes["alcohol"], "past": True},
        headers=user_a.headers,
    ).json()
    assert (changed["updated"], changed["rule"]["settled"]) == (2, 2)
    [rule] = get(client, user_a, "rules")["items"]
    assert rule["category_id"] == codes["alcohol"]
    assert rule_keys(db_session, user_a) == both
    client.delete(f"{API}/rules/{rule['id']}", headers=user_a.headers)
    assert rule_keys(db_session, user_a) == set()

    # The shop is called in one way everywhere, and a product is in the category of the
    # purchase until it has its own.
    products = get(client, user_a, "products", period="all")["items"]
    assert {one["last_seller"] for one in products} == {"BEREZKA"}
    assert {one["purchase_category_id"] for one in products} == {codes["alcohol"]}


def test_a_shop_known_by_receipts_settles_the_statements_name(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    tapes: Tapes,
    card: Callable[..., bytes],
) -> None:
    client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    reply(client, user_a, "bin:000140000001", "groceries")
    tapes["100000000002"] = tapes["100000000001"]
    # The first receipt takes its row; the second row waits for a receipt of its own.
    upload(
        client,
        user_a,
        card(
            ("2026-12-24", -396400, PURCHASE, "BEREZKA KZ"),
            ("2026-12-26", -396400, PURCHASE, "B-MARKET KZ"),
        ),
    )
    assert get(client, user_a, "questions")["total"] == 1
    second = LINK.replace("i=100000000001", "i=100000000002")
    added = client.post(f"{API}/receipts", json={"url": second}, headers=user_a.headers).json()
    assert added["matched"] is True
    assert get(client, user_a, "questions")["total"] == 0
    assert "shop:b market" in rule_keys(db_session, user_a)


@pytest.mark.parametrize(
    "url",
    [
        "https://example.test/consumer?i=1&f=010100000001&t=20261224T180540",
        "https://cabinet.wofd.kz.example.test/consumer?i=1&f=010100000001&t=20261224T180540",
        "https://cabinet.wofd.kz/consumer?i=1&f=010100000001",
        "https://cabinet.wofd.kz/consumer?i=1&f=010100000001&t=20261399T180540",
        "file://cabinet.wofd.kz/consumer?i=1&f=010100000001&t=20261224T180540",
        "http://[cabinet.wofd.kz",
    ],
)
def test_only_links_of_known_operators_are_asked(
    client: TestClient, user_a: SignedInUser, url: str
) -> None:
    response = client.post(f"{API}/receipts", json={"url": url}, headers=user_a.headers)
    assert (response.status_code, code_of(response)) == (400, "receipt_link_unknown")


@pytest.mark.parametrize(
    ("answer", "status", "code"),
    [
        ({"found": 0}, 404, "receipt_missing"),
        (404, 404, "receipt_missing"),
        (502, 503, "receipt_unavailable"),
        (["other"], 503, "receipt_unavailable"),
        ({"found": 1}, 503, "receipt_unavailable"),
        ({"found": 1, "ticket": [{"text": "a new layout"}]}, 503, "receipt_unavailable"),
        (
            {"found": 1, "ticket": [{"text": "*****"}, {"text": "-----"}]},
            503,
            "receipt_unavailable",
        ),
    ],
)
def test_the_operator_can_fail(
    client: TestClient,
    user_a: SignedInUser,
    tapes: Tapes,
    answer: Any,
    status: int,
    code: str,
) -> None:
    tapes["100000000001"] = answer
    response = client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    assert (response.status_code, code_of(response)) == (status, code)


def test_a_product_is_named_once(client: TestClient, user_a: SignedInUser, tapes: Tapes) -> None:
    client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    # It is named on its own page: the questions are about money only.
    unnamed = next(
        one for one in get(client, user_a, "products", period="all")["items"] if not one["name"]
    )
    assert (unnamed["spent_minor"], get(client, user_a, "questions")["total"]) == (93000, 1)
    path = f"{API}/products/{unnamed['id']}"
    named = client.patch(
        path,
        json={"name": "Nectar", "category_id": categories(client, user_a)["groceries"]},
        headers=user_a.headers,
    )
    assert named.json()["name"] == "Nectar"

    # The next receipt with the same bar code knows it.
    tapes["100000000002"] = tapes["100000000001"]
    second = LINK.replace("i=100000000001", "i=100000000002")
    receipt = client.post(f"{API}/receipts", json={"url": second}, headers=user_a.headers).json()
    assert receipt["receipt"]["items"][2]["name"] == "Nectar"
    product = get(client, user_a, f"products/{unnamed['id']}")
    assert (product["purchases"], product["spent_minor"]) == (2, 186000)
    assert len(product["history"]) == 2

    emptied = client.patch(path, json={"category_id": None}, headers=user_a.headers)
    assert emptied.json()["category_id"] is None


def test_products_are_listed_and_merged(client: TestClient, user_a: SignedInUser) -> None:
    client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    page = get(client, user_a, "products", period="all")
    assert page["total"] == 4
    assert [item["spent_minor"] for item in page["items"]] == [134000, 118400, 93000, 51000]
    wine, apples, unnamed, drink = page["items"]
    # Where it was bought the last time, and for how much one.
    history = get(client, user_a, f"products/{apples['id']}")["history"]
    assert apples["last_seller"] == history[0]["seller"]
    assert apples["last_price_minor"] == round(118400 / history[0]["quantity"])
    codes = categories(client, user_a)
    assert get(client, user_a, "products", period="all", category_id=codes["alcohol"])["total"] == 1
    assert get(client, user_a, "products", period="all", q=apples["name"][:4])["total"] == 1
    assert get(client, user_a, "products", period="month")["limit"] == 50

    merged = client.post(
        f"{API}/products/{unnamed['id']}/merge",
        json={"other_id": drink["id"]},
        headers=user_a.headers,
    ).json()
    assert (merged["name"], merged["spent_minor"]) == (drink["name"], 144000)
    assert get(client, user_a, "products", period="all")["total"] == 3
    lost = client.get(f"{API}/products/{drink['id']}", headers=user_a.headers)
    assert lost.status_code == 404
    itself = client.post(
        f"{API}/products/{wine['id']}/merge",
        json={"other_id": wine["id"]},
        headers=user_a.headers,
    )
    assert itself.status_code == 404


def manual(client: TestClient, user: SignedInUser, **values: Any) -> Any:
    body = {"date": "2026-11-05", "amount_minor": 1500, "name": "Bazaar", **values}
    return client.post(f"{API}/transactions", json=body, headers=user.headers)


def test_manual_transactions(client: TestClient, user_a: SignedInUser) -> None:
    created = manual(client, user_a, note="apples")
    assert created.status_code == 201
    row = created.json()
    assert (row["amount_minor"], row["source"], row["cash"]) == (-1500, "manual", True)
    path = f"{API}/transactions/{row['id']}"
    changed = client.patch(
        path,
        json={"kind": "income", "amount_minor": 2000, "date": "2026-11-06", "note": ""},
        headers=user_a.headers,
    ).json()
    assert (changed["amount_minor"], changed["date"], changed["note"]) == (2000, "2026-11-06", None)
    back = client.patch(path, json={"kind": "expense"}, headers=user_a.headers).json()
    assert back["amount_minor"] == -2000

    tomorrow = str(utc_now().date() + timedelta(days=2))
    assert code_of(manual(client, user_a, date=tomorrow)) == "expense_future_date"
    late = client.patch(path, json={"date": tomorrow}, headers=user_a.headers)
    assert code_of(late) == "expense_future_date"
    stranger = manual(client, user_a, category_id=str(uuid.uuid4()))
    assert code_of(stranger) == "expense_category_not_found"

    assert get(client, user_a, "transactions", without_category=True)["total"] == 1
    assert get(client, user_a, "transactions", kind="income")["total"] == 0
    assert get(client, user_a, "transactions", month="2026-10")["total"] == 0
    assert get(client, user_a, "transactions", q="%")["total"] == 0
    assert client.delete(path, headers=user_a.headers).status_code == 204
    assert client.get(path, headers=user_a.headers).status_code == 404


def test_a_correction_can_teach(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-11-02", -5000, PURCHASE, "KIOSK KZ"),
            ("2026-11-03", -6000, PURCHASE, "KIOSK KZ"),
            ("2026-11-04", -9000, TRANSFER, "Anna K."),
        ),
    )
    person, second, first = get(client, user_a, "transactions")["items"]
    codes = categories(client, user_a)
    path = f"{API}/transactions/{first['id']}"
    once = client.patch(path, json={"category_id": codes["fun"]}, headers=user_a.headers).json()
    assert once["review"] is None
    assert get(client, user_a, "questions")["total"] == 2

    taught = client.patch(
        path,
        json={"category_id": codes["cafes"], "name": "Kiosk", "remember": True},
        headers=user_a.headers,
    ).json()
    # The other one was a question still: the answer settles it.
    assert get(client, user_a, f"transactions/{second['id']}")["category_id"] == codes["cafes"]
    assert taught["alike"] == 1
    # What is settled already changes only when the member says so.
    client.patch(
        path, json={"category_id": codes["home"], "remember": True}, headers=user_a.headers
    )
    assert get(client, user_a, f"transactions/{second['id']}")["category_id"] == codes["cafes"]
    for code in ("cafes", "groceries"):
        client.patch(
            path,
            json={"category_id": codes[code], "remember": True, "past": True},
            headers=user_a.headers,
        )
    moved = get(client, user_a, f"transactions/{second['id']}")
    assert (moved["category_id"], moved["alike"]) == (codes["groceries"], 1)
    # Money for a person is not learned as spending without saying on what.
    unknown = client.patch(
        f"{API}/transactions/{person['id']}",
        json={"kind": "expense", "category_id": None, "remember": True},
        headers=user_a.headers,
    )
    assert unknown.status_code == 422
    assert get(client, user_a, "transactions", key="shop:kiosk")["total"] == 2
    client.patch(
        f"{API}/transactions/{person['id']}",
        json={"kind": "transfer", "remember": True},
        headers=user_a.headers,
    )
    rules = {rule["about"]: rule["name"] for rule in get(client, user_a, "rules")["items"]}
    assert rules == {"merchant": "Kiosk", "person": "Anna K"}

    fixed = client.patch(path, json={"amount_minor": 1}, headers=user_a.headers)
    assert code_of(fixed) == "expense_field_not_editable"
    details = get(client, user_a, f"transactions/{first['id']}")
    assert (details["account_name"], details["account_digits"]) == ("Freedom", "1234")


def test_categories(client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]) -> None:
    assert len(categories(client, user_a)) == 16
    created = client.post(
        f"{API}/categories",
        json={"name": "Hobby", "icon": "tools", "limit_minor": 500000},
        headers=user_a.headers,
    )
    assert created.status_code == 201
    hobby = created.json()
    path = f"{API}/categories/{hobby['id']}"
    twin = client.post(f"{API}/categories", json={"name": "HOBBY"}, headers=user_a.headers)
    assert (twin.status_code, code_of(twin)) == (409, "expense_category_exists")
    renamed = client.patch(
        path, json={"name": "Hobbies", "icon": "study"}, headers=user_a.headers
    ).json()
    assert (renamed["name"], renamed["icon"], renamed["limit_minor"]) == (
        "Hobbies",
        "study",
        500000,
    )
    groceries = categories(client, user_a)["groceries"]
    taken = client.patch(
        f"{API}/categories/{groceries}", json={"name": "hobbies"}, headers=user_a.headers
    )
    assert code_of(taken) == "expense_category_exists"

    # A limit shows before anything is spent.
    [total] = get(client, user_a, "overview")["categories"]
    assert (total["category_id"], total["spent_minor"]) == (hobby["id"], 0)

    upload(client, user_a, card(("2026-11-02", -5000, PURCHASE, "YARN KZ")))
    client.post(
        f"{API}/answers",
        json={"key": "shop:yarn", "kind": "expense", "category_id": hobby["id"]},
        headers=user_a.headers,
    )
    # Without the category its shop is a question again.
    assert client.delete(path, headers=user_a.headers).status_code == 204
    assert get(client, user_a, "questions")["items"][0]["key"] == "shop:yarn"
    assert get(client, user_a, "rules")["total"] == 0
    assert code_of(client.delete(path, headers=user_a.headers)) == "expense_category_not_found"


def test_as_many_categories_as_allowed(
    make_client: Callable[[], TestClient],
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAX_EXPENSE_CATEGORIES", "17")
    client = make_client()

    def add(user: SignedInUser, name: str) -> Any:
        return client.post(f"{API}/categories", json={"name": name}, headers=user.headers)

    assert add(user_a, "One more").status_code == 201
    assert code_of(add(user_a, "And another")) == "expense_category_limit_reached"
    # Neither the names nor the number of A's categories count for B.
    assert add(user_b, "One more").status_code == 201


def test_the_overview_compares_fairly(client: TestClient, user_a: SignedInUser) -> None:
    empty = get(client, user_a, "overview")
    assert (empty["empty"], empty["last_month"], empty["statement_month"]) == (True, None, None)
    assert empty["transactions"] == 0
    assert (empty["currency"], empty["before_minor"], len(empty["months"])) == ("KZT", None, 1)

    today = utc_now().date()  # the member's day, not the one of the computer
    this = today.replace(day=1)
    previous = (this - timedelta(days=1)).replace(day=1)
    manual(client, user_a, date=str(this), amount_minor=700)
    manual(client, user_a, date=str(previous), amount_minor=1000)
    late = this - timedelta(days=1)
    manual(client, user_a, date=str(late), amount_minor=50)
    manual(client, user_a, date=str(this), amount_minor=300, currency="USD")
    now = get(client, user_a, "overview")
    assert now["spent_minor"] == 700
    # The last day of the month before counts only when this month is as far.
    assert now["before_minor"] == (1050 if today.day >= late.day else 1000)
    assert now["days"][0] == 700
    assert [row["spent_minor"] for row in now["months"]] == [1050, 700]
    assert now["other_currencies"] == [{"currency": "USD", "spent_minor": 300}]
    assert (now["empty"], now["last_month"]) == (False, now["month"])
    # Other currencies count as transactions too.
    assert now["transactions"] == 2


def test_monthly_payments_are_noticed(
    client: TestClient, user_a: SignedInUser, card: Callable[..., bytes]
) -> None:
    upload(
        client,
        user_a,
        card(
            ("2026-08-31", -3000, PURCHASE, "MUSIC KZ"),
            ("2026-09-30", -3000, PURCHASE, "MUSIC KZ"),
            ("2026-10-31", -3200, PURCHASE, "MUSIC KZ"),
            # Often, not monthly.
            ("2026-10-01", -500, PURCHASE, "KIOSK KZ"),
            ("2026-10-08", -500, PURCHASE, "KIOSK KZ"),
            ("2026-10-15", -500, PURCHASE, "KIOSK KZ"),
        ),
    )
    [payment] = get(client, user_a, "overview", month="2026-10")["recurring"]
    assert (payment["name"], payment["amount_minor"]) == ("MUSIC", 3200)
    assert payment["next_date"] == "2026-11-30"


def test_nobody_else_reaches_the_records(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, pdf: bytes
) -> None:
    upload(client, user_a, pdf)
    added = client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers).json()
    answered = reply(client, user_a, "shop:city taxi", "transport").json()["id"]
    receipt = added["receipt"]
    row = receipt["transaction_id"]
    product = receipt["items"][0]["product_id"]
    category = categories(client, user_a)["transport"]
    rule = get(client, user_a, "rules")["items"][0]["id"]
    statement = get(client, user_a, "statements")["items"][0]["id"]

    for path in ("transactions", "statements", "rules", "products", "questions"):
        assert get(client, user_b, path)["total"] == 0
    overview = get(client, user_b, "overview", month="2026-12")
    assert (overview["empty"], overview["spent_minor"], overview["questions"]) == (True, 0, 0)

    own = manual(client, user_b).json()["id"]
    mine = get(client, user_b, "categories")["items"][0]["id"]
    refused = [
        client.get(f"{API}/transactions/{row}", headers=user_b.headers),
        client.patch(f"{API}/transactions/{row}", json={"note": "x"}, headers=user_b.headers),
        client.delete(f"{API}/transactions/{row}", headers=user_b.headers),
        client.patch(
            f"{API}/transactions/{own}", json={"category_id": category}, headers=user_b.headers
        ),
        client.delete(f"{API}/receipts/{receipt['id']}", headers=user_b.headers),
        client.delete(f"{API}/statements/{statement}", headers=user_b.headers),
        client.delete(f"{API}/rules/{rule}", headers=user_b.headers),
        client.patch(f"{API}/rules/{rule}", json={"kind": "transfer"}, headers=user_b.headers),
        client.delete(f"{API}/answers/{answered}", headers=user_b.headers),
        client.get(f"{API}/products/{product}", headers=user_b.headers),
        client.patch(f"{API}/products/{product}", json={"name": "x"}, headers=user_b.headers),
        client.post(
            f"{API}/products/{product}/merge",
            json={"other_id": receipt["items"][1]["product_id"]},
            headers=user_b.headers,
        ),
        client.patch(f"{API}/categories/{category}", json={"name": "x"}, headers=user_b.headers),
        client.delete(f"{API}/categories/{category}", headers=user_b.headers),
        client.post(
            f"{API}/answers",
            json={"key": "shop:azs sever n", "kind": "expense", "category_id": category},
            headers=user_b.headers,
        ),
        client.post(
            f"{API}/answers",
            json={"key": "shop:azs sever n", "kind": "expense", "category_id": mine},
            headers=user_b.headers,
        ),
    ]
    assert [response.status_code for response in refused] == [404] * len(refused)
    assert get(client, user_a, "transactions")["total"] == 24
    assert get(client, user_a, f"transactions/{row}")["note"] is None
    assert get(client, user_a, "rules")["items"][0]["kind"] == "expense"


def test_two_members_with_the_same_statement_and_receipt(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, pdf: bytes
) -> None:
    """Their keys, sums and days are equal, so only the filter by the member keeps them
    apart: whatever B does, the records of A stay as they were."""
    second = LINK.replace("i=100000000001", "i=100000000009")
    own = {}
    for user in (user_a, user_b):
        added = upload(client, user, pdf).json()
        assert (added["added"], added["repeated"]) == (24, 0)
        receipt = client.post(f"{API}/receipts", json={"url": LINK}, headers=user.headers).json()
        assert receipt["receipt"]["seller"]
        assert reply(client, user, "shop:city taxi", "transport").status_code == 200
        own[user.user.id] = receipt["receipt"]
    custom = client.post(
        f"{API}/categories",
        json={"name": "Hobby", "icon": "gift", "limit_minor": None},
        headers=user_a.headers,
    )
    assert custom.status_code == 201, custom.text
    foreign = custom.json()["id"]

    def everything(user: SignedInUser) -> list[Any]:
        paths = ("transactions", "statements", "rules", "questions", "categories", "sellers")
        found = [get(client, user, path) for path in paths]
        products = get(client, user, "products", period="all")
        rows = [get(client, user, f"transactions/{one['id']}") for one in found[0]["items"]]
        return [*found, products, rows, get(client, user, "overview", month="2026-12")]

    before = everything(user_a)
    assert "Hobby" not in {one["name"] for one in get(client, user_b, "categories")["items"]}
    asked = client.get(f"{API}/receipts/assistant-request", headers=user_b.headers)
    assert (asked.status_code, "Hobby" in asked.text) == (200, False)

    # The ids of A in the bodies of B's own records.
    row = get(client, user_b, "transactions")["items"][0]
    rule = get(client, user_b, "rules")["items"][0]
    question = get(client, user_b, "questions")["items"][0]
    products = [item["product_id"] for item in own[user_b.user.id]["items"]]
    theirs = own[user_a.user.id]["items"][1]["product_id"]
    today = get(client, user_b, "overview")["today"]
    refused = [
        client.request(method, f"{API}/{path}", json=body, headers=user_b.headers)
        for method, path, body in (
            (
                "POST",
                "answers",
                {"key": question["key"], "kind": "expense", "category_id": foreign},
            ),
            ("PATCH", f"rules/{rule['id']}", {"kind": "expense", "category_id": foreign}),
            ("PATCH", f"products/{products[0]}", {"category_id": foreign}),
            ("POST", f"products/{products[0]}/merge", {"other_id": theirs}),
            ("PATCH", f"transactions/{row['id']}", {"category_id": foreign}),
            (
                "POST",
                "transactions",
                {"name": "x", "amount_minor": 100, "date": today, "category_id": foreign},
            ),
        )
    ]
    assert [response.status_code for response in refused] == [404] * len(refused)

    # B changes everything of B's own that has a double.
    codes = categories(client, user_b)
    changed = client.patch(
        f"{API}/rules/{rule['id']}",
        json={"kind": "expense", "category_id": codes["other"], "past": True},
        headers=user_b.headers,
    )
    assert changed.json()["updated"] > 0
    while questions := get(client, user_b, "questions")["items"]:
        one = questions[0]
        assert reply(client, user_b, one["key"], "groceries").status_code == 200
    merged = client.post(
        f"{API}/products/{products[0]}/merge",
        json={"other_id": products[1]},
        headers=user_b.headers,
    )
    assert merged.status_code == 200
    for path in (
        f"categories/{codes['groceries']}",
        f"receipts/{own[user_b.user.id]['id']}",
        f"statements/{get(client, user_b, 'statements')['items'][0]['id']}",
    ):
        assert client.delete(f"{API}/{path}", headers=user_b.headers).status_code == 204
    client.post(f"{API}/receipts", json={"url": second}, headers=user_b.headers)
    assert everything(user_a) == before


def test_sellers(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, card: Callable[..., bytes]
) -> None:
    today = utc_now().date()  # the member's day, not the one of the computer
    recent, old = str(today), str(today - timedelta(days=200))
    upload(
        client,
        user_a,
        card(
            (recent, -5000, PURCHASE, "BEREZKA MARKET 14 ALMATY KZ"),
            (recent, -7001, PURCHASE, "BEREZKA MARKET 2 ALMATY KZ"),
            (recent, 1000, Operation.REFUND, "BEREZKA MARKET 2 ALMATY KZ"),
            (old, -9000, PURCHASE, "KIOSK KZ"),
            (recent, -4000, TRANSFER, "Anna K."),
            (recent, -60, Operation.UNKNOWN, "for the card"),
        ),
    )
    upload(client, user_a, card((recent, -99, PURCHASE, "KIOSK KZ"), currency="USD"))
    # A person is not a seller, even when the money was spending.
    person = next(
        one for one in get(client, user_a, "questions")["items"] if one["about"] == "person"
    )
    reply(client, user_a, person["key"], "home")

    # Branches are one seller; other currencies come last.
    month = get(client, user_a, "sellers")["items"]
    assert [(one["currency"], one["spent_minor"], one["purchases"]) for one in month] == [
        ("KZT", 11001, 2),
        ("USD", 99, 1),
    ]
    assert month[0]["average_minor"] == 6000
    everything = get(client, user_a, "sellers", period="all")
    assert (everything["total"], everything["items"][1]["name"]) == (3, "KIOSK")
    assert get(client, user_a, "sellers", period="all", q="berez")["total"] == 1

    # The same name joins them, and the purchase leads to its seller.
    for key, name in (("shop:berezka market", "Kiosk"), ("shop:kiosk", "KIOSK")):
        assert reply(client, user_a, key, "groceries", name=name).status_code == 200
    [joined, _] = get(client, user_a, "sellers", period="all")["items"]
    assert (joined["spent_minor"], joined["purchases"]) == (20001, 3)
    assert joined["category_id"] == categories(client, user_a)["groceries"]
    details = get(client, user_a, f"sellers/{joined['id']}")
    assert (details["first_date"], details["last_date"]) == (old, recent)
    assert len(details["history"]) == 4
    assert details["months"][-1] == {"month": recent[:7], "spent_minor": 11001}
    assert details["months"][0]["spent_minor"] == 9000
    assert (details["products"], details["addresses"]) == ([], [])
    first = get(client, user_a, f"transactions/{details['history'][0]['id']}")
    assert first["seller_id"] == joined["id"]
    moved = get(client, user_a, "transactions", key=person["key"])["items"][0]
    assert get(client, user_a, f"transactions/{moved['id']}")["seller_id"] is None

    # Another member sees nothing of it.
    assert get(client, user_b, "sellers", period="all")["total"] == 0
    path = f"{API}/sellers/{joined['id']}"
    assert client.get(path, headers=user_b.headers).status_code == 404


def test_what_a_seller_sold(client: TestClient, user_a: SignedInUser) -> None:
    client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    manual(client, user_a, name="Bazaar")
    found = get(client, user_a, "sellers", period="all")["items"]
    assert [one["spent_minor"] for one in found] == [396400, 1500]
    details = get(client, user_a, f"sellers/{found[0]['id']}")
    assert [one["spent_minor"] for one in details["products"]] == [134000, 118400, 93000, 51000]
    assert len(details["addresses"]) == 1
    assert details["history"][0]["items_count"] == 4


def test_the_same_receipt_of_two_members(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    for user in (user_a, user_b):
        response = client.post(f"{API}/receipts", json={"url": LINK}, headers=user.headers)
        assert response.status_code == 201


def test_a_receipt_of_a_refund_and_of_an_answered_purchase(
    client: TestClient, user_a: SignedInUser, tapes: Tapes, card: Callable[..., bytes]
) -> None:
    upload(client, user_a, card(("2026-12-24", -396400, PURCHASE, "BEREZKA KZ")))
    reply(client, user_a, "shop:berezka", "groceries", remember=False)
    added = client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers).json()
    assert added["matched"] is True
    # The answer was for once, but the receipt names the shop: it is known from now on.
    [rule] = get(client, user_a, "rules")["items"]
    assert rule["key"] == "bin:000140000001"

    # Another purchase of the same shop, not answered yet, settles by its receipt.
    upload(client, user_a, card(("2026-12-25", -396400, PURCHASE, "B-14 KZ")))
    tapes["100000000002"] = tapes["100000000001"]
    second = LINK.replace("i=100000000001", "i=100000000002")
    client.post(f"{API}/receipts", json={"url": second}, headers=user_a.headers)
    assert get(client, user_a, "questions")["total"] == 0


def test_demo_months(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    capsys: pytest.CaptureFixture[str],
) -> None:
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)
    factory = sessionmaker(bind=engine)
    email = user_a.user.email
    settings = get_settings()
    production = settings.model_copy(update={"app_env": "production"})
    assert load_demo_expenses([email], factory, production) == 1
    assert load_demo_expenses(["nobody@example.test"], factory, settings) == 1
    assert load_demo_expenses([email], factory, settings) == 0
    assert "transactions and" in capsys.readouterr().out
    assert load_demo_expenses([email], factory, settings) == 1

    month = get(client, user_a, "overview")
    assert len(month["months"]) == 6
    assert month["recurring"]
    # Old enough for the reminders on Today.
    assert reminders(client, user_a) == ["expenses.receipts", "expenses.statement"]
    assert get(client, user_a, "questions")["total"] == 5
    # A statement a month.
    assert get(client, user_a, "statements")["total"] == 6


def reminders(client: TestClient, user: SignedInUser) -> list[str]:
    page = client.get("/api/v1/reminders/today", headers=user.headers).json()
    return sorted(one["kind"] for one in page["items"] if one["section"] == "expenses")


def test_reminders_of_receipts_and_statements(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    pdf: bytes,
) -> None:
    client.patch("/api/v1/auth/me", json={"enabled_sections": ["expenses"]}, headers=user_a.headers)
    # The empty section asks for the first statement itself.
    assert reminders(client, user_a) == []
    upload(client, user_a, pdf)
    # Statements are here, receipts are not.
    assert reminders(client, user_a) == ["expenses.receipts"]
    client.post(f"{API}/receipts", json={"url": LINK}, headers=user_a.headers)
    assert reminders(client, user_a) == []

    # Both long ago, the section has been on for longer.
    ago = utc_now() - timedelta(days=60)
    for model in (ExpenseReceipt, ExpenseStatement, UserSection):
        db_session.execute(update(model).values(created_at=ago))
    db_session.commit()
    assert reminders(client, user_a) == ["expenses.receipts", "expenses.statement"]
    assert reminders(client, user_b) == []
    # Somebody else's upload closes nothing.
    upload(client, user_b, pdf)
    assert reminders(client, user_a) == ["expenses.receipts", "expenses.statement"]


def test_two_first_requests_make_one_set_of_categories(
    db_session: Session, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The page asks for the overview and the questions at once: neither may fail."""
    user = db_session.get_one(User, user_a.user.id)
    look = categories_service.list_categories
    first = [True]

    def _list(session: Session, member: User) -> list[ExpenseCategory]:
        found = look(session, member)
        if first and not found:
            # The other request comes in between: it has seen nothing as well.
            first.clear()
            with Session(db_session.get_bind()) as other:
                categories_service.ensure_categories(other, other.get_one(User, member.id))
                other.commit()
        return found

    monkeypatch.setattr(categories_service, "list_categories", _list)
    codes = [row.code for row in categories_service.ensure_categories(db_session, user)]
    assert codes == [code for code, _ in categories_service.STARTING]
