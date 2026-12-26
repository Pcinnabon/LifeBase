"""Bar codes of a household's things. A code is one more name of an item (`StockAlias`), the
same one a receipt can carry, so what a receipt has taught the scanner knows, and the other
way round. Each code has its own package: a litre of milk and 900 ml are two codes."""

import re
import uuid
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseProduct,
    ExpenseProductAlias,
    Household,
    MovementReason,
    StockAlias,
    StockItem,
    User,
)
from app.models.common import utc_now
from app.services.storage import receipts, stock

LENGTHS = (8, 12, 13, 14)
# What a shop weighs and prints itself: the kind of goods, then grams.
WEIGHED = re.compile(r"2[1-9]\d{11}")
KINDS = ("gtin:", "shop:")


class BadCodeError(Exception):
    """Not a bar code of goods: a wrong length or check digit."""


@dataclass(frozen=True)
class Code:
    # As in the aliases of receipts.
    key: str
    # As it is printed.
    digits: str
    # Of this very package, in grams.
    weight: int | None = None


def read(text: str) -> Code:
    digits = re.sub(r"[\s-]", "", text)
    if not (digits.isascii() and digits.isdigit()) or len(digits) not in LENGTHS:
        raise BadCodeError
    if _check_digit(digits[:-1]) != int(digits[-1]):
        raise BadCodeError
    if WEIGHED.fullmatch(digits):
        return Code(f"shop:{digits[:7]}", digits, int(digits[7:12]) or None)
    return Code(f"gtin:{digits.zfill(14)}", digits)


def _check_digit(digits: str) -> int:
    total = sum(int(one) * (3 if at % 2 == 0 else 1) for at, one in enumerate(reversed(digits)))
    return -total % 10


def printed(key: str) -> str:
    """The digits under the bars, from the key of an alias."""
    kind, _, digits = key.partition(":")
    if kind == "shop":
        return digits
    bare = digits.lstrip("0")
    return bare.zfill(8 if len(bare) <= 8 else 13)


def find(session: Session, household: Household, code: Code) -> StockAlias | None:
    return session.scalars(
        select(StockAlias).where(
            StockAlias.household_id == household.id, StockAlias.key == code.key
        )
    ).one_or_none()


def codes_of(session: Session, item: StockItem) -> list[StockAlias]:
    aliases = session.scalars(
        select(StockAlias).where(StockAlias.item_id == item.id).order_by(StockAlias.key)
    )
    return [alias for alias in aliases if alias.key.startswith(KINDS)]


def name_of(session: Session, user: User, code: Code) -> str | None:
    """What the member's own receipts call it."""
    return session.scalar(
        select(ExpenseProduct.name)
        .join(ExpenseProductAlias, ExpenseProductAlias.product_id == ExpenseProduct.id)
        .where(ExpenseProductAlias.user_id == user.id, ExpenseProductAlias.key == code.key)
    )


def link(
    session: Session, household: Household, user: User, code: Code, item: StockItem, pack: int
) -> StockAlias:
    alias = find(session, household, code)
    if alias is None:
        alias = StockAlias(household_id=household.id, key=code.key, name=printed(code.key))
        session.add(alias)
    alias.item_id = item.id
    # A weighed package says its own weight.
    alias.pack = 1 if code.key.startswith("shop:") else pack
    alias.updated_at = utc_now()
    session.flush()
    # The same thing can wait for an answer in a receipt.
    receipts.settle_everybody(session, household, user)
    return alias


def unlink(session: Session, household: Household, code_id: uuid.UUID) -> bool:
    alias = session.scalars(
        select(StockAlias).where(StockAlias.household_id == household.id, StockAlias.id == code_id)
    ).one_or_none()
    if alias is None:
        return False
    session.delete(alias)
    session.flush()
    return True


def put_away(
    session: Session,
    user: User,
    item: StockItem,
    amount: int | None,
    expires_on: date | None,
    pack: int | None = None,
) -> None:
    stock.bring(session, user, item, amount, MovementReason.SCAN, expires_on=expires_on, pack=pack)
    receipts.done_with(session, item)
