"""Reads the statement of a bank by a member's template (schemas/bank_template.py).

A template only says where things stand. Three ways of reading are tried, by the lines of
the table, by the places of the words and by the plain text, and the one whose rows agree
with the bank's own totals, or else the one that finds the most, is taken.
"""

import contextlib
import re
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, field
from datetime import date
from functools import partial
from time import monotonic
from typing import NamedTuple

from app.schemas.bank_template import BankTemplate, Holds
from app.services.expenses.formats import cut, load_format, squeeze
from app.services.expenses.statements import (
    LineProblem,
    Operation,
    Page,
    ParsedStatement,
    StatementRow,
    UnreadLine,
    Word,
    lacking_lines,
    unread_line,
)
from app.services.expenses.sums import is_misprinted

_NUMBER = (
    r"(?:\d{1,3}(?:[ \u00a0\u202f,.'\u2019]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?(?!\d))"
)
_SIGN = r"[+\-\u2212\u2013(]"
_SUM = re.compile(rf"({_SIGN})?\s*({_NUMBER})\s*(-(?!\d))?")
# A cell with nothing but a sum, a currency beside it included.
_ONLY_SUM = re.compile(rf"{_SIGN}?\s*{_NUMBER}\s*[-)]?\s*(?:[^\w\s]|[A-Z]{{3}})?")
_MONEY = (Holds.AMOUNT, Holds.SPENT, Holds.RECEIVED)
_TEXTS = (Holds.OPERATION, Holds.DETAILS)
_MAX_LINE = 400
_TEXT_SECONDS = 5
_MONTH = r"[^\W\d_]{3,12}\.?"
_DATE_PARTS = {
    "YYYY": r"(?P<Y>\d{4})",
    "YY": r"(?P<Y>\d{2})(?!\d)",
    "MMM": rf"(?P<M>{_MONTH})",
    "MM": r"(?P<M>\d{1,2})",
    "M": r"(?P<M>\d{1,2})",
    "DD": r"(?P<D>\d{1,2})",
    "D": r"(?P<D>\d{1,2})",
}

type Cells = dict[Holds, str]


class Chunk(NamedTuple):
    """Words that stand side by side."""

    text: str
    left: float
    right: float
    top: float
    bottom: float


@dataclass
class _Found:
    rows: list[StatementRow] = field(default_factory=list)
    lines: list[UnreadLine] = field(default_factory=list)


def read_by_template(template: BankTemplate, code: str, pages: Sequence[Page]) -> ParsedStatement:
    text = "\n".join(page.text for page in pages)
    ways = [
        _collect(template, cells)
        for cells in (
            _by_lines(template, pages),
            _by_places(template, pages),
            _by_text(template, pages),
        )
    ]
    gaps = [_gap(template, text, way.rows) for way in ways]
    best = max(
        range(len(ways)),
        key=lambda index: (
            bool(ways[index].rows) and gaps[index] == 0,
            len(ways[index].rows),
            -len(ways[index].lines),
        ),
    )
    rows = ways[best].rows
    gap = gaps[best] if rows else None
    # When the bank's totals agree, a date without a sum is no operation.
    lines = [
        line for line in ways[best].lines if gap != 0 or line.problem is LineProblem.MISPRINTED
    ]
    if not lines:
        labels = [squeeze(label).lower() for _, label in template.totals if label]
        printed = (
            line
            for line in map(squeeze, text.splitlines())
            if not any(label in line.lower() for label in labels)
        )
        lines = lacking_lines(printed, gap, rows)
    days = [row.date for row in rows]
    return ParsedStatement(
        bank=code,
        title=template.bank,
        last_digits=_last_digits(template, text),
        first=min(days, default=None),
        last=max(days, default=None),
        rows=rows,
        lines=lines,
        gap_minor=gap,
        gap_of=partial(_gap, template, text),
        text=text,
    )


# ---- Values ----


def _date_pattern(template: BankTemplate) -> re.Pattern[str]:
    parts = re.split(r"([ ./,-]+)", template.date_format)
    pattern = "".join(
        _DATE_PARTS[part] if part in _DATE_PARTS else rf"\s*{re.escape(part.strip())}\s*"
        for part in parts
    )
    return re.compile(rf"(?<!\d){pattern}(?!\d)")


def _day(match: re.Match[str]) -> date | None:
    month = match["M"]
    number = int(month) if month.isdigit() else _month(month)
    year = int(match["Y"])
    try:
        return date(year + 2000 if year < 100 else year, number, int(match["D"]))
    except ValueError:
        return None


