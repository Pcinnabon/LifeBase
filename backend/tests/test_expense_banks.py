"""Banks a member teaches the section with a template: reading by it, layout by layout, and
the way through the API. The words of the made-up bank are in seed/expenses."""

import json
import re
from collections.abc import Callable
from datetime import date
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import REPO_ROOT
from app.models import Locale
from app.schemas.bank_template import BankColumn, BankTemplate, BankTotals, Holds
from app.services.assistant_requests import filled_text
from app.services.expenses import bank_reader, statements
from app.services.expenses.bank_reader import read_by_template, signed_sum
from app.services.expenses.banks import MAX_BANKS, bank_fields, read_template
from app.services.expenses.statements import (
    LineProblem,
    Operation,
    Page,
    StatementError,
    Word,
    read_pdf,
)
from tests.conftest import SignedInUser

SEED = REPO_ROOT / "seed" / "expenses"
API = "/api/v1/expenses"
PDF = (SEED / "statement-other.pdf").read_bytes()
TEMPLATE = (SEED / "template-other.json").read_text(encoding="utf-8")
EXAMPLE: dict[str, Any] = json.loads((SEED / "statement-other.json").read_text(encoding="utf-8"))


def template(*columns: tuple[str | None, str], **changes: Any) -> BankTemplate:
    return BankTemplate.model_validate(
        {
            "bank": "Example Bank",
            "columns": [{"title": title, "holds": holds} for title, holds in columns],
            "operations": {"Purchase": "purchase", "Deposit": "incoming", "Sent": "transfer"},
            **changes,
        }
    )


SIMPLE = (("Date", "date"), ("Amount", "amount"), ("Type", "operation"), ("Details", "details"))


def read(found: BankTemplate, *pages: Page) -> list[tuple[str, int, str, str]]:
    parsed = read_by_template(found, "own", pages)
    return [
        (row.date.isoformat(), row.amount_minor, row.operation.value, row.details)
        for row in parsed.rows
    ]


def line(top: float, *cells: tuple[float, str]) -> list[Word]:
    """Words of 5 points a letter, 9 points high."""
    return [Word(text, left, top, top + 9, left + 5 * len(text)) for left, text in cells]


# ---- The whole file ----


def test_every_row_of_another_bank() -> None:
    parsed = read_by_template(read_template(TEMPLATE), "own", read_pdf(PDF))
    assert [row.amount_minor for row in parsed.rows] == [row[1] for row in EXAMPLE["rows"]]
    assert [row.date.day for row in parsed.rows] == [
        int(row[0].split()[0]) for row in EXAMPLE["rows"]
    ]
    # Long details stay with their row, also over the end of a page.
    assert [row.details for row in parsed.rows] == [
        row[2].partition(": ")[2] for row in EXAMPLE["rows"]
    ]
    assert {row.operation for row in parsed.rows} == {
        Operation.PURCHASE,
        Operation.REFUND,
        Operation.TRANSFER,
        Operation.INCOMING,
        Operation.CASH,
    }
    assert (parsed.last_digits, parsed.lines, parsed.gap_minor) == ("7788", [], 0)
    assert (parsed.first, parsed.last) == (date(2026, 12, 3), date(2026, 12, 24))


# ---- Layouts ----


def test_plain_text() -> None:
    text = "\n".join(
        [
            "Example Bank",
            "Card *1234",
            "Total out 1 510,00",
            "Date Amount Type Details",
            "24.12.2026 - 1 500,00 \u20b8 Purchase SHOP ONE",
            "second line of it",
            "24.12.2026 10:15 10,00 \u20b8 Purchase KIOSK",
            "24.12.2026 + 7,5 \u20b8 Deposit ANNA P.",
            "24.12.2026 without a sum",
            "Total out 1 510,00",
            "Thank you for being with us",
        ]
    )
    found = template(*SIMPLE, account_after="Card", totals={"spent": "Total out"})
    assert read(found, Page(text, [], [])) == [
        ("2026-12-24", -150000, "purchase", "SHOP ONE second line of it"),
        ("2026-12-24", -1000, "purchase", "KIOSK"),
        ("2026-12-24", 750, "incoming", "ANNA P."),
    ]
    parsed = read_by_template(found, "own", [Page(text, [], [])])
    # The total agrees: a day without a sum is no operation.
    assert (parsed.last_digits, parsed.lines, parsed.gap_minor) == ("1234", [], 0)
    unchecked = found.model_copy(update={"totals": found.totals.model_copy(update={"spent": None})})
    [line] = read_by_template(unchecked, "own", [Page(text, [], [])]).lines
    assert (line.problem, line.text) == (LineProblem.NO_SUM, "24.12.2026 without a sum")


