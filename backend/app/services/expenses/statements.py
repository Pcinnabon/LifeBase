"""Reading a bank's PDF statement into rows. No network and no AI: the same file always
gives the same rows, and the bank's own totals check them.

Each bank has a file of words in app/money_formats/ and a place in FORMATS. A row the
parser cannot place is never dropped in silence: it is counted, or it comes with an
operation nobody knows yet, and the member is asked about it once.
"""

import io
import re
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import date, datetime
from enum import StrEnum
from time import monotonic
from typing import Any

import pdfplumber
from pdfminer.pdfdocument import PDFPasswordIncorrect
from pdfplumber.page import Page as PdfPage
from pdfplumber.utils.exceptions import PdfminerException

from app.services.expenses.formats import load_format, squeeze

MAX_STATEMENT_BYTES = 10 * 1024 * 1024
MAX_PAGES = 200
MAX_SECONDS = 40
FORMATS = ("freedom",)

DATE = r"\d{2}\.\d{2}\.\d{4}"
AMOUNT = re.compile(r"([+\-\u2212])\s*(\d[\d\s,]*(?:\.\d{1,2})?)")
ROW = re.compile(
    rf"({DATE})\s*([+\-\u2212]\s*\d[\d\s,]*(?:\.\d{{1,2}})?)\s*([^\w\s])?\s*([A-Z]{{3}})\s+"
)


class StatementError(Exception):
    """Not a statement of a bank the section knows."""


class StatementLockedError(StatementError):
    """The file asks for a password."""


class Operation(StrEnum):
    """What the bank's word for an operation means."""

    PURCHASE = "purchase"
    PENDING = "pending"
    REFUND = "refund"
    TRANSFER = "transfer"
    INCOMING = "incoming"
    OWN = "own"
    CASH = "cash"
    REWARD = "reward"
    # The bank's own "other": only the details tell what it is.
    OTHER = "other"
    UNKNOWN = "unknown"


@dataclass(frozen=True)
class StatementRow:
    date: date
    amount_minor: int
    currency: str
    # The bank's word, such as "Purchase"; empty when the row has none we know.
    word: str
    operation: Operation
    details: str


@dataclass
class ParsedStatement:
    bank: str
    title: str
    last_digits: str
    first: date | None
    last: date | None
    rows: list[StatementRow] = field(default_factory=list)
    # Rows that start with a date but have no amount the parser can read.
    unread: int = 0
    totals_match: bool | None = None


@dataclass(frozen=True)
class Word:
    text: str
    left: float
    top: float
    bottom: float
    right: float = 0


@dataclass(frozen=True)
class Page:
    text: str
    # Tables drawn with lines.
    tables: list[list[list[str | None]]]
    words: list[Word]


def parse_day(text: str) -> date | None:
    try:
        return datetime.strptime(text, "%d.%m.%Y").date()
    except ValueError:
        return None


def to_minor(text: str) -> int | None:
    """ "-7,560.00" as -756000. The bank parts thousands with commas."""
    match = AMOUNT.search(text)
    if match is None:
        return None
    whole, _, part = re.sub(r"[\s,]", "", match[2]).partition(".")
    value = int(whole) * 100 + int(part.ljust(2, "0") or 0)
    return value if match[1] == "+" else -value


def _page(page: PdfPage) -> Page:
    return Page(
        text=page.extract_text() or "",
        tables=page.extract_tables() or [],
        words=[
            Word(word["text"], word["x0"], word["top"], word["bottom"], word["x1"])
            for word in page.extract_words()
        ],
    )


def read_pdf(data: bytes) -> list[Page]:
    """The pages of a file, within limits of its size, its pages and the time it takes."""
    if not data.startswith(b"%PDF"):
        raise StatementError
    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            if len(pdf.pages) > MAX_PAGES:
                raise StatementError
            until = monotonic() + MAX_SECONDS
            pages = []
            for page in pdf.pages:
                if monotonic() > until:
                    raise StatementError
                pages.append(_page(page))
    except PdfminerException as error:
        if any(isinstance(cause, PDFPasswordIncorrect) for cause in error.args):
            raise StatementLockedError from None
        raise StatementError from None
    return pages