def _month(word: str) -> int:
    start = word[:3].lower()
    return next((int(n) for n, names in load_format("months").items() if start in names), 0)


def signed_sum(text: str) -> tuple[int, int] | None:
    """A sum in minor units and its sign: 1, -1, or 0 when none is printed."""
    match = _SUM.search(text)
    if match is None:
        return None
    number = match[2]
    part = re.search(r"[.,](\d{1,2})$", number)
    whole = re.sub(r"\D", "", number[: part.start()] if part else number)
    # A limit no real sum reaches; it also keeps a long number of a contract out.
    if len(whole) > 11:
        return None
    minor = int(whole) * 100 + (int(part[1].ljust(2, "0")) if part else 0)
    sign = match[1]
    return minor, 0 if not (sign or match[3]) else 1 if sign == "+" else -1


def _last_digits(template: BankTemplate, text: str) -> str:
    if template.account_after is None:
        return ""
    _, found, after = squeeze(text).lower().partition(squeeze(template.account_after).lower())
    digits = ""
    for part in re.findall(r"\S+", after[:120].lstrip(" :.,-")) if found else []:
        # "KZ12 345A 0000 7788", "**** 7788", "*7788": the parts of one number.
        if not re.fullmatch(r"[a-z*\u2022]*[\d*\u2022][a-z\d*\u2022]*", part):
            break
        digits = part
    last = re.search(r"\d{4}$", digits)
    return last[0] if last else ""


# ---- From cells to rows ----


def _collect(template: BankTemplate, found: Iterable[Cells]) -> _Found:
    """A row without a date goes on from the one before."""
    result = _Found()
    pattern = _date_pattern(template)
    current: Cells | None = None

    def finish() -> None:
        if current is None:
            return
        row = _row(template, pattern, current)
        if row is None:
            result.lines.append(_line(pattern, current))
        elif row.amount_minor:
            result.rows.append(row)

    for cells in found:
        if pattern.search(cells.get(Holds.DATE, "")):
            finish()
            current = dict(cells)
        elif current is not None:
            for holds in _TEXTS:
                if more := cells.get(holds):
                    current[holds] = squeeze(f"{current.get(holds, '')} {more}")
    finish()
    return result


def _line(pattern: re.Pattern[str], cells: Cells) -> UnreadLine:
    """What of the statement stands in a row that is no operation."""
    match = pattern.search(cells[Holds.DATE])
    text = " ".join(cells[holds] for holds in Holds if cells.get(holds))
    day = _day(match) if match else None
    if day is None:
        return unread_line(text, LineProblem.NO_DATE)
    if is_misprinted(text) or any(is_misprinted(cells.get(one, ""), cell=True) for one in _MONEY):
        return unread_line(text, LineProblem.MISPRINTED, day)
    return unread_line(text, LineProblem.NO_SUM, day)


def _row(template: BankTemplate, pattern: re.Pattern[str], cells: Cells) -> StatementRow | None:
    match = pattern.search(cells[Holds.DATE])
    day = _day(match) if match else None
    if day is None:
        return None
    if any(is_misprinted(cells.get(holds, ""), cell=True) for holds in _MONEY):
        return None
    amount = 0
    sign = 0
    for holds in _MONEY:
        if (found := signed_sum(cells.get(holds, ""))) and found[0]:
            amount, sign = found
            if holds is not Holds.AMOUNT:
                # A minus in the column of refunds would be a surprise: the column decides.
                sign = 1 if holds is Holds.RECEIVED else -1
            break
    else:
        if not any(re.search(r"\d", cells.get(holds, "")) for holds in _MONEY):
            return None
    printed = squeeze(cells.get(Holds.OPERATION, ""))
    details = squeeze(cells.get(Holds.DETAILS, ""))
    word, operation, details = _operation(template, printed, details)
    if sign == 0:
        sign = {
            Operation.PURCHASE: -1,
            Operation.PENDING: -1,
            Operation.CASH: -1,
            Operation.REFUND: 1,
            Operation.INCOMING: 1,
            Operation.REWARD: 1,
        }.get(operation or Operation.UNKNOWN, 1 if template.unsigned == "received" else -1)
    if operation is None:
        operation = (
            Operation.UNKNOWN if word else Operation.PURCHASE if sign < 0 else Operation.INCOMING
        )
    currency = re.search(r"[A-Z]{3}", cells.get(Holds.CURRENCY, ""))
    return StatementRow(
        date=day,
        amount_minor=sign * amount,
        currency=currency[0] if currency else template.currency,
        word=cut(word, 80),
        operation=operation,
        details=details,
    )