def test_the_head_and_the_foot_of_every_page_are_nobodys_details() -> None:
    def page(number: int) -> Page:
        rows = "24.12.2026 -5,00 Purchase SHOP"
        return Page(f"{rows}\nExample Bank, page {number} of 2", [], [])

    assert (
        read(template(*SIMPLE), page(1), page(2)) == [("2026-12-24", -500, "purchase", "SHOP")] * 2
    )


def test_ruled_table_with_two_sums() -> None:
    columns = (
        ("Date", "date"),
        ("Description", "details"),
        ("Debit", "spent"),
        ("Credit", "received"),
        ("Balance", "other"),
    )
    table: list[list[str | None]] = [
        ["Something", "else"],
        ["Date", "Descrip\ntion", "Debit", "Credit", "Balance"],
        ["24/12/26", "Purchase SHOP", "1,010.50", "", "9"],
        [None, "GOES ON", None, None, None],
        ["23/12/26", "Salary", "0.00", "500.00", "9"],
        ["22/12/26", "Nothing", "0.00", "0.00", "9"],
        ["21/12/26", "No sums", "", "", ""],
        ["21/13/26", "No such day", "1.00", "", ""],
    ]
    found = template(*columns, date_format="DD/MM/YY")
    assert read(found, Page("", [table], [])) == [
        ("2026-12-24", -101050, "purchase", "SHOP GOES ON"),
        # Without a word the section knows, the side of the money tells.
        ("2026-12-23", 50000, "incoming", "Salary"),
    ]
    lines = read_by_template(found, "own", [Page("", [table], [])]).lines
    assert [line.problem for line in lines] == [LineProblem.NO_SUM, LineProblem.NO_DATE]


def test_ruled_table_without_titles() -> None:
    columns = ((None, "date"), (None, "details"), (None, "amount"))
    table: list[list[str | None]] = [["24 dec. 2026", "SHOP", "-5"], ["a", "b"]]
    found = template(*columns, date_format="DD MMM YYYY")
    assert read(found, Page("", [table], [])) == [("2026-12-24", -500, "purchase", "SHOP")]


@pytest.mark.parametrize("above", [0, 7])
def test_columns_without_lines(above: int) -> None:
    """A date in two lines, sums at the right edge, cells centred in height or not."""
    columns = (
        ("Date of it", "date"),
        ("Details", "details"),
        ("Spent", "spent"),
        ("Came", "received"),
    )
    head = [
        *line(60, (40, "Example")),
        *line(100, (40, "Date"), (62, "of"), (110, "Details"), (300, "Spent"), (380, "Came")),
        *line(110, (40, "it")),
    ]
    body = [
        *line(140 - above, (110, "Purchase"), (152, "LONG")),
        *line(140, (40, "24"), (52, "dec"), (300 - 15, "1"), (292, "000,50")),
        *line(151, (40, "2026")),
        *line(151 - above, (110, "SHOP")),
        *line(190, (40, "23"), (52, "dec"), (110, "Deposit"), (380 - 10, "700,00")),
        *line(201, (40, "2026")),
        *line(300, (40, "Example"), (110, "foot")),
    ]
    found = template(*columns, date_format="D MMM YYYY")
    pages = [Page("", [], line(20, (40, "cover"))), Page("", [], [*head, *body])]
    assert read(found, *pages) == [
        ("2026-12-24", -100050, "purchase", "LONG SHOP"),
        # Nothing but the bank's word.
        ("2026-12-23", 70000, "incoming", ""),
    ]


