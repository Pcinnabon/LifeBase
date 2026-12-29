"""A statement that was read in part, and what an assistant of the member's choice finds in
it. LifeBase gives a request, the member takes it there with the statement and brings the
answer back; nothing is sent from here.

An assistant can be wrong, so an operation of its answer counts only when its day and its
sum are printed in the statement, and it must bring the rows nearer to the bank's total. For
a bank of the member's own the answer can also correct the template: it is tried on the same
file and taken only when it reads more.
"""

import json
import re
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

from app.models import User
from app.schemas.bank_template import BankTemplate
from app.services.assistant_requests import filled_text, json_lines, text_of_locale
from app.services.expenses.answers import day_of, number_of, text_of
from app.services.expenses.bank_reader import days_printed, read_by_template
from app.services.expenses.banks import ForeignError, bank_fields, seen_by_reader, template_of
from app.services.expenses.formats import load_format
from app.services.expenses.statements import (
    DATE,
    FORMATS,
    LineProblem,
    Operation,
    Page,
    ParsedStatement,
    StatementRow,
    lacking_lines,
    parse_day,
)
from app.services.expenses.sums import sums_in
from app.services.json_answers import read_all

MAX_FOUND = 1000
_NAME_LENGTH = 200


class TooManyFoundError(Exception):
    """More operations than a statement has."""


@dataclass
class Answer:
    rows: list[StatementRow]
    template: BankTemplate | None = None


@dataclass
class Corrected:
    """The statement together with what the answer brought. Nothing is stored yet."""

    cards: list[ParsedStatement]
    # Operations that were not read before, in the order of the answer.
    found: list[StatementRow] = field(default_factory=list)
    # Operations of the answer the statement does not have.
    refused: list[StatementRow] = field(default_factory=list)
    # In place of the bank's: it reads this statement better.
    template: BankTemplate | None = None
    # The start of the file as the reader sees it, when a template can be corrected.
    seen: str = ""

    @property
    def is_whole(self) -> bool:
        return all(card.is_whole for card in self.cards)


# ---- The request ----


def _money(minor: int, currency: str) -> str:
    return f"{minor / 100:.2f} {currency}"


def fix_request(
    user: User, cards: Sequence[ParsedStatement], template: BankTemplate | None
) -> str | None:
    """What is missing, and the days and sums of what was read: names stay out of it. Null
    when an assistant cannot help: something was read twice by a reader nobody can correct."""
    if template is None and not any(card.lines or (card.gap_minor or 0) > 0 for card in cards):
        return None
    words = json.loads(text_of_locale("statement_words.{locale}.json", user.locale))
    missing = []
    for card in cards:
        if card.gap_minor:
            key = "missing" if card.gap_minor > 0 else "extra"
            missing.append(words[key].format(sum=_money(abs(card.gap_minor), card.currency)))
    lines = [line for card in cards for line in card.lines]
    if days := sorted({line.day for line in lines if line.day}):
        missing.append(words["days"].format(days=", ".join(day.isoformat() for day in days)))
    if without := sum(line.day is None for line in lines):
        missing.append(words["lines"].format(count=without))
    read = sorted((row for card in cards for row in card.rows), key=lambda row: row.date)
    return filled_text(
        "statement.{locale}.md",
        user.locale,
        missing="\n".join(f"- {one}" for one in missing),
        read="\n".join(f"{row.date} {_money(row.amount_minor, row.currency)}" for row in read),
        template=filled_text(
            "statement_template.{locale}.md",
            user.locale,
            template_json=json_lines(template.model_dump(mode="json"), ""),
            bank_fields=bank_fields(user.locale),
        )
        if template
        else "",
    )


# ---- The answer ----


def read_answer(text: str) -> Answer:
    """Operations and a template in any pieces of the answer."""
    raw: list[Any] = []
    template = None
    is_ours = False
    for value in read_all(text, "name"):
        if isinstance(value, list):
            raw += value
            continue
        described = value if "columns" in value else value.get("template")
        if described is not None:
            template, is_ours = template_of(described), True
        listed = value.get("operations")
        if isinstance(listed, list):
            raw += listed
            is_ours = True
        elif "amount" in value:
            raw.append(value)
    if len(raw) > MAX_FOUND:
        raise TooManyFoundError
    rows = [row for one in raw if (row := _row(one))]
    if not rows and not is_ours:
        raise ForeignError
    return Answer(rows, template)


def _row(raw: Any) -> StatementRow | None:
    if not isinstance(raw, dict):
        return None
    day, amount = day_of(raw.get("date")), number_of(raw.get("amount"))
    if day is None or not amount or abs(amount) > 10**11:
        return None
    currency = (text_of(raw.get("currency"), 3) or "").upper()
    try:
        operation = Operation(str(raw.get("operation")))
    except ValueError:
        operation = Operation.PURCHASE if amount < 0 else Operation.INCOMING
    return StatementRow(
        date=day,
        amount_minor=round(amount * 100),
        currency=currency if len(currency) == 3 and currency.isalpha() else "",
        word="",
        operation=operation,
        details=text_of(raw.get("name"), _NAME_LENGTH) or "",
    )