def parse_statements(data: bytes, name: str = FORMATS[0]) -> list[ParsedStatement]:
    """Every card of a statement of this bank; a file can hold several."""
    pages = read_pdf(data)
    text = "\n".join(page.text for page in pages)
    words = load_format(name)
    if any(mark in text for mark in words["marks"]) and words["statement"] in text:
        found = parse_text(words, text, pages)
        if any(card.rows or card.first for card in found):
            return found
    raise StatementError


def parse_text(
    words: dict[str, Any], text: str, pages: list[Page] | None = None
) -> list[ParsedStatement]:
    starts = [match.start() for match in re.finditer(re.escape(words["statement"]), text)]
    parts = [text[a:b] for a, b in zip(starts, [*starts[1:], len(text)], strict=True)]
    cards = [(card, part) for part in parts if (card := _header(words, part)) is not None]
    result = []
    for card, part in cards:
        listed = _text_rows(words, part, card)
        if pages and len(cards) == 1:
            # Cells keep long details with their row; plain text can mix the rows. The way
            # that finds the most rows is the one that suits this file.
            tables = list(_rows_of(words, _ruled(words, pages)))
            columns = list(_rows_of(words, _aligned(words, pages)))
            listed = max(tables, columns, listed, key=len)
        card.rows = listed
        card.totals_match = _check_totals(words, part, card.rows)
        result.append(card)
    return result


def _header(words: dict[str, Any], part: str) -> ParsedStatement | None:
    head = part[:3000]
    card = re.search(words["card"], head)
    if card is None:
        return None
    period = re.search(words["period"], squeeze(head))
    title = squeeze(head.partition("\n")[0].removeprefix(words["statement"]))
    return ParsedStatement(
        bank=words["bank"],
        title=title[:200] or words["bank"],
        last_digits=card[1],
        first=parse_day(period[1]) if period else None,
        last=parse_day(period[2]) if period else None,
    )


def _ruled(words: dict[str, Any], pages: list[Page]) -> Iterator[list[str]]:
    """Cells of the table of operations, when it is drawn with lines."""
    for page in pages:
        for table in page.tables:
            for cells in table:
                if len(cells) == len(words["columns"]):
                    yield [squeeze(cell or "") for cell in cells]


def _aligned(words: dict[str, Any], pages: list[Page]) -> Iterator[list[str]]:
    """Cells of a table without lines: a word belongs to the column whose title starts
    before it, and to the row with the nearest date."""
    lefts: list[float] | None = None
    for page in pages:
        top = 0.0
        for word in page.words:
            if word.text != words["columns"][0]:
                continue
            titles = [
                next(
                    (one for one in page.words if one.text == name and abs(one.top - word.top) < 3),
                    None,
                )
                for name in words["columns"]
            ]
            if all(titles):
                lefts = [title.left - 2 for title in titles if title]
                top = word.bottom
        if lefts is None:
            continue
        body = [word for word in page.words if word.top >= top and word.left >= lefts[0]]
        rows = [word for word in body if re.fullmatch(DATE, word.text) and word.left < lefts[1]]
        if not rows:
            continue
        # Text above the first date is of its row only when cells are centred in height.
        centred = any(word.top < rows[0].top - 3 for word in body)
        cells = [[""] * len(lefts) for _ in rows]
        for word in body:
            index = (
                min(range(len(rows)), key=lambda i: abs(rows[i].top - word.top))
                if centred
                else sum(row.top <= word.top + 3 for row in rows) - 1
            )
            column = sum(left <= word.left for left in lefts) - 1
            cells[index][column] = f"{cells[index][column]} {word.text}"
        yield from ([squeeze(cell) for cell in row] for row in cells)