def test_a_row_goes_on_over_the_page() -> None:
    first = [
        *line(100, (40, "Date"), (110, "Amount"), (200, "Type"), (300, "Details")),
        *line(120, (40, "24.12.2026"), (110, "-5,00"), (200, "Purchase"), (300, "LONG")),
    ]
    second = [
        *line(20, (300, "NAME")),
        *line(50, (40, "23.12.2026"), (110, "-6,00"), (200, "Other"), (300, "KIOSK")),
    ]
    third = line(20, (40, "nothing"))
    found = template(*SIMPLE)
    assert read(found, *(Page("", [], words) for words in (first, second, third))) == [
        ("2026-12-24", -500, "purchase", "LONG NAME"),
        # A word of the bank's own column that the template does not know: a question.
        ("2026-12-23", -600, "unknown", "KIOSK"),
    ]


# ---- Values ----


@pytest.mark.parametrize(
    ("text", "found"),
    [
        ("- 1 234 567,89 \u20b8", (123456789, -1)),
        ("\u22121,234.5", (123450, -1)),
        ("+7", (700, 1)),
        ("1.010", (101000, 0)),
        ("(15.00)", (1500, -1)),
        ("15.00-", (1500, -1)),
        ("1'000.00", (100000, 0)),
        ("KZT", None),
        ("123456789012", None),
    ],
)
def test_sums(text: str, found: tuple[int, int] | None) -> None:
    assert signed_sum(text) == found


@pytest.mark.parametrize(
    ("unsigned", "word", "minor"),
    [
        ("spent", "Sent", -500),
        ("received", "Sent", 500),
        # The word knows better than the rule for all.
        ("received", "Purchase", -500),
        ("spent", "Deposit", 500),
    ],
)
def test_a_sum_without_a_sign(unsigned: str, word: str, minor: int) -> None:
    page = Page(f"24.12.2026 5,00 {word} X", [], [])
    [row] = read(template(*SIMPLE, unsigned=unsigned), page)
    assert row[1] == minor


@pytest.mark.parametrize(
    ("after", "digits"),
    [
        ("Card number: KZ00 000A 0000 7788 currency KZT", "7788"),
        ("card  number **** 4321", "4321"),
        ("Card number \u20224321, valid", ""),
        ("Card number is hidden", ""),
        ("Something else 1234", ""),
    ],
)
def test_the_last_digits(after: str, digits: str) -> None:
    parsed = read_by_template(
        template(*SIMPLE, account_after="Card number"), "own", [Page(after, [], [])]
    )
    assert parsed.last_digits == digits
    assert (parsed.rows, parsed.gap_minor) == ([], None)


@pytest.mark.parametrize(
    ("totals", "printed", "gap"),
    [
        ({"spent": "Out", "received": "In"}, "Out: 5,00 In: 7,00", 0),
        ({"spent": "Out"}, "out \u2212 5,00 \u20b8", 0),
        ({"spent": "Out"}, "Out: 6,00", 100),
        ({"spent": "Out"}, "Out: 4,00", -100),
        ({"spent": "Out", "received": "In"}, "Out: 6,00 In: 5,00", 100),
        ({"opening": "Start", "closing": "End"}, "Start 10,00 End 12,00", 0),
        ({"opening": "Start", "closing": "End"}, "Start -1,00 End 12,00", 1100),
        ({"opening": "Start"}, "Start 10,00", None),
        ({"spent": "Never printed"}, "", None),
    ],
)
def test_totals(totals: dict[str, str], printed: str, gap: int | None) -> None:
    rows = "24.12.2026 -5,00 Purchase X\n24.12.2026 +7,00 Deposit Y"
    parsed = read_by_template(
        template(*SIMPLE, totals=totals), "own", [Page(f"{printed}\n{rows}", [], [])]
    )
    assert parsed.gap_minor == gap