# ---- Together ----


def correct(
    cards: Sequence[ParsedStatement],
    answer: Answer,
    template: BankTemplate | None,
    pages: list[Page],
) -> Corrected:
    """`cards` is the statement as it was read from `pages` by `template`, or by the words of
    a bank the section knows when there is none."""
    result = Corrected([replace(card, rows=[*card.rows]) for card in cards])
    if template is not None:
        result.seen = seen_by_reader(pages)
        if answer.template is not None:
            before = cards[0]
            merged = _merged(template, answer.template)
            now = read_by_template(merged, before.bank, pages)
            if _is_better(now, before) and now.last_digits == before.last_digits:
                result.cards = [now]
                result.template = merged
                result.found = _new_rows(now.rows, before.rows)
    for row in answer.rows:
        _place(result, row, result.template or template)
    for card in result.cards:
        if card.gap_minor == 0:
            card.lines = [one for one in card.lines if one.problem is LineProblem.MISPRINTED]
        elif all(one.problem is LineProblem.LACKING for one in card.lines):
            card.lines = lacking_lines(card.text.splitlines(), card.gap_minor, card.rows)
    return result


def _merged(before: BankTemplate, after: BankTemplate) -> BankTemplate:
    """The corrected template keeps what the assistant could not see in one statement: words
    of other operations, the name the member gave, the place of the number the card is known
    by."""
    words = {**before.operations, **after.operations}
    if len(words) > 60:
        words = after.operations
    return after.model_copy(
        update={
            "bank": before.bank,
            "operations": words,
            "account_after": before.account_after or after.account_after,
        }
    )


def _is_better(now: ParsedStatement, before: ParsedStatement) -> bool:
    if now.gap_minor is None and before.gap_minor is not None:
        # The words of the totals are lost: nothing checks it any more.
        return False
    if now.gap_minor is not None and before.gap_minor is not None:
        if abs(now.gap_minor) != abs(before.gap_minor):
            return abs(now.gap_minor) < abs(before.gap_minor)
    elif now.gap_minor == 0:
        return True
    return (len(now.rows), -len(now.lines)) > (len(before.rows), -len(before.lines))


def _new_rows(now: Sequence[StatementRow], before: Sequence[StatementRow]) -> list[StatementRow]:
    known = Counter((row.date, row.amount_minor) for row in before)
    new = []
    for row in now:
        if known[row.date, row.amount_minor] > 0:
            known[row.date, row.amount_minor] -= 1
        else:
            new.append(row)
    return new


def _place(result: Corrected, row: StatementRow, template: BankTemplate | None) -> None:
    """Add an operation of the answer to the card whose statement has it."""
    amount = abs(row.amount_minor)
    is_read = False
    for card in sorted(result.cards, key=lambda one: one.is_whole):
        lines = [
            line
            for line in card.lines
            if amount in sums_in(line.text) and line.day in (None, row.date)
        ]
        if not lines:
            if any((one.date, abs(one.amount_minor)) == (row.date, amount) for one in card.rows):
                # The assistant sent again what was read.
                is_read = True
                continue
            if row.date not in _days(card, template) or not any(
                amount in sums_in(line) for line in card.text.splitlines()
            ):
                continue
        placed = _with_word(card, row, template)
        gap = card.gap_of([*card.rows, placed])
        if gap is not None and not 0 <= gap <= max(card.gap_minor or 0, 0):
            # It leads away from the bank's total or past it: a balance, a sum of the summary.
            continue
        card.rows.append(placed)
        card.gap_minor = gap
        if lines:
            card.lines = [line for line in card.lines if line is not lines[0]]
        result.found.append(placed)
        return
    if not is_read:
        result.refused.append(row)


def _days(card: ParsedStatement, template: BankTemplate | None) -> set[date | None]:
    if template is not None:
        return {*days_printed(template, card.text, card.rows)}
    return {parse_day(found) for found in re.findall(DATE, card.text)}


def _with_word(
    card: ParsedStatement, row: StatementRow, template: BankTemplate | None
) -> StatementRow:
    """The operation in the bank's word: its totals are counted by them."""
    row = replace(row, currency=row.currency or card.currency)
    if template is not None:
        return row
    words = load_format(card.bank if card.bank in FORMATS else FORMATS[0])["operations"]
    named = [replace(row, word=word) for word, code in words.items() if code == row.operation.value]
    return min(named or [row], key=lambda one: abs(card.gap_of([*card.rows, one]) or 0))
