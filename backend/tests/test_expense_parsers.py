"""Reading statements and receipts of the section Expenses, layout by layout. The words of
the bank come from seed/expenses and app/money_formats: the tests hold none."""

import json
import re
from datetime import date
from typing import Any

import pytest

from app.core.config import REPO_ROOT
from app.models import ExpenseKind, ExpenseReview
from app.services.expenses import statements
from app.services.expenses.formats import cut, hint_category, hint_product, key_of, load_format
from app.services.expenses.learning import Meaning, meaning_of
from app.services.expenses.ofd import ReceiptUnavailableError, parse_wofd
from app.services.expenses.statements import (
    LineProblem,
    Operation,
    Page,
    StatementEmptyError,
    StatementError,
    StatementLockedError,
    StatementNoTextError,
    StatementRow,
    Word,
    parse_statements,
    parse_text,
    to_minor,
)
from app.services.expenses.sums import sums_in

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
    assert (card.gap_minor, card.lines, card.is_whole) == (0, [], True)


@pytest.mark.parametrize(
    ("text", "minor"),
    [
        ("-7,560.00", -756000),
        ("+ 1,300,000.5", 130000050),
        ("\u221212", -1200),
        ("7.00", None),
        # Letters in place of zeros: a wrong sum is worse than none.
        ("-3,9OO.00", None),
        ("-39OO,OO", None),
    ],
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
    assert (card.gap_minor, card.is_whole) == (0, True)

    [short] = parse_text(WORDS, text_of(rows[:1], summary))
    assert (short.gap_minor, short.is_whole) == (2000, False)
    [extra] = parse_text(WORDS, text_of([*rows, rows[0].replace("24.", "22.")], summary))
    assert extra.gap_minor == -1000
    # Far less than was read is too much, not nothing at all.
    [less] = parse_text(WORDS, text_of(rows, summary.replace("30", "4")))
    assert less.gap_minor == -2600
    [none] = parse_text(WORDS, text_of(rows))
    assert (none.gap_minor, none.is_whole) == (None, True)
    # A day that does not exist is named, not dropped in silence.
    [odd] = parse_text(WORDS, text_of([rows[0].replace("24.12", "42.12")]))
    assert odd.rows == []
    [line] = odd.lines
    assert (line.problem, line.day, line.text[:10]) == (LineProblem.NO_DATE, None, "42.12.2026")


def test_totals_of_a_card_with_two_currencies() -> None:
    """The bank adds dollars to its totals by a rate it does not print: 500 here."""
    purchase, transfer = word_for(Operation.PURCHASE), word_for(Operation.TRANSFER)
    summary = f"{WORDS['summary']}: {purchase} -7,010.00\u20b8 {transfer} -1,020.00\u20b8"
    rows = [
        f"24.12.2026 -10.00 $ USD {purchase} SHOP ONE",
        f"23.12.2026 -2,000.00 \u20b8 KZT {purchase} SHOP TWO",
        f"22.12.2026 -10.00 \u20b8 KZT {purchase} SHOP THREE",
        f"21.12.2026 -2.00 $ USD {transfer} SOMEONE",
        f"20.12.2026 -20.00 \u20b8 KZT {transfer} SOMEONE",
    ]
    [card] = parse_text(WORDS, text_of(rows, summary))
    # The first operation is in dollars, the gap is in the currency of the totals.
    assert (card.gap_minor, card.is_whole, card.currency) == (0, True, "KZT")
    assert card.gap_of([row for row in card.rows if row.amount_minor != -200000]) == 200000
    # One total with dollars proves nothing: any rate would explain it.
    [one] = parse_text(WORDS, text_of(rows[:3], summary.partition(f" {transfer}")[0]))
    assert (one.gap_minor, one.is_whole) == (None, True)
    # The totals without dollars are compared as always.
    [lacking] = parse_text(WORDS, text_of(rows[:3], summary))
    assert lacking.gap_minor == 102000
    # Two rates cannot be told apart.
    euro = rows[3].replace("$ USD", "\u20ac EUR")
    [three] = parse_text(WORDS, text_of([*rows[:3], euro, rows[4]], summary))
    assert three.gap_minor is None


def test_lines_that_are_not_operations() -> None:
    purchase = word_for(Operation.PURCHASE)
    summary = f"{WORDS['summary']}: {purchase} -3,910.00\u20b8"
    good = f"24.12.2026 -10.00 \u20b8 KZT {purchase} SHOP ONE"
    wrong = f"23.12.2026 -3,9OO.OO \u20b8 KZT {purchase} KOFE 3 0000111122223333"
    [card] = parse_text(WORDS, text_of([good, wrong], summary))
    assert [row.amount_minor for row in card.rows] == [-1000]
    assert card.gap_minor == 390000
    [line] = card.lines
    assert (line.problem, line.day) == (LineProblem.MISPRINTED, date(2026, 12, 23))
    # A long number is nobody's business, not even on the member's own screen.
    assert line.text.endswith("KOFE 3 ***")

    # The bank's total lacks a sum, and one line has just this sum.
    lost = "Something of the bank's: 3,900.00 without a day"
    [card] = parse_text(WORDS, text_of([lost, good], summary))
    assert [line.problem for line in card.lines] == [LineProblem.LACKING]
    [card] = parse_text(WORDS, text_of([lost, lost, lost, lost, good], summary))
    assert (card.lines, card.gap_minor) == ([], 390000)

    # Everything adds up: a day without a sum is the end of long details.
    whole = summary.replace("3,910", "10")
    [card] = parse_text(WORDS, text_of([good, "24.12.2026 KZT a note"], whole))
    assert card.is_whole
    # Nothing to compare with: such a row is named.
    [card] = parse_text(WORDS, text_of([good, "24.12.2026 KZT a note"]))
    assert [line.problem for line in card.lines] == [LineProblem.NO_SUM]


@pytest.mark.parametrize(
    ("line", "sums"),
    [
        ("24.05.2027 OPLATA KOFE 3 3 9OO,OO KZT", {300, 390000, 90000}),
        ("-1,250,000.00KZT", {125000000}),
        ("KZ000000000000000001 7", {700}),
        ("no sums 0,00", set()),
        ("1.2.3", set()),
    ],
)
def test_sums_of_a_line(line: str, sums: set[int]) -> None:
    assert sums_in(line) == sums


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


def test_a_line_broken_by_its_cells_was_read() -> None:
    """The sum of a narrow cell takes two lines, so the text has the rest without it."""
    purchase = word_for(Operation.PURCHASE)
    table: list[list[str | None]] = [
        list(WORDS["columns"]),
        ["24.12.2026", "-21,560.00\n\u20b8", "KZT", purchase, "SHOES KZ"],
        ["24.12.2026", "-3,9OO.OO \u20b8", "KZT", purchase, "KIOSK KZ"],
        ["23.12.2026", "-10.00 \u20b8", "KZT", purchase, "BAR KZ"],
    ]
    rows = [
        f"-21,560.00\n24.12.2026 KZT {purchase} SHOES KZ\n\u20b8",
        f"24.12.2026 -3,9OO.OO \u20b8 KZT {purchase} KIOSK KZ",
        f"23.12.2026 -10.00 \u20b8 KZT {purchase} BAR KZ",
        # Not in the table: nothing says it was read.
        f"24.12.2026 KZT {purchase} SHOES KZ",
    ]
    summary = f"{WORDS['summary']}: {purchase} -25,470.00\u20b8"
    [card] = parse_text(WORDS, text_of(rows, summary), [Page("", [table], [])])
    assert ([row.amount_minor for row in card.rows], card.gap_minor) == ([-2156000, -1000], 390000)
    assert [(one.problem, one.text[-8:]) for one in card.lines] == [
        (LineProblem.MISPRINTED, "KIOSK KZ"),
        (LineProblem.NO_SUM, "SHOES KZ"),
    ]


def test_files_that_are_not_statements(monkeypatch: pytest.MonkeyPatch) -> None:
    from pdfminer.pdfdocument import PDFPasswordIncorrect
    from pdfplumber.utils.exceptions import PdfminerException

    data = (SEED / "statement-freedom.pdf").read_bytes()
    # Pictures of pages without a word, and a card that was not used.
    with monkeypatch.context() as patch:
        patch.setattr(statements, "_page", lambda page: Page(" \n", [], []))
        with pytest.raises(StatementNoTextError):
            parse_statements(data)
        patch.setattr(statements, "read_pdf", lambda data: [Page(text_of([]), [], [])])
        with pytest.raises(StatementEmptyError):
            parse_statements(data)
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
    # Every withdrawal of cash is one question, and it is not spending before the answer.
    [cash] = [one for one in by_word.values() if one.review is ExpenseReview.CASH]
    assert (cash.kind, cash.key, cash.cash) == (ExpenseKind.TRANSFER, "cash:", True)
    # Money between own accounts is neither income nor spending, and nobody is asked.
    own = [one for one in by_word.values() if one.kind is ExpenseKind.TRANSFER and not one.review]
    assert len(own) == 2


def test_money_to_oneself_is_a_transfer() -> None:
    payer = WORDS["payer"].split(":")[0]
    payee = WORDS["payee"].split(":")[0]
    own = meaning_of("freedom", row(Operation.TRANSFER, -100, f"{payer}: Ivan I. {payee}: IVAN I"))
    assert (own.kind, own.review) == (ExpenseKind.TRANSFER, None)
    other = meaning_of("freedom", row(Operation.OTHER, -100, "** 12345678"))
    assert (other.name, other.review) == ("word", ExpenseReview.PERSON)


def _other_sides(rows: str, amount: int = -100) -> list[Meaning]:
    operation = Operation.TRANSFER if amount < 0 else Operation.INCOMING
    return [
        meaning_of("freedom", row(operation, amount, text)) for text in EXAMPLE["transfers"][rows]
    ]


def test_people_behind_one_bank_are_not_one_person() -> None:
    """A transfer to another bank names that bank as the payee, the person is in the purpose."""
    first, second, namesake, again = _other_sides("to_another_bank")
    assert first.name == namesake.name == again.name != second.name
    assert len(first.name.split()) == 2 and "." not in first.name
    # The phone tells namesakes apart, however it begins.
    assert first.key == again.key
    assert len({first.key, second.key, namesake.key}) == 3
    assert {one.review for one in (first, second, namesake)} == {ExpenseReview.PERSON}
    # Without a person the purpose decides: the same payment every month is one question.
    loan, again, deposit = _other_sides("to_a_bank_itself")
    assert loan.key == again.key != deposit.key
    assert first.name not in loan.name


def test_money_from_another_bank() -> None:
    sender, unnamed = _other_sides("from_another_bank", 100)
    [person, *_] = _other_sides("to_another_bank")
    assert (sender.name, sender.review) == (person.name, ExpenseReview.SENDER)
    # The name in the purpose is the member's own: who sent it the statement does not say.
    assert unnamed.name != sender.name and unnamed.key != sender.key
    assert re.search(WORDS["bank_name"], unnamed.name, re.IGNORECASE)


def test_a_phone_or_a_card_tells_people_without_names_apart() -> None:
    found = _other_sides("by_number")
    assert len({one.key for one in found}) == 4
    # The key holds the end of the number only.
    assert [(one.key or "")[-5:] for one in found] == [" 0001", " 0002", " 1234", " 5678"]


def test_a_shop_is_its_name_without_the_place() -> None:
    names = {
        "SHOP 12 ALMATY KZ": ("SHOP 12", "shop:shop"),
        "IP IVANOV, Astana": ("IVANOV", "shop:ivanov"),
        "ALMATY KZ": ("ALMATY", "shop:almaty"),
        "": ("word", "shop:word"),
        "SHOP G.ALMATY": ("SHOP", "shop:shop"),
        "Shop.com HONG KONG HK": ("Shop.com", "shop:shop"),
        # Money back is about the shop it came from, when the bank names it.
        f"{WORDS['back'][0]} SHOP": ("SHOP", "shop:shop"),
        WORDS["back"][1]: (WORDS["back"][1], key_of("shop", WORDS["back"][1])),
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
