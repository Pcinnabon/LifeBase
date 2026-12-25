"""A statement that was read in part: nothing is added before the member decides, and an
assistant's answer counts only when the statement itself confirms it. The statements are
plain text here: the words of the banks come from seed/expenses and app/money_formats."""

import json
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.config import REPO_ROOT
from app.models import Locale
from app.services.expenses.corrections import MAX_FOUND
from app.services.expenses.formats import load_format
from app.services.expenses.statements import Page, parse_text
from tests.conftest import SignedInUser

SEED = REPO_ROOT / "seed" / "expenses"
API = "/api/v1/expenses"
WORDS = load_format("freedom")
EXAMPLE: dict[str, Any] = json.loads((SEED / "statement-freedom.json").read_text(encoding="utf-8"))
PURCHASE = next(word for word, code in WORDS["operations"].items() if code == "purchase")

SHOP = f"24.12.2026 -1,000.00 \u20b8 KZT {PURCHASE} SHOP ONE"
MISPRINT = f"23.12.2026 -3,9OO.OO \u20b8 KZT {PURCHASE} KOFE 3"
KOFE = {"date": "2026-12-23", "amount": -3900, "currency": "KZT", "name": "KOFE 3"}


def text_of(*rows: str, total: str = "4,900.00") -> str:
    summary = f"{WORDS['summary']}: {PURCHASE} -{total}\u20b8" if total else ""
    columns = " ".join(WORDS["columns"])
    return "\n".join([EXAMPLE["title"], *EXAMPLE["header"], summary, columns, *rows])


