"""Reading statements and receipts of the section Expenses, layout by layout. The words of
the bank come from seed/expenses and app/money_formats: the tests hold none."""

import json
from datetime import date
from typing import Any

import pytest

from app.core.config import REPO_ROOT
from app.models import ExpenseKind, ExpenseReview
from app.services.expenses import statements
from app.services.expenses.formats import cut, hint_category, hint_product, load_format
from app.services.expenses.learning import meaning_of
from app.services.expenses.ofd import ReceiptUnavailableError, parse_wofd
from app.services.expenses.statements import (
    Operation,
    Page,
    StatementError,
    StatementLockedError,
    StatementRow,
    Word,
    parse_statements,
    parse_text,
    to_minor,
)

SEED = REPO_ROOT / "seed" / "expenses"
WORDS = load_format("freedom")
EXAMPLE: dict[str, Any] = json.loads((SEED / "statement-freedom.json").read_text(encoding="utf-8"))
TAPE = json.loads((SEED / "receipt-wofd.json").read_text(encoding="utf-8"))
LINES = [row["text"] for row in TAPE["ticket"]]


def word_for(operation: Operation) -> str:
    words: dict[str, str] = WORDS["operations"]
    return next(word for word, code in words.items() if code == operation.value)


def text_of(rows: list[str], summary: str = "") -> str:
    return "\n".join(
        [EXAMPLE["title"], *EXAMPLE["header"], summary, " ".join(WORDS["columns"]), *rows]
    )


def test_every_row_of_the_example() -> None:
    [card] = parse_statements((SEED / "statement-freedom.pdf").read_bytes())
    assert [(f"{row.date:%d.%m.%Y}", row.amount_minor) for row in card.rows] == [
        (day, amount) for day, amount, _, _ in EXAMPLE["rows"]
    ]
    assert card.totals_match is True


@pytest.mark.parametrize(
    ("text", "minor"),
    [("-7,560.00", -756000), ("+ 1,300,000.5", 130000050), ("\u221212", -1200), ("7.00", None)],
)
def test_amounts(text: str, minor: int | None) -> None:
    assert to_minor(text) == minor


def test_plain_text_and_totals() -> None:
    purchase = word_for(Operation.PURCHASE)
    summary = f"{WORDS['summary']}: {purchase} -30.00\u20b8"
    rows = [
        f"24.12.2026 -10.00 \u20b8 KZT {purchase} SHOP ONE\nALMATY KZ",
        f"23.12.2026 -20.00 \u20b8 KZT {purchase} SHOP TWO KZ",
    ]
    [card] = parse_text(WORDS, text_of(rows, summary))
    assert [row.details for row in card.rows] == ["SHOP ONE ALMATY KZ", "SHOP TWO KZ"]
    assert card.totals_match is True

    [short] = parse_text(WORDS, text_of(rows[:1], summary))
    assert short.totals_match is False
    [none] = parse_text(WORDS, text_of(rows))
    assert none.totals_match is None
    # A day that does not exist is counted, not dropped in silence.
    [odd] = parse_text(WORDS, text_of([rows[0].replace("24.12", "42.12")]))
    assert (odd.rows, odd.unread) == ([], 1)


def test_several_cards_of_one_file() -> None:
    purchase = word_for(Operation.PURCHASE)
    row = f"24.12.2026 -10.00 \u20b8 KZT {purchase} SHOP KZ"
    cards = parse_text(WORDS, text_of([row]) + "\n" + text_of([row]).replace("1234", "5678"))
    assert [(card.last_digits, len(card.rows)) for card in cards] == [("1234", 1), ("5678", 1)]
    # A title without a card number is not a statement of a card.
    assert parse_text(WORDS, WORDS["statement"]) == []


def line(top: float, *cells: tuple[float, str]) -> list[Word]:
    return [Word(text, left, top, top + 9) for left, text in cells]