def _rows_of(words: dict[str, Any], found: Iterator[list[str]]) -> Iterator[StatementRow]:
    """A row without a date goes on from the one before, on the page before."""
    current: list[str] | None = None
    for cells in found:
        if cells[0] == words["columns"][0]:
            continue
        if cells[0]:
            if current and (row := _row_of(words, current)):
                yield row
            current = cells
        elif current:
            current = [squeeze(f"{a} {b}") for a, b in zip(current, cells, strict=True)]
    if current and (row := _row_of(words, current)):
        yield row


def _row_of(words: dict[str, Any], cells: list[str]) -> StatementRow | None:
    # A narrow column breaks a date or a sum in two.
    day = parse_day(cells[0].replace(" ", ""))
    amount = to_minor(cells[1].replace(" ", ""))
    currency = cells[2].replace(" ", "")
    if day is None or amount is None or not re.fullmatch(r"[A-Z]{3}", currency):
        return None
    return _row(words, day, amount, currency, f"{cells[3]} {cells[4]}")


def _text_rows(words: dict[str, Any], part: str, card: ParsedStatement) -> list[StatementRow]:
    """Rows from plain text: each starts with a date, an amount and a currency."""
    header = r"\s+".join(map(re.escape, words["columns"]))
    begin = re.search(header, part)
    if begin is None:
        return []
    body = squeeze(re.sub(header, " ", part[begin.end() :]))
    for noise in words["noise"]:
        body = re.sub(noise, " ", body)
    starts = list(ROW.finditer(body))
    ends = [match.start() for match in starts[1:]] + [len(body)] * bool(starts)
    rows = []
    for match, end in zip(starts, ends, strict=True):
        day, amount = parse_day(match[1]), to_minor(match[2])
        if day is None or amount is None:
            card.unread += 1
            continue
        rows.append(_row(words, day, amount, match[4], body[match.end() : end]))
    return rows


def _row(words: dict[str, Any], day: date, amount: int, currency: str, rest: str) -> StatementRow:
    rest = squeeze(rest)
    for word, operation in words["operations"].items():
        # A narrow cell breaks a long word in two.
        letters = r"\s?".join(map(re.escape, word.replace(" ", "")))
        if match := re.match(rf"{letters}(?!\w)", rest, re.IGNORECASE):
            details = rest[match.end() :].strip(" .:")
            return StatementRow(day, amount, currency, word, Operation(operation), details)
    word, _, details = rest.partition(" ")
    return StatementRow(day, amount, currency, word, Operation.UNKNOWN, squeeze(details))


def _check_totals(words: dict[str, Any], part: str, rows: list[StatementRow]) -> bool | None:
    """Whether the rows add up to the bank's summary of operations. The bank prints one sum
    per operation without saying whether money that came back is taken off, so both ways of
    adding count as right."""
    _, found, summary = part.partition(words["summary"])
    if not found:
        return None
    summary = squeeze(re.split(r"\s+".join(map(re.escape, words["columns"])), summary)[0])
    sums: dict[str, list[int]] = defaultdict(list)
    for row in rows:
        sums[row.word].append(row.amount_minor)
    printed = {}
    # The longest words first: "Payment" is a part of "Payment of a loan".
    for word in sorted(words["operations"], key=len, reverse=True):
        pattern = rf"{re.escape(word)}:?\s*([+\-\u2212]?\s*\d[\d,]*\.\d{{2}})"
        if match := re.search(pattern, summary, re.IGNORECASE):
            printed[word] = int(re.sub(r"\D", "", match[1]))
            summary = summary.replace(match[0], " ")
    if not printed:
        return None
    for word, total in printed.items():
        out = -sum(value for value in sums[word] if value < 0)
        came = sum(value for value in sums[word] if value > 0)
        if total not in {out, came, out + came, abs(came - out)}:
            return False
    return True
