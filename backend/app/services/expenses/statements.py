"""Reading a bank's PDF statement into rows. No network and no AI: the same file always
gives the same rows, and the bank's own totals check them.

Each bank has a file of words in app/money_formats/ and a place in FORMATS. A row the
parser cannot place is never dropped in silence: it is counted, or it comes with an
operation nobody knows yet, and the member is asked about it once.
"""

import io
import re
from collections import defaultdict
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime
from enum import StrEnum
from functools import partial
from time import monotonic
from typing import Any

import pdfplumber
from pdfminer.pdfdocument import PDFPasswordIncorrect
from pdfplumber.page import Page as PdfPage
from pdfplumber.utils.exceptions import PdfminerException

from app.services.expenses.formats import cut, load_format, squeeze
from app.services.expenses.sums import hide_numbers, is_misprinted, sums_in
from app.services.expenses.totals import total_gap as compare_totals

MAX_STATEMENT_BYTES = 10 * 1024 * 1024
MAX_PAGES = 200
MAX_SECONDS = 40
FORMATS = ("freedom",)
MAX_LINE = 200
CUT = "\0"
SIGNS = {"\u20b8": "KZT", "$": "USD", "\u20ac": "EUR", "\u20bd": "RUB"}
# More lines with one sum say nothing about the one that is missing.
MAX_LACKING = 3

DATE = r"\d{2}\.\d{2}\.\d{4}"
AMOUNT = re.compile(r"([+\-\u2212])\s*(\d[\d\s,]*(?:\.\d{1,2})?)")
ROW = re.compile(
    rf"({DATE})\s*([+\-\u2212]\s*\d[\d\s,]*(?:\.\d{{1,2}})?)\s*([^\w\s])?\s*([A-Z]{{3}})\s+"
)


class StatementError(Exception):
    """Not a statement of a bank the section knows."""


class StatementLockedError(StatementError):
    """The file asks for a password."""


class StatementNoTextError(StatementError):
    """A scan or a photo: pictures of pages, no words."""


class StatementEmptyError(StatementError):
    """A statement of this bank, with no operations in it."""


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


class LineProblem(StrEnum):
    """Why a line of a statement is not among its operations."""

    # Letters among the digits of its sum.
    MISPRINTED = "misprinted"
    NO_SUM = "no_sum"
    # A day the calendar does not have.
    NO_DATE = "no_date"
    # Its sum is exactly what the bank's total lacks.
    LACKING = "lacking"


@dataclass(frozen=True)
class UnreadLine:
    """Shown to the member once and never stored or logged."""

    text: str
    problem: LineProblem
    day: date | None = None


@dataclass
class ParsedStatement:
    bank: str
    title: str
    last_digits: str
    first: date | None
    last: date | None
    rows: list[StatementRow] = field(default_factory=list)
    lines: list[UnreadLine] = field(default_factory=list)
    # How far the rows are from the bank's own totals: above zero, so much is missing; below,
    # so much was read twice or wrong. Null when the bank printed no totals.
    gap_minor: int | None = None
    # The same for other rows of this statement: what an assistant has found is tried by it.
    gap_of: Callable[[Sequence[StatementRow]], int | None] = field(
        default=lambda rows: None, repr=False
    )
    # The currency of the bank's totals, when it is known: the gap is in it.
    total_currency: str = ""
    # Its words, while the request lasts: what an assistant has found must be among them.
    text: str = field(default="", repr=False)

    @property
    def is_whole(self) -> bool:
        return not self.lines and not self.gap_minor

    @property
    def period(self) -> tuple[date | None, date | None]:
        """What the bank printed, or the days of the operations."""
        days = [row.date for row in self.rows]
        return self.first or min(days, default=None), self.last or max(days, default=None)

    @property
    def currency(self) -> str:
        """Of its sums as a whole."""
        return self.total_currency or (self.rows[0].currency if self.rows else "KZT")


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
    if match is None or is_misprinted(text, cell=True):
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
    if not any(page.text.strip() for page in pages):
        raise StatementNoTextError
    return pages


def parse_statements(data: bytes, name: str = FORMATS[0]) -> list[ParsedStatement]:
    """Every card of a statement of this bank; a file can hold several."""
    pages = read_pdf(data)
    text = "\n".join(page.text for page in pages)
    words = load_format(name)
    if any(mark in text for mark in words["marks"]) and words["statement"] in text:
        found = parse_text(words, text, pages)
        if with_rows := [card for card in found if card.rows or card.lines]:
            return with_rows
        if found:
            raise StatementEmptyError
    raise StatementError


def parse_text(
    words: dict[str, Any], text: str, pages: list[Page] | None = None
) -> list[ParsedStatement]:
    starts = [match.start() for match in re.finditer(re.escape(words["statement"]), text)]
    parts = [text[a:b] for a, b in zip(starts, [*starts[1:], len(text)], strict=True)]
    cards = [(card, part) for part in parts if (card := _header(words, part)) is not None]
    result = []
    for card, part in cards:
        listed = _text_rows(words, part)
        if pages and len(cards) == 1:
            # Cells keep long details with their row; plain text can mix the rows. The way
            # that finds the most rows is the one that suits this file.
            tables = list(_rows_of(words, _ruled(words, pages)))
            columns = list(_rows_of(words, _aligned(words, pages)))
            listed = max(tables, columns, listed, key=len)
        card.rows = listed
        card.text = part
        printed, sign = _printed(words, part)
        card.total_currency = sign
        card.gap_of = partial(_gap, printed, card.currency)
        card.gap_minor = card.gap_of(listed)
        body = re.split(r"\s+".join(map(re.escape, words["columns"])), part, maxsplit=1)[-1]
        card.lines = _unread(words, body, card.gap_minor, listed)
        if not card.lines:
            card.lines = lacking_lines(body.splitlines(), card.gap_minor, listed)
        result.append(card)
    return result