@pytest.mark.parametrize("above", [0, 6])
def test_columns_without_lines(above: int) -> None:
    """Long details stand beside their row, or around it when cells are centred."""
    purchase = word_for(Operation.PURCHASE)
    titles = line(100, *zip((40, 100, 180, 230, 320), WORDS["columns"], strict=True))
    first, second = 130, 170
    words = [
        *line(first - above, (320, "LONG"), (350, "NAME")),
        *line(first, (40, "24.12.2026"), (100, "-10.00"), (180, "KZT"), (230, purchase)),
        *line(first + 12 - above, (320, "SHOP")),
        *line(second, (40, "23.12.2026"), (100, "-20.00"), (180, "KZT"), (230, purchase)),
        *line(second, (320, "KIOSK")),
    ]
    pages = [
        Page("", [], line(10, (40, "before"))),
        Page("", [], [*titles, *words]),
        # The next page has no titles; one more has no rows.
        Page(
            "",
            [],
            line(
                20,
                *(
                    (left, one.text)
                    for left, one in zip(
                        (40, 100, 180, 230, 320),
                        line(
                            0,
                            (0, "22.12.2026"),
                            (0, "-30.00"),
                            (0, "KZT"),
                            (0, purchase),
                            (0, "BAR"),
                        ),
                        strict=True,
                    )
                ),
            ),
        ),  # noqa: E501
        Page("", [], line(20, (40, "footer"))),
    ]
    [card] = parse_text(WORDS, text_of([]), pages)
    assert [(row.amount_minor, row.details) for row in card.rows] == [
        (-1000, "LONG NAME SHOP"),
        (-2000, "KIOSK"),
        (-3000, "BAR"),
    ]


def test_ruled_rows_go_on_over_a_page() -> None:
    purchase = word_for(Operation.PURCHASE)
    first: list[list[str | None]] = [
        list(WORDS["columns"]),
        ["24.12.202\n6", "-10.00 \u20b8", "KZT", purchase, "LONG"],
    ]
    second: list[list[str | None]] = [
        [None, "", None, "", "NAME"],
        ["23.12.2026", "no sum", "KZT", purchase, "X"],
        ["22.12.2026", "-1.00", "KZT", purchase, "Y"],
        ["a", "table", "of", "something"],
    ]
    pages = [Page("", [first], []), Page("", [second], [])]
    [card] = parse_text(WORDS, text_of([]), pages)
    assert [row.details for row in card.rows] == ["LONG NAME", "Y"]


def test_files_that_are_not_statements(monkeypatch: pytest.MonkeyPatch) -> None:
    from pdfminer.pdfdocument import PDFPasswordIncorrect
    from pdfplumber.utils.exceptions import PdfminerException

    data = (SEED / "statement-freedom.pdf").read_bytes()
    with monkeypatch.context() as patch:
        patch.setattr(statements, "MAX_PAGES", 1)
        with pytest.raises(StatementError):
            parse_statements(data)
    # A statement of another bank.
    with pytest.raises(StatementError):
        parse_statements((SEED / "statement-other.pdf").read_bytes())

    def locked(*args: Any) -> None:
        raise PdfminerException(PDFPasswordIncorrect())

    monkeypatch.setattr("app.services.expenses.statements.pdfplumber.open", locked)
    with pytest.raises(StatementLockedError):
        parse_statements(data)


def row(operation: Operation, amount: int, details: str) -> StatementRow:
    return StatementRow(date(2026, 12, 1), amount, "KZT", "word", operation, details)


def test_what_the_words_of_the_bank_mean() -> None:
    by_word = {
        (operation, details): meaning_of(
            "freedom",
            StatementRow(
                date(2026, 12, 1),
                amount,
                "KZT",
                operation,
                Operation(WORDS["operations"].get(operation, "unknown")),
                details,
            ),
        )
        for _, amount, operation, details in EXAMPLE["rows"]
    }
    reviews = [meaning.review for meaning in by_word.values()]
    assert reviews.count(ExpenseReview.PERSON) == 2
    assert reviews.count(ExpenseReview.SENDER) == 2
    assert reviews.count(ExpenseReview.OPERATION) == 1
    # A deposit paid out, money between own accounts and cash are not income or spending.
    assert (
        sum(one.kind is ExpenseKind.TRANSFER and one.review is None for one in by_word.values())
        == 3
    )  # noqa: E501