def _operation(
    template: BankTemplate, printed: str, details: str
) -> tuple[str, Operation | None, str]:
    """The bank's word, what it means, and the details without it."""
    # The longest words first: "Payment" is a part of "Payment of a loan".
    known = sorted(template.operations.items(), key=lambda pair: -len(pair[0]))
    where = (printed or details).lower()
    for word, operation in known:
        if (at := where.find(word.lower())) < 0:
            continue
        if not printed and at == 0:
            details = details[len(word) :].lstrip(" .:,-")
        return word, Operation(operation.value), details or printed
    return printed, None, details or printed


# ---- Where the cells are ----


def _titles(template: BankTemplate) -> list[str]:
    return [squeeze(column.title or "").lower() for column in template.columns]


def _by_lines(template: BankTemplate, pages: Sequence[Page]) -> Iterator[Cells]:
    """The cells of tables drawn with lines."""
    titles = _titles(template)
    places: dict[int, Holds] = {}
    width = 0
    for page in pages:
        for table in page.tables:
            for raw in table:
                cells = [squeeze(cell or "") for cell in raw]
                found = _header(template, titles, cells)
                if found:
                    places, width = found, len(cells)
                elif places and len(cells) == width:
                    yield {holds: cells[index] for index, holds in places.items()}
                elif not any(titles) and len(cells) == len(titles):
                    yield {
                        column.holds: cell
                        for column, cell in zip(template.columns, cells, strict=True)
                    }


def _header(template: BankTemplate, titles: list[str], cells: list[str]) -> dict[int, Holds]:
    lowered = [cell.lower() for cell in cells]
    places: dict[int, Holds] = {}
    for title, column in zip(titles, template.columns, strict=True):
        if column.holds is Holds.OTHER:
            continue
        # A narrow column breaks a title in two.
        index = next(
            (
                at
                for at, cell in enumerate(lowered)
                if title and at not in places and cell.replace(" ", "") == title.replace(" ", "")
            ),
            None,
        )
        if index is None:
            return {}
        places[index] = column.holds
    return places


def _chunks(words: Sequence[Word]) -> list[Chunk]:
    lines: list[list[Word]] = []
    for word in sorted(words, key=lambda one: (one.top, one.left)):
        if lines and abs(lines[-1][0].top - word.top) < 3:
            lines[-1].append(word)
        else:
            lines.append([word])
    chunks: list[Chunk] = []
    for line in lines:
        last: Chunk | None = None
        for word in sorted(line, key=lambda one: one.left):
            # A space is about a third of the letters' height; a column stands further.
            if last and word.left - last.right <= 0.6 * (word.bottom - word.top):
                last = Chunk(
                    f"{last.text} {word.text}",
                    last.left,
                    word.right,
                    last.top,
                    max(last.bottom, word.bottom),
                )
                chunks[-1] = last
            else:
                last = Chunk(word.text, word.left, word.right, word.top, word.bottom)
                chunks.append(last)
    return chunks


@dataclass
class _Layout:
    columns: list[tuple[Chunk, Holds]]
    bottom: float

    def column_of(self, chunk: Chunk) -> Holds:
        if _ONLY_SUM.fullmatch(chunk.text):
            # Numbers stand at the right edge of their column, whatever their length.
            return min(
                self.columns,
                key=lambda pair: min(
                    abs(pair[0].left - chunk.left),
                    abs(pair[0].right - chunk.right),
                    abs(pair[0].left + pair[0].right - chunk.left - chunk.right) / 2,
                ),
            )[1]
        found = self.columns[0][1]
        for (before, _), (title, holds) in zip(self.columns, self.columns[1:], strict=False):
            if chunk.left >= min(title.left - 2, (before.right + title.left) / 2):
                found = holds
        return found