@pytest.fixture
def client(make_client: Callable[[], TestClient], monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(
        "app.services.expenses.banks.parse_statements",
        lambda data, bank: parse_text(WORDS, data.decode()),
    )
    monkeypatch.setattr(
        "app.services.expenses.banks.read_pdf", lambda data: [Page(data.decode(), [], [])]
    )
    return make_client()


def send(
    client: TestClient, user: SignedInUser, text: str, path: str = "statements", **form: Any
) -> Any:
    files = {"file": ("statement.pdf", text.encode(), "application/pdf")}
    return client.post(f"{API}/{path}", files=files, data=form, headers=user.headers)


def check(client: TestClient, user: SignedInUser, text: str, answer: Any, **form: Any) -> Any:
    sent = answer if isinstance(answer, str) else json.dumps(answer)
    response = send(client, user, text, "statements/check", answer=sent, **form)
    assert response.status_code == 200, response.text
    return response.json()


def rows(client: TestClient, user: SignedInUser) -> list[tuple[str, int, str]]:
    items = client.get(f"{API}/transactions", headers=user.headers).json()["items"]
    return [(one["date"], one["amount_minor"], one["name"]) for one in items]


def found(*operations: dict[str, Any], **more: Any) -> dict[str, Any]:
    answer = {"format": "lifebase.statement", "version": 1, "operations": list(operations)}
    return {**answer, **more}


def test_nothing_is_added_before_the_member_decides(
    client: TestClient, user_a: SignedInUser, caplog: pytest.LogCaptureFixture
) -> None:
    text = text_of(SHOP, MISPRINT)
    partly = send(client, user_a, text).json()
    assert (partly["status"], partly["count"], partly["added"]) == ("partly", 1, 0)
    assert (partly["gap_minor"], partly["currency"]) == (390000, "KZT")
    [line] = partly["lines"]
    assert (line["problem"], line["text"][-6:], partly["lines_total"]) == (
        "misprinted",
        "KOFE 3",
        1,
    )
    # Not a trace of it: no transactions, no statement, no section turned on.
    assert rows(client, user_a) == []
    assert client.get(f"{API}/statements", headers=user_a.headers).json()["total"] == 0
    me = client.get("/api/v1/auth/me", headers=user_a.headers).json()
    assert "expenses" not in me["enabled_sections"]

    # The request names what is missing and what was read, but no shops.
    asked = partly["request"]
    assert "3900.00 KZT" in asked and "2026-12-23" in asked
    assert "2026-12-24 -1000.00 KZT" in asked
    assert "SHOP ONE" not in asked and "{{" not in asked and "lifebase.bank" not in asked

    added = send(client, user_a, text, as_is="true").json()
    assert (added["status"], added["added"], added["request"]) == ("added", 1, None)
    assert rows(client, user_a) == [("2026-12-24", -100000, "SHOP ONE")]
    [statement] = client.get(f"{API}/statements", headers=user_a.headers).json()["items"]
    assert (statement["gap_minor"], statement["unread"]) == (390000, 1)
    # The line is on the member's screen and nowhere else.
    assert "KOFE" not in caplog.text


def test_an_assistant_finds_what_is_missing(client: TestClient, user_a: SignedInUser) -> None:
    text = text_of(SHOP, MISPRINT)
    answer = f"Here you are:\n```json\n{json.dumps(found(KOFE))}\n```"
    checked = check(client, user_a, text, answer)
    assert (checked["problem"], checked["whole"], checked["gap_minor"]) == (None, True, 0)
    assert checked["found"] == [
        {"date": "2026-12-23", "amount_minor": -390000, "currency": "KZT", "name": "KOFE 3"}
    ]
    assert (checked["refused"], checked["lines"], checked["found_total"]) == ([], [], 1)
    # A check stores nothing.
    assert rows(client, user_a) == []

    added = send(client, user_a, text, answer=answer).json()
    assert (added["status"], added["added"], added["gap_minor"]) == ("added", 2, 0)
    assert rows(client, user_a) == [
        ("2026-12-24", -100000, "SHOP ONE"),
        ("2026-12-23", -390000, "KOFE 3"),
    ]
    # The bank prints the file again without the mistake: it is the same purchase.
    fixed = text.replace("3,9OO.OO", "3,900.00").replace("KOFE 3", "KOFE 3 ALMATY KZ")
    again = send(client, user_a, fixed).json()
    assert (again["status"], again["added"], again["repeated"]) == ("added", 0, 2)


@pytest.mark.parametrize(
    ("operation", "refused"),
    [
        # Another sum, another day, and a sum of the summary that leads away from the total.
        ({**KOFE, "amount": -3901}, 1),
        ({**KOFE, "date": "2026-12-22"}, 1),
        ({**KOFE, "date": "2026-12-24", "amount": -4900}, 1),
        # It was read already.
        ({"date": "2026-12-24", "amount": -1000, "name": "SHOP ONE"}, 0),
    ],
)
def test_only_what_the_statement_confirms_counts(
    client: TestClient, user_a: SignedInUser, operation: dict[str, Any], refused: int
) -> None:
    text = text_of(SHOP, MISPRINT)
    checked = check(client, user_a, text, found(operation))
    assert (checked["problem"], checked["whole"], checked["found"]) == ("nothing_new", False, [])
    assert (len(checked["refused"]), checked["gap_minor"]) == (refused, 390000)
    # Sent past the check, it still adds nothing.
    sent = send(client, user_a, text, answer=json.dumps(found(operation))).json()
    assert (sent["status"], rows(client, user_a)) == ("partly", [])


def test_a_part_of_what_is_missing(client: TestClient, user_a: SignedInUser) -> None:
    second = f"22.12.2026 -1,2OO.OO \u20b8 KZT {PURCHASE} BAR 5"
    text = text_of(SHOP, MISPRINT, second, total="6,100.00")
    assert send(client, user_a, text).json()["gap_minor"] == 510000
    checked = check(client, user_a, text, found(KOFE))
    assert (checked["problem"], checked["whole"], checked["gap_minor"]) == (None, False, 120000)
    assert [line["problem"] for line in checked["lines"]] == ["misprinted"]
    # Not all of it, but the member can take what there is.
    answer = json.dumps(found(KOFE))
    assert send(client, user_a, text, answer=answer).json()["status"] == "partly"
    added = send(client, user_a, text, answer=answer, as_is="true").json()
    assert (added["added"], added["gap_minor"]) == (2, 120000)


@pytest.mark.parametrize(
    ("answer", "problem"),
    [
        ("I could not open the file.", "no_json"),
        (json.dumps(found(KOFE))[:-20], "cut"),
        ('{"operations": [five]}', "broken"),
        ('{"receipts": []}', "foreign"),
        (json.dumps(found(template={"columns": [], "bank": "X"})), "invalid"),
        (json.dumps(found()), "nothing_new"),
        (json.dumps(found({"date": "soon", "amount": 1}, {"date": "2026-12-23"})), "nothing_new"),
        (json.dumps(found(*[KOFE] * (MAX_FOUND + 1))), "too_many"),
    ],
)
def test_answers_that_do_not_fit(
    client: TestClient, user_a: SignedInUser, answer: str, problem: str
) -> None:
    text = text_of(SHOP, MISPRINT)
    checked = check(client, user_a, text, answer)
    assert (checked["problem"], checked["whole"]) == (problem, False)
    assert bool(checked["mistakes"]) is (problem == "invalid")
    sent = send(client, user_a, text, answer=answer)
    if problem == "nothing_new":
        assert sent.json()["status"] == "partly"
    else:
        assert sent.status_code == 422
    assert rows(client, user_a) == []


def test_a_bank_that_printed_no_total(client: TestClient, user_a: SignedInUser) -> None:
    whole = send(client, user_a, text_of(SHOP, total="")).json()
    assert (whole["status"], whole["gap_minor"]) == ("added", None)
    # A line that could not be read is enough to ask.
    partly = send(client, user_a, text_of(SHOP, MISPRINT, total="")).json()
    assert (partly["status"], partly["gap_minor"], partly["lines_total"]) == ("partly", None, 1)
    checked = check(client, user_a, text_of(SHOP, MISPRINT, total=""), found(KOFE))
    assert (checked["whole"], checked["gap_minor"]) == (True, None)


def test_more_than_the_banks_total(client: TestClient, user_a: SignedInUser) -> None:
    partly = send(client, user_a, text_of(SHOP, total="400.00")).json()
    # An assistant cannot take an operation away, so it is not offered.
    assert (partly["status"], partly["gap_minor"], partly["request"]) == ("partly", -60000, None)


def test_two_cards_are_added_together_or_not_at_all(
    client: TestClient, user_a: SignedInUser
) -> None:
    good = text_of(SHOP, total="1,000.00")
    text = good + "\n" + text_of(SHOP, MISPRINT).replace("1234", "5678")
    partly = send(client, user_a, text).json()
    assert (partly["last_digits"], partly["gap_minor"]) == (["1234", "5678"], 390000)
    assert rows(client, user_a) == []
    added = send(client, user_a, text, answer=json.dumps(found(KOFE))).json()
    assert (added["status"], added["added"]) == ("added", 3)
    assert client.get(f"{API}/statements", headers=user_a.headers).json()["total"] == 2


# ---- A bank of the member's own ----

TEMPLATE: dict[str, Any] = {
    "bank": "Example Bank",
    "columns": [
        {"title": "Date", "holds": "date"},
        {"title": "Amount", "holds": "amount"},
        {"title": "Type", "holds": "operation"},
        {"title": "Details", "holds": "details"},
    ],
    "operations": {"Purchase": "purchase", "Deposit": "incoming"},
    "totals": {"spent": "Total out"},
}
OWN = "\n".join(
    [
        "Example Bank",
        "Total out 1 510,00",
        "Date Amount Type Details",
        "24.12.2026 -1 500,00 Purchase SHOP",
        "23.12.2026 -1O,OO Purchase KIOSK",
    ]
)


def own_bank(client: TestClient, user: SignedInUser, template: dict[str, Any]) -> str:
    added = client.post(f"{API}/banks", json={"template": template}, headers=user.headers)
    assert added.status_code == 201, added.text
    return str(added.json()["id"])


def test_an_own_bank_is_fixed_the_same_way(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    bank = own_bank(client, user_a, TEMPLATE)
    partly = send(client, user_a, OWN, bank=bank).json()
    assert (partly["status"], partly["gap_minor"]) == ("partly", 1000)
    # Its description can be the reason, so the assistant gets it too.
    assert '"Total out"' in partly["request"] and "`date_format`" in partly["request"]
    assert "{{" not in partly["request"]
    answer = found({"date": "2026-12-23", "amount": "-10,00", "name": "KIOSK"})
    checked = check(client, user_a, OWN, answer, bank=bank)
    assert (checked["whole"], len(checked["found"])) == (True, 1)
    assert "Example Bank" in checked["seen"]
    # Somebody else's bank is nobody's.
    for path in ("statements", "statements/check"):
        refused = send(client, user_b, OWN, path, bank=bank, answer=json.dumps(answer))
        assert refused.status_code == 404
    added = send(client, user_a, OWN, bank=bank, answer=json.dumps(answer)).json()
    assert (added["status"], added["added"]) == ("added", 2)


def test_an_answer_corrects_the_template(client: TestClient, user_a: SignedInUser) -> None:
    text = OWN.replace("-1O,OO", "10,00").replace("-1 500,00", "1 500,00")
    # It takes a sum without a minus for money that came, and does not know the bank's word.
    wrong = {**TEMPLATE, "unsigned": "received", "operations": {"Deposit": "incoming"}}
    bank = own_bank(client, user_a, wrong)
    assert send(client, user_a, text, bank=bank).json()["gap_minor"] == 151000
    # Without the words of the total nothing could be checked any more.
    worse = {**TEMPLATE, "totals": {}}
    assert check(client, user_a, text, found(template=worse), bank=bank)["problem"] == "nothing_new"

    better = {**TEMPLATE, "bank": "Another name", "operations": {"Purchase": "purchase"}}
    checked = check(client, user_a, text, found(template=better), bank=bank)
    assert (checked["problem"], checked["whole"], checked["found_total"]) == (None, True, 2)
    # Until the operations are added the old template stays.
    assert send(client, user_a, text, bank=bank).json()["status"] == "partly"
    answer = json.dumps(found(template=better))
    added = send(client, user_a, text, bank=bank, answer=answer).json()
    assert (added["status"], added["added"]) == ("added", 2)
    # From now on it reads such statements by itself, also the words it knew before, under
    # the name the member gave.
    later = text.replace("24.12", "25.12").replace("Purchase SHOP", "Deposit ANNA")
    later = later.replace("Total out 1 510,00", "Total out 10,00")
    assert send(client, user_a, later, bank=bank).json()["status"] == "added"
    names = client.get(f"{API}/banks", headers=user_a.headers).json()["items"]
    assert [one["name"] for one in names] == ["Freedom Bank", "Example Bank"]


@pytest.mark.parametrize("locale", list(Locale))
def test_the_request_speaks_the_members_language(
    client: TestClient, user_a: SignedInUser, locale: Locale
) -> None:
    client.patch("/api/v1/auth/me", json={"locale": locale}, headers=user_a.headers)
    text = text_of(SHOP, MISPRINT, "42.12.2026 -5.00 \u20b8 KZT X")
    asked = send(client, user_a, text).json()["request"]
    example = asked.partition("```json")[2].partition("```")[0]
    [operation] = json.loads(example)["operations"]
    assert operation["operation"] == "purchase"
    is_russian = "\u0432\u044b\u043f\u0438\u0441\u043a" in asked
    assert is_russian is (locale is Locale.RU)