def test_money_to_oneself_is_a_transfer() -> None:
    payer = WORDS["payer"].split(":")[0]
    payee = WORDS["payee"].split(":")[0]
    own = meaning_of("freedom", row(Operation.TRANSFER, -100, f"{payer}: Ivan I. {payee}: IVAN I"))
    assert (own.kind, own.review) == (ExpenseKind.TRANSFER, None)
    other = meaning_of("freedom", row(Operation.OTHER, -100, "** 12345678"))
    assert (other.name, other.review) == ("word", ExpenseReview.PERSON)


def test_a_shop_is_its_name_without_the_place() -> None:
    names = {
        "SHOP 12 ALMATY KZ": ("SHOP 12", "shop:shop"),
        "IP IVANOV, Astana": ("IVANOV", "shop:ivanov"),
        "ALMATY KZ": ("ALMATY", "shop:almaty"),
        "": ("word", "shop:word"),
    }
    for details, expected in names.items():
        meaning = meaning_of("freedom", row(Operation.PURCHASE, -100, details))
        assert (meaning.name, meaning.key) == expected


def test_hints_only_offer() -> None:
    assert hint_category("EXAMPLE COFFEE") == "cafes"
    assert hint_category("SCOFFEES") is None
    # A product is only moved by a whole word: wine, not what begins like it.
    word = load_format("hints")["products"]["alcohol"][0]
    assert hint_product(f"{word} 0,75") == "alcohol"
    assert hint_product(f"{word}abc") is None
    assert cut("long name", 5) == "long\u2026"


def test_the_tape_of_a_receipt() -> None:
    receipt = parse_wofd(LINES)
    assert sum(item.total_minor for item in receipt.items) == receipt.total_minor == 396400
    assert (receipt.refund, receipt.cash, receipt.seller_bin) == (False, False, "000140000001")
    assert receipt.address is not None
    assert [item.quantity for item in receipt.items] == [2, 1.48, 1, 1]
    assert (receipt.items[2].gtin, receipt.items[2].ntin) == ("00000040000007", "0040000000017")


def test_variants_of_the_tape() -> None:
    words = load_format("wofd")
    stars = next(index for index, text in enumerate(LINES) if text.startswith("***"))
    price = LINES[stars + 2]
    # Two names of one good, a code before a name, a surcharge, no address, no tax number.
    lines = [text for text in LINES if not text.startswith("\u0411\u0421\u041d")]
    lines = [text for text in lines if "\u0433." not in text]
    at = next(index for index, text in enumerate(lines) if text.startswith("***")) + 1
    lines[at:at] = [
        "1. 4870000000000: GOOD",
        price,
        words["surcharge"],
        "\u041d\u0430\u0446\u0435\u043d\u043a\u0430 10,00\u20b8",
        "01048700000000002112345",
        "",
    ]
    receipt = parse_wofd(lines)
    assert receipt.items[0].name == "GOOD"
    assert receipt.items[0].total_minor == 52000
    assert (receipt.address, receipt.seller_bin) == (None, None)

    refund = [text.replace(words["sale"], words["refund"]) for text in LINES]
    assert parse_wofd(refund).refund is True


@pytest.mark.parametrize(
    ("old", "new"),
    [("24.12.2026", "42.12.2026"), ("24.12.2026", "today"), ("3 964,00\u20b8", "?"), ("---", "")],
)
def test_a_changed_tape_is_refused(old: str, new: str) -> None:
    with pytest.raises(ReceiptUnavailableError):
        parse_wofd([text.replace(old, new) for text in LINES])