def _layout(template: BankTemplate, titles: list[str], words: Sequence[Word]) -> _Layout | None:
    """The line of titles. Its words are looked for one by one: two titles can stand as
    close as two words."""
    starts = [title.split() for title in titles]
    if not all(starts):
        return None
    for anchor in words:
        if anchor.text.lower() != starts[0][0]:
            continue
        near = sorted(
            (word for word in words if abs(word.top - anchor.top) < 14),
            key=lambda one: (one.left, one.top),
        )
        columns: list[tuple[Chunk, Holds]] = []
        left = anchor.left - 1
        for parts, column in zip(starts, template.columns, strict=True):
            first = next(
                (word for word in near if word.left >= left and word.text.lower() == parts[0]),
                None,
            )
            if first is None:
                break
            right = first.right
            for part in parts[1:]:
                beside = next(
                    (
                        word
                        for word in near
                        if word.text.lower() == part
                        and word.left >= first.left - 60
                        and word.left - right < 12
                    ),
                    None,
                )
                right = max(right, beside.right) if beside else right
            columns.append(
                (
                    Chunk(" ".join(parts), first.left, right, first.top, first.bottom),
                    column.holds,
                )
            )
            left = first.left + 1
        else:
            return _Layout(columns, max(title.bottom for title, _ in columns))
    return None


def _by_places(template: BankTemplate, pages: Sequence[Page]) -> Iterator[Cells]:
    """The cells of a table without lines, by the places of the words."""
    titles = _titles(template)
    pattern = _date_pattern(template)
    layout: _Layout | None = None
    centred = False
    noise = _repeated(pages)
    for page in pages:
        top = 0.0
        is_first = layout is None
        if found := _layout(template, titles, page.words):
            layout, top = found, found.bottom
        if layout is None:
            continue
        body = [
            (chunk, layout.column_of(chunk))
            for chunk in _chunks([word for word in page.words if word.top >= top])
            if _shape(chunk.text) not in noise
        ]
        dates = _dates(pattern, [chunk for chunk, holds in body if holds is Holds.DATE])
        if not dates:
            continue
        if is_first:
            # Text between the titles and the first date belongs to it only when cells are
            # centred in height. On the next pages it is the end of a row before.
            centred = any(chunk.top < dates[0].top - 3 for chunk, _ in body)
        rows: list[Cells] = [{} for _ in dates]
        ends = [day.bottom for day in dates]
        before: Cells = {}
        for chunk, holds in body:
            height = chunk.bottom - chunk.top
            if centred:
                index = min(range(len(dates)), key=lambda at: abs(dates[at].top - chunk.top))
                if abs(dates[index].top - chunk.top) > 4 * height:
                    continue
            else:
                index = sum(day.top <= chunk.top + 3 for day in dates) - 1
                if index < 0:
                    # Goes on from the page before.
                    if not is_first and holds in _TEXTS:
                        before[holds] = squeeze(f"{before.get(holds, '')} {chunk.text}")
                    continue
                if chunk.top > ends[index] + 1.5 * height:
                    # A line far below the row: the foot of the page.
                    continue
                ends[index] = max(ends[index], chunk.bottom)
            rows[index][holds] = squeeze(f"{rows[index].get(holds, '')} {chunk.text}")
        if before:
            yield before
        yield from rows


def _dates(pattern: re.Pattern[str], column: Sequence[Chunk]) -> list[Chunk]:
    """The cells with a date; a narrow column breaks one in two lines."""
    found = []
    index = 0
    while index < len(column):
        cell = column[index]
        index += 1
        while not pattern.search(cell.text) and index < len(column):
            below = column[index]
            is_far = below.top > cell.bottom + (cell.bottom - cell.top)
            if is_far or len(cell.text) > 20 or pattern.search(below.text):
                break
            cell = cell._replace(text=f"{cell.text} {below.text}", bottom=below.bottom)
            index += 1
        if pattern.search(cell.text):
            found.append(cell)
    return found


def _shape(line: str) -> str:
    return re.sub(r"\d+", "0", squeeze(line).lower())


def _repeated(pages: Sequence[Page]) -> set[str]:
    """The head and the foot printed on every page, whatever the page's number."""
    if len(pages) < 2:
        return set()
    edges = []
    for page in pages:
        lines = page.text.splitlines()
        # A row of the table is never a head, though two can look alike.
        edges.append(
            {_shape(line) for line in [*lines[:8], *lines[-3:]] if not re.match(r"\s*\d", line)}
        )
    return set.intersection(*edges)


