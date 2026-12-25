"""The banks whose statements the section reads: the ones it knows, and the ones a member
has taught it with a template made by an assistant of their choice.

A template belongs to the member who brought it, and nobody else sees or uses it.
"""

import uuid
from dataclasses import dataclass, field

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ExpenseAccount, ExpenseBank, Locale, User
from app.models.common import utc_now
from app.schemas.bank_template import BankTemplate
from app.services.assistant_requests import filled_text
from app.services.expenses.bank_reader import read_by_template
from app.services.expenses.statements import (
    FORMATS,
    Page,
    ParsedStatement,
    StatementError,
    parse_statements,
    read_pdf,
)
from app.services.expenses.sums import hide_numbers
from app.services.json_answers import read_first

# Name of a bank the section knows by its code.
KNOWN = {"freedom": "Freedom"}
MAX_BANKS = 20
_MAX_MISTAKES = 20
_SEEN_LINES = 60
_SEEN_LENGTH = 4000


class ForeignError(Exception):
    """JSON, but not a template of a bank."""


class InvalidError(Exception):
    """A template with mistakes: `mistakes` says where and what, for the assistant."""

    def __init__(self, mistakes: list[str]):
        super().__init__()
        self.mistakes = mistakes


class BankLimitError(Exception):
    pass


class BankMissingError(Exception):
    """No such bank of the member's."""


@dataclass
class Tried:
    """What a template finds in a statement."""

    template: BankTemplate
    parsed: ParsedStatement
    # The start of the file as the reader sees it: an assistant corrects itself by it.
    seen: str = field(default="")


def code_of(bank: ExpenseBank) -> str:
    """How accounts and transactions remember the bank."""
    return f"own:{bank.id.hex[:26]}"


def list_banks(session: Session, user: User) -> list[ExpenseBank]:
    return list(
        session.scalars(
            select(ExpenseBank)
            .where(ExpenseBank.user_id == user.id)
            .order_by(ExpenseBank.created_at, ExpenseBank.id)
        )
    )


def get_bank(session: Session, user: User, bank_id: uuid.UUID) -> ExpenseBank:
    bank = session.scalars(
        select(ExpenseBank).where(ExpenseBank.user_id == user.id, ExpenseBank.id == bank_id)
    ).one_or_none()
    if bank is None:
        raise BankMissingError
    return bank


def bank_request(user: User) -> str:
    return filled_text("bank.{locale}.md", user.locale, bank_fields=bank_fields(user.locale))


def bank_fields(locale: Locale) -> str:
    """What the fields of a template mean: a part of every request that asks for one."""
    return filled_text("bank_fields.{locale}.md", locale).strip()


def read_template(text: str) -> BankTemplate:
    return template_of(read_first(text))


def template_of(data: object) -> BankTemplate:
    if not isinstance(data, dict) or "columns" not in data:
        raise ForeignError
    try:
        return BankTemplate.model_validate(data)
    except ValidationError as error:
        mistakes = [
            f"{'.'.join(map(str, one['loc'])) or 'template'}: {one['msg']}"[:200]
            for one in error.errors(include_url=False, include_input=False)
        ]
        raise InvalidError(mistakes[:_MAX_MISTAKES]) from None


def try_template(template: BankTemplate, data: bytes) -> Tried:
    pages = read_pdf(data)
    return Tried(template, read_by_template(template, "own", pages), seen_by_reader(pages))


def seen_by_reader(pages: list[Page]) -> str:
    """The start of the file as the reader sees it, for the assistant: long numbers hidden."""
    lines = "\n".join(page.text for page in pages[:3]).splitlines()[:_SEEN_LINES]
    text = "\n".join(lines)[:_SEEN_LENGTH]
    # Numbers of accounts and documents say nothing about the layout.
    return hide_numbers(text)


def read_statement(
    template: BankTemplate | None, code: str, data: bytes
) -> tuple[list[ParsedStatement], list[Page]]:
    """Every card of the file, read as the statement of this bank, and for a member's own
    bank the pages, so a corrected template can be tried on them."""
    if template is None:
        found = parse_statements(data, code)
        for one in found:
            # "Freedom" with the digits of the card says more than the title of the file.
            one.title = KNOWN[code]
        return found, []
    pages = read_pdf(data)
    parsed = read_by_template(template, code, pages)
    if not parsed.rows:
        raise StatementError
    return [parsed], pages


def bank_of(session: Session, user: User, bank: str) -> tuple[ExpenseBank | None, str]:
    """A bank chosen in the list: the member's own one, and its code."""
    if bank in FORMATS:
        return None, bank
    try:
        own = get_bank(session, user, uuid.UUID(bank))
    except ValueError:
        raise BankMissingError from None
    return own, code_of(own)


def saved_template(bank: ExpenseBank) -> BankTemplate:
    return BankTemplate.model_validate(bank.template)


def add_bank(session: Session, user: User, template: BankTemplate) -> ExpenseBank:
    count = select(func.count()).select_from(ExpenseBank).where(ExpenseBank.user_id == user.id)
    if (session.scalar(count) or 0) >= MAX_BANKS:
        raise BankLimitError
    codes = {code_of(bank) for bank in list_banks(session, user)}
    bank = ExpenseBank(
        user_id=user.id, name=template.bank, template=template.model_dump(mode="json")
    )
    session.add(bank)
    session.flush()
    _take_cards_back(session, bank, codes)
    return bank


def _take_cards_back(session: Session, bank: ExpenseBank, others: set[str]) -> None:
    """The bank was deleted and is back under its name: its cards are the same ones, so a
    statement uploaded again adds nothing twice."""
    left = select(ExpenseAccount).where(
        ExpenseAccount.user_id == bank.user_id,
        ExpenseAccount.name == bank.name,
        ExpenseAccount.bank.startswith("own:"),
        ExpenseAccount.bank.not_in(others),
    )
    taken = set()
    for account in session.scalars(left.order_by(ExpenseAccount.created_at.desc())):
        if account.last_digits not in taken:
            account.bank = code_of(bank)
            taken.add(account.last_digits)
    session.flush()


def change_template(bank: ExpenseBank, template: BankTemplate) -> None:
    """The template read a statement better after an assistant corrected it. Statements that
    are here already stay as they are."""
    bank.template = template.model_dump(mode="json")
    bank.updated_at = utc_now()