@pytest.mark.parametrize("printed", ["-1O,OO", "-3 9OO,OO", "- 1O.O0"])
def test_a_misprinted_sum_is_not_guessed(printed: str) -> None:
    text = f"24.12.2026 -5,00 Purchase SHOP\n23.12.2026 {printed} Purchase KIOSK\nand its street"
    parsed = read_by_template(template(*SIMPLE), "own", [Page(text, [], [])])
    assert [(row.amount_minor, row.details) for row in parsed.rows] == [(-500, "SHOP")]
    [line] = parsed.lines
    assert (line.problem, line.text) == (
        LineProblem.MISPRINTED,
        f"23.12.2026 {printed} Purchase KIOSK",
    )
    table: list[list[str | None]] = [
        ["Date", "Amount", "Type", "Details"],
        ["24.12.2026", "-5,00", "Purchase", "SHOP"],
        ["23.12.2026", printed, "Purchase", "KIOSK"],
    ]
    parsed = read_by_template(template(*SIMPLE), "own", [Page("", [table], [])])
    assert [row.amount_minor for row in parsed.rows] == [-500]
    assert [one.problem for one in parsed.lines] == [LineProblem.MISPRINTED]


def test_text_that_takes_too_long(monkeypatch: pytest.MonkeyPatch) -> None:
    page = Page("24.12.2026 -5,00 Purchase X", [], [])
    monkeypatch.setattr(bank_reader, "_TEXT_SECONDS", -1)
    assert read(template(*SIMPLE), page) == []
    monkeypatch.setattr(statements, "MAX_SECONDS", -1)
    with pytest.raises(StatementError):
        read_pdf(PDF)


def test_text_is_not_searched_where_it_cannot_tell() -> None:
    texts = (("D", "date"), ("a", "other"), ("b", "details"), ("c", "other"), ("S", "amount"))
    two = (("D", "date"), ("b", "details"), ("S", "spent"), ("R", "received"))
    late = (("b", "details"), ("D", "date"), ("S", "amount"))
    for columns in (texts, two, late):
        assert read(template(*columns), Page("24.12.2026 a -5,00", [], [])) == []
    currency = (("D", "date"), ("b", "details"), ("S", "amount"), ("C", "currency"))
    page = Page("24.12.2026 SHOP -5,00 USD", [], [])
    [row] = read_by_template(template(*currency), "own", [page]).rows
    assert (row.currency, row.details) == ("USD", "SHOP")


# ---- The template ----