def _by_text(template: BankTemplate, pages: Sequence[Page]) -> Iterator[Cells]:
    """Each line that starts with a date, its parts in the order of the columns."""
    held = [column.holds for column in template.columns]
    if held[0] is not Holds.DATE or Holds.SPENT in held or Holds.RECEIVED in held:
        # An empty column of the two leaves no trace in the text.
        return
    # Neighbouring texts are one: only the bank's words part them.
    order = [holds for holds in held if holds is not Holds.OPERATION or Holds.DETAILS not in held]
    parts = []
    texts = 0
    for holds in order[1:]:
        if holds is Holds.AMOUNT:
            parts.append(rf"(?P<amount>{_SIGN}?\s*{_NUMBER}\s*[-)]?)(?:\s*[^\w\s+\-\u2212(])?")
        elif holds is Holds.CURRENCY:
            parts.append(r"(?P<currency>[A-Z]{3})")
        elif holds in _TEXTS:
            parts.append(rf"(?P<{holds.value}>.*?)")
            texts += 1
        else:
            parts.append(r"(?:.*?)")
            texts += 1
    if texts > 2:
        return
    pattern = _date_pattern(template)
    clock = r"(?:,?\s*\d{1,2}:\d{2}(?::\d{2})?)?"
    line_pattern = re.compile(
        rf"(?P<date>{pattern.pattern}){clock}\s*" + r"\s*".join(parts) + r"\s*$"
    )
    noise = _repeated(pages)
    labels = [label.lower() for _, label in template.totals if label]
    left = 0
    until = monotonic() + _TEXT_SECONDS
    for page in pages:
        for line in page.text.splitlines():
            if monotonic() > until:
                # Made to be slow: the other two ways do not search like this.
                return
            if len(line) > _MAX_LINE or _shape(line) in noise:
                continue
            if any(label in line.lower() for label in labels):
                left = 0
            elif (match := line_pattern.match(line.strip())) and not _is_cut(match):
                found = match.groupdict()
                yield {holds: found[holds.value] or "" for holds in Holds if found.get(holds.value)}
                left = 2
            elif found_day := pattern.match(line.strip()):
                yield {
                    Holds.DATE: found_day[0],
                    Holds.DETAILS: line.strip()[found_day.end() :].strip(),
                }
                left = 0
            elif left > 0:
                # Long details go on for a line or two, the foot of the table is not theirs.
                yield {Holds.DETAILS: line}
                left -= 1


def _is_cut(match: re.Match[str]) -> bool:
    """The sum goes on with letters: "-1O,OO" is not one."""
    if "amount" not in match.re.groupindex:
        return False
    start, end = match.span("amount")
    rest = re.match(r"\s*\S*", match.string[end:])
    return is_misprinted(match.string[start:end] + (rest[0] if rest else ""))


# ---- The bank's own totals ----


def _gap(template: BankTemplate, text: str, rows: Sequence[StatementRow]) -> int | None:
    """How far the rows are from what the bank printed (`ParsedStatement.gap_minor`)."""
    if len({row.currency for row in rows}) > 1:
        # The totals are in one of the currencies, by a rate nobody knows.
        return None
    flat = squeeze(text).lower()
    printed: dict[str, int] = {}
    for name in ("spent", "received", "opening", "closing"):
        label = getattr(template.totals, name)
        _, found, after = flat.partition(squeeze(label).lower()) if label else ("", "", "")
        total = signed_sum(re.sub(r"^\W*?(?=[+\-\u2212\u2013(]?\s*\d)", "", after[:60]))
        if found and total:
            minus = name in ("opening", "closing") and total[1] < 0
            printed[name] = -total[0] if minus else total[0]
    out = -sum(row.amount_minor for row in rows if row.amount_minor < 0)
    came = sum(row.amount_minor for row in rows if row.amount_minor > 0)
    gaps = [
        printed[name] - value
        for name, value in (("spent", out), ("received", came))
        if name in printed
    ]
    if "opening" in printed and "closing" in printed:
        # The balance cannot say whether an operation is missing or was read twice.
        gaps.append(abs(printed["closing"] - printed["opening"] - came + out) * (not any(gaps)))
    if not gaps:
        return None
    return sum(max(gap, 0) for gap in gaps) or sum(gaps)


# ---- What an assistant may add ----


def days_printed(template: BankTemplate, text: str, rows: Sequence[StatementRow]) -> set[date]:
    """Every day of the statement's text. A narrow column prints the year below its day, so
    a day without one is read with the years of the operations."""
    days = {row.date for row in rows}
    days |= {day for match in _date_pattern(template).finditer(text) if (day := _day(match))}
    parts = [part for part in re.split(r"[ ./,-]+", template.date_format) if part[0] != "Y"]
    short = re.compile(r"(?<!\d)" + r"[\s./,-]*".join(_DATE_PARTS[part] for part in parts))
    for year in {day.year for day in days}:
        for match in short.finditer(text):
            month = match["M"]
            number = int(month) if month.isdigit() else _month(month)
            with contextlib.suppress(ValueError):
                days.add(date(year, number, int(match["D"])))
    return days