def total_gap(cards: Sequence[ParsedStatement]) -> int | None:
    """Of every card of a file together. What one lacks another cannot make up for."""
    gaps = [card.gap_minor for card in cards if card.gap_minor is not None]
    return (sum(max(gap, 0) for gap in gaps) or sum(gaps)) if gaps else None


def _unread(
    words: dict[str, Any], body: str, gap: int | None, listed: Sequence[StatementRow]
) -> list[UnreadLine]:
    """Lines that start with a date like an operation and are none. When the bank's totals
    agree, a line without a sum is only the end of long details."""
    found = []
    known = re.compile("|".join(map(re.escape, words["operations"])), re.IGNORECASE)
    # Read from the table, but not seen as a whole line yet: a cell of two lines breaks it.
    broken = list(listed)
    lines = []
    for line in map(squeeze, body.splitlines()):
        day = re.match(DATE, line)
        if day is None:
            continue
        row = ROW.match(f"{line} ")
        if row and (at := parse_day(row[1])) and (minor := to_minor(row[2])) is not None:
            same = (one for one in broken if (one.date, one.amount_minor) == (at, minor))
            if whole := next(same, None):
                broken.remove(whole)
            continue
        lines.append((line, day, row))
    for line, day, row in lines:
        rest = line[day.end() :]
        if is_misprinted(rest):
            problem = LineProblem.MISPRINTED
        elif gap == 0 or not (known.search(rest) or re.search(r"\b[A-Z]{3}\b", rest)):
            continue
        elif row or parse_day(day[0]) is None:
            problem = LineProblem.NO_DATE
        else:
            problem = LineProblem.NO_SUM
            if part := _part_of(broken, parse_day(day[0]), rest):
                broken.remove(part)
                continue
        found.append(unread_line(line, problem, parse_day(day[0])))
    return found


def _part_of(rows: Sequence[StatementRow], day: date | None, text: str) -> StatementRow | None:
    """The operation of this day that has every word of the line."""
    said = set(text.split())
    for row in rows:
        if row.date == day and said <= {row.currency, *f"{row.word} {row.details}".split()}:
            return row
    return None


def unread_line(text: str, problem: LineProblem, day: date | None = None) -> UnreadLine:
    return UnreadLine(cut(hide_numbers(squeeze(text)), MAX_LINE), problem, day)


def lacking_lines(
    lines: Iterable[str], gap: int | None, rows: Sequence[StatementRow]
) -> list[UnreadLine]:
    """Lines whose sum is exactly what is missing. When an operation with the same sum was
    read, its line would be one of them, so none is named."""
    if not gap or gap < 0 or any(abs(row.amount_minor) == gap for row in rows):
        return []
    found = [line for line in lines if gap in sums_in(line)]
    if len(found) > MAX_LACKING:
        return []
    return [unread_line(line, LineProblem.LACKING) for line in found]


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


def _text_rows(words: dict[str, Any], part: str) -> list[StatementRow]:
    """Rows from plain text: each starts with a date, an amount and a currency."""
    header = r"\s+".join(map(re.escape, words["columns"]))
    begin = re.search(header, part)
    if begin is None:
        return []
    # A row that cannot be read ends the details of the one before it.
    lines = (
        CUT if re.match(DATE, line) and is_misprinted(line) else line
        for line in part[begin.end() :].splitlines()
    )
    body = squeeze(re.sub(header, " ", "\n".join(lines)))
    for noise in words["noise"]:
        body = re.sub(noise, " ", body)
    starts = list(ROW.finditer(body))
    ends = [match.start() for match in starts[1:]] + [len(body)] * bool(starts)
    rows = []
    for match, end in zip(starts, ends, strict=True):
        day, amount = parse_day(match[1]), to_minor(match[2])
        if day is not None and amount is not None:
            details = body[match.end() : end].partition(CUT)[0]
            rows.append(_row(words, day, amount, match[4], details))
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


def _printed(words: dict[str, Any], part: str) -> tuple[dict[str, int], str]:
    """The bank's summary of operations, one sum for each kind, and its currency."""
    _, _, summary = part.partition(words["summary"])
    summary = squeeze(re.split(r"\s+".join(map(re.escape, words["columns"])), summary)[0])
    printed, currency = {}, ""
    # The longest words first: "Payment" is a part of "Payment of a loan".
    for word in sorted(words["operations"], key=len, reverse=True):
        pattern = rf"{re.escape(word)}:?\s*([+\-\u2212]?\s*\d[\d,]*\.\d{{2}})\s*(\W?)"
        if match := re.search(pattern, summary, re.IGNORECASE):
            printed[word] = int(re.sub(r"\D", "", match[1]))
            currency = currency or SIGNS.get(match[2], "")
            summary = summary.replace(match[0], " ")
    return printed, currency


def _gap(printed: dict[str, int], currency: str, rows: Sequence[StatementRow]) -> int | None:
    moves = defaultdict(list)
    for row in rows:
        moves[row.word].append((row.amount_minor, row.currency))
    return compare_totals(printed, moves, currency) if printed else None