@pytest.mark.parametrize(
    "changes",
    [
        {"columns": []},
        {"columns": [{"title": "a", "holds": "date"}] * 2},
        {"columns": [{"title": "a", "holds": "date"}, {"title": "b", "holds": "details"}]},
        {"columns": [{"title": "a", "holds": "date"}, {"title": "b", "holds": "amount"}]},
        {"columns": [{"title": "a", "holds": "date"}] * 13},
        {"columns": [{"title": "a", "holds": "date"}, {"title": "b", "holds": "code"}]},
        {"date_format": r"(\d+)+$"},
        {"date_format": "DD.DD.YYYY"},
        {"date_format": "DD.MM"},
        {"operations": {"Purchase": "run"}},
        {"operations": {f"word {number}": "purchase" for number in range(61)}},
        {"totals": {"spent": "x" * 81}},
        {"currency": "tenge"},
        {"bank": " "},
        {"format": "lifebase.program"},
    ],
)
def test_what_a_template_cannot_be(changes: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        BankTemplate.model_validate({**json.loads(TEMPLATE), **changes})


def test_words_of_a_template_are_not_expressions() -> None:
    found = template(*SIMPLE, operations={".*": "purchase"}, totals={"spent": "(a+)+$"})
    page = Page("24.12.2026 -5,00 Something X", [], [])
    [row] = read_by_template(found, "own", [page]).rows
    assert row.operation is not Operation.PURCHASE or row.word != ".*"


@pytest.mark.parametrize("locale", list(Locale))
def test_the_example_of_the_request_is_a_template(locale: Locale) -> None:
    text = filled_text("bank.{locale}.md", locale, bank_fields=bank_fields(locale))
    found = read_template(text)
    assert len(found.columns) == 5
    # Every value the section takes is explained.
    for holds in Holds:
        assert f"`{holds.value}`" in text


def _takes_null(changes: dict[str, Any]) -> bool:
    try:
        BankTemplate.model_validate({**json.loads(TEMPLATE), **changes})
    except ValidationError:
        return False
    return True


@pytest.mark.parametrize("locale", list(Locale))
def test_the_request_says_where_null_is_allowed(locale: Locale) -> None:
    """An assistant put null into `unsigned`, and the whole template was refused."""
    columns = json.loads(TEMPLATE)["columns"]
    fields = {name: _takes_null({name: None}) for name in BankTemplate.model_fields}
    fields |= {
        name: _takes_null({"columns": [{**column, name: None} for column in columns]})
        for name in BankColumn.model_fields
    }
    inside = {name: _takes_null({"totals": {name: None}}) for name in BankTotals.model_fields}
    refused = {"format", "version", "bank", "columns", "holds", "date_format", "unsigned"}
    refused |= {"currency", "operations", "totals"}
    assert {name for name, takes in fields.items() if not takes} == refused
    assert all(inside.values())

    lines = bank_fields(locale).splitlines()
    [unsigned] = [line for line in lines if line.startswith("- `unsigned`")]
    assert "`null`" in unsigned
    # The last line names every field that takes null, then the one that only seems to.
    allowed = {name for name, takes in (fields | inside).items() if takes}
    assert "`null`" in lines[-1]
    assert set(re.findall(r"`(\w+)`", lines[-1])) - {"null", "totals"} == allowed


# ---- The API ----


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def files(data: bytes = PDF) -> dict[str, Any]:
    return {"file": ("statement.pdf", data, "application/pdf")}


def try_it(client: TestClient, user: SignedInUser, text: str, data: bytes = PDF) -> Any:
    return client.post(
        f"{API}/banks/check", files=files(data), data={"template": text}, headers=user.headers
    )


def names(client: TestClient, user: SignedInUser) -> list[tuple[str, bool]]:
    items = client.get(f"{API}/banks", headers=user.headers).json()["items"]
    return [(one["name"], one["own"]) for one in items]


def test_a_bank_from_the_request_to_the_next_statement(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    text = client.get(f"{API}/banks/assistant-request", headers=user_a.headers).json()["text"]
    assert "lifebase.bank" in text and "{{" not in text

    tried = try_it(client, user_a, f"Here it is:\n```json\n{TEMPLATE}\n```").json()
    assert (tried["problem"], tried["count"], tried["whole"]) == (None, 44, True)
    assert tried["spent_minor"] == -sum(row[1] for row in EXAMPLE["rows"] if row[1] < 0)
    assert (tried["first"], tried["last"]) == ("2026-12-03", "2026-12-24")
    # The start of the file, for the assistant: the number of the account is hidden.
    assert EXAMPLE["header"][1] in tried["seen"]
    assert "7788" not in tried["seen"]
    # Nothing is stored by a try.
    assert client.get(f"{API}/transactions", headers=user_a.headers).json()["total"] == 0
    assert names(client, user_a) == [("Freedom", False)]

    added = client.post(
        f"{API}/banks", json={"template": tried["template"]}, headers=user_a.headers
    )
    assert added.status_code == 201, added.text
    bank = added.json()["id"]
    name = json.loads(TEMPLATE)["bank"]
    assert names(client, user_a) == [("Freedom", False), (name, True)]
    assert names(client, user_b) == [("Freedom", False)]

    def upload(user: SignedInUser, chosen: str, data: bytes = PDF) -> Any:
        return client.post(
            f"{API}/statements", files=files(data), data={"bank": chosen}, headers=user.headers
        )

    statement = upload(user_a, bank).json()
    assert (statement["status"], statement["added"], statement["gap_minor"]) == ("added", 44, 0)
    assert (statement["account_name"], statement["last_digits"]) == (name, ["7788"])
    # The same file again adds nothing.
    again = upload(user_a, bank).json()
    assert (again["added"], again["repeated"]) == (0, 44)
    # A shop is a question like in any statement, cash is not spending.
    kinds = {
        row["kind"]
        for row in client.get(f"{API}/transactions?limit=100", headers=user_a.headers).json()[
            "items"
        ]
    }
    assert kinds == {"expense", "refund", "transfer"}

    # The bank chosen in the list is the only one the file is read as.
    assert upload(user_a, "freedom").status_code == 400
    freedom = (SEED / "statement-freedom.pdf").read_bytes()
    assert upload(user_a, bank, freedom).status_code == 400
    # A template is its member's own.
    assert upload(user_b, bank).status_code == 404
    assert upload(user_a, "another").status_code == 404
    assert client.delete(f"{API}/banks/{bank}", headers=user_b.headers).status_code == 404

    assert client.delete(f"{API}/banks/{bank}", headers=user_a.headers).status_code == 204
    assert names(client, user_a) == [("Freedom", False)]
    assert client.get(f"{API}/transactions", headers=user_a.headers).json()["total"] == 44
    # Another member teaches the same bank and has the same card: neither takes the other's.
    theirs = client.post(
        f"{API}/banks", json={"template": tried["template"]}, headers=user_b.headers
    ).json()["id"]
    assert upload(user_b, theirs).json()["added"] == 44
    # Taught again under the same name, it knows its card and adds nothing twice.
    back = client.post(f"{API}/banks", json={"template": tried["template"]}, headers=user_a.headers)
    known = upload(user_a, back.json()["id"]).json()
    assert (known["added"], known["repeated"]) == (0, 44)
    assert upload(user_b, theirs).json()["repeated"] == 44
    for user in (user_a, user_b):
        assert client.get(f"{API}/transactions", headers=user.headers).json()["total"] == 44


@pytest.mark.parametrize(
    ("text", "problem"),
    [
        ("no", "no_json"),
        (TEMPLATE[:-20], "cut"),
        ('{"columns": five}', "broken"),
        ('{"receipts": []}', "foreign"),
        (TEMPLATE.replace('"date"', '"day"'), "invalid"),
        (TEMPLATE.replace('"title": "', '"title": "x'), "nothing_read"),
    ],
)
def test_templates_that_do_not_fit(
    client: TestClient, user_a: SignedInUser, text: str, problem: str
) -> None:
    tried = try_it(client, user_a, text).json()
    assert tried["problem"] == problem
    if problem == "invalid":
        assert tried["mistakes"][0].startswith("columns.0.holds: ")
    if problem == "nothing_read":
        assert EXAMPLE["header"][1] in tried["seen"]


def test_files_that_cannot_be_tried(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert try_it(client, user_a, TEMPLATE, b"text").json()["error"]["code"] == "statement_unknown"
    assert try_it(client, user_a, "x" * 50_001).status_code == 422
    large = b"%PDF" + b"0" * statements.MAX_STATEMENT_BYTES
    assert try_it(client, user_a, TEMPLATE, large).status_code == 413

    def locked(data: bytes) -> list[Page]:
        raise statements.StatementLockedError

    monkeypatch.setattr("app.services.expenses.banks.read_pdf", locked)
    assert try_it(client, user_a, TEMPLATE).json()["error"]["code"] == "statement_locked"


def test_a_limit_of_banks(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    body = {"template": json.loads(TEMPLATE)}
    codes = [
        client.post(f"{API}/banks", json=body, headers=user_a.headers).status_code
        for _ in range(MAX_BANKS + 1)
    ]
    assert codes == [201] * MAX_BANKS + [409]
    # The banks of A do not count for B.
    assert client.post(f"{API}/banks", json=body, headers=user_b.headers).status_code == 201
