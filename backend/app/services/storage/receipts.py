"""From a receipt to the storage. The section Expenses calls `receipt_added` for every
receipt it has read. A row whose bar code or printed name is known goes in at once; the
others wait for one answer of the member who added the receipt, and only that member sees
them. The household sees what came home, never the shop or the price."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseCategory,
    ExpenseKind,
    ExpenseProduct,
    ExpenseProductAlias,
    ExpenseReceipt,
    ExpenseReceiptItem,
    ExpenseTransaction,
    Household,
    HouseholdMember,
    MovementReason,
    ReceiptRowState,
    Section,
    ShoppingRow,
    StockAlias,
    StockItem,
    StockMovement,
    StockSkip,
    StorageReceiptRow,
    User,
)
from app.models.common import utc_now
from app.services.expenses.formats import squeeze
from app.services.household import household_of
from app.services.storage import stock

# Between the shop and the fridge.
PUT_AWAY = timedelta(days=2)
# Shops of these categories sell nothing to keep at home.
ELSEWHERE = {"cafes", "transport", "fuel", "car", "bills", "fun", "subscriptions", "travel"}


@dataclass(frozen=True)
class Line:
    """A row of a receipt with what it says."""

    row: StorageReceiptRow
    printed: str | None
    # The surest first.
    keys: list[str]


def receipt_added(session: Session, user: User, receipt: ExpenseReceipt) -> int:
    """Take a new receipt in. Returns how many rows wait for an answer. A member without
    the section keeps nothing."""
    household = household_of(session, user)
    is_on = Section.STORAGE in user.enabled_sections
    if household is None or not is_on or _is_elsewhere(session, user, receipt):
        return 0
    refund = _transaction(session, user, receipt).kind is ExpenseKind.REFUND
    known = set(
        session.scalars(
            select(StorageReceiptRow.receipt_item_id).where(
                StorageReceiptRow.user_id == user.id, StorageReceiptRow.receipt_id == receipt.id
            )
        )
    )
    session.add_all(
        StorageReceiptRow(
            user_id=user.id,
            receipt_id=receipt.id,
            receipt_item_id=item.id,
            quantity=-item.quantity if refund else item.quantity,
            state=ReceiptRowState.OPEN,
        )
        for item in session.scalars(
            select(ExpenseReceiptItem)
            .where(
                ExpenseReceiptItem.user_id == user.id, ExpenseReceiptItem.receipt_id == receipt.id
            )
            .order_by(ExpenseReceiptItem.position)
        )
        if item.id not in known
    )
    session.flush()
    return settle_known(session, household, user, receipt_id=receipt.id)


def _transaction(session: Session, user: User, receipt: ExpenseReceipt) -> ExpenseTransaction:
    return session.scalars(
        select(ExpenseTransaction).where(
            ExpenseTransaction.user_id == user.id, ExpenseTransaction.id == receipt.transaction_id
        )
    ).one()


def _is_elsewhere(session: Session, user: User, receipt: ExpenseReceipt) -> bool:
    category_id = _transaction(session, user, receipt).category_id
    if category_id is None:
        return False
    code = session.scalar(
        select(ExpenseCategory.code).where(
            ExpenseCategory.user_id == user.id, ExpenseCategory.id == category_id
        )
    )
    return code in ELSEWHERE


def take_recent(session: Session, user: User, today: date, days: int) -> int:
    """The receipts of the last days that the section has not seen: a start with something
    at home. Returns how many receipts were taken in."""
    seen = select(StorageReceiptRow.receipt_id).where(StorageReceiptRow.user_id == user.id)
    receipts = session.scalars(
        select(ExpenseReceipt)
        .where(
            ExpenseReceipt.user_id == user.id,
            ExpenseReceipt.date > today - timedelta(days=days),
            ExpenseReceipt.id.not_in(seen),
        )
        .order_by(ExpenseReceipt.date, ExpenseReceipt.created_at)
    ).all()
    for receipt in receipts:
        receipt_added(session, user, receipt)
    return len(receipts)


# ---- Open rows ----


def lines_of(
    session: Session,
    user: User,
    *,
    receipt_ids: Sequence[uuid.UUID] | None = None,
    state: ReceiptRowState | None = ReceiptRowState.OPEN,
) -> list[Line]:
    """The member's own rows, in the order of the receipt."""
    query = (
        select(StorageReceiptRow, ExpenseReceiptItem)
        .join(ExpenseReceiptItem, ExpenseReceiptItem.id == StorageReceiptRow.receipt_item_id)
        .where(StorageReceiptRow.user_id == user.id)
        .order_by(StorageReceiptRow.receipt_id, ExpenseReceiptItem.position)
    )
    if state is not None:
        query = query.where(StorageReceiptRow.state == state)
    if receipt_ids is not None:
        query = query.where(StorageReceiptRow.receipt_id.in_(receipt_ids))
    rows = session.execute(query).all()
    products = {item.product_id for _, item in rows}
    names = {
        product.id: product.name
        for product in session.scalars(
            select(ExpenseProduct).where(
                ExpenseProduct.user_id == user.id, ExpenseProduct.id.in_(products)
            )
        )
    }
    codes: dict[uuid.UUID, list[str]] = {}
    for alias in session.scalars(
        select(ExpenseProductAlias)
        .where(
            ExpenseProductAlias.user_id == user.id,
            ExpenseProductAlias.product_id.in_(products),
            ~ExpenseProductAlias.key.startswith("name:"),
        )
        .order_by(ExpenseProductAlias.key)
    ):
        codes.setdefault(alias.product_id, []).append(alias.key)
    found = []
    for row, item in rows:
        printed = item.name or names.get(item.product_id)
        keys = [name_key(item.name)] if item.name else []
        bars = codes.get(item.product_id, [])
        # Two bar codes of one product can be packages of different sizes.
        if sum(1 for key in bars if key.startswith("gtin:")) <= 1:
            keys += bars
        if not keys:
            keys = [f"product:{item.product_id}"]
        found.append(Line(row, printed, keys))
    return found


def name_key(printed: str) -> str:
    return f"name:{squeeze(printed).lower()}"[:250]


def settle_known(
    session: Session,
    household: Household,
    user: User,
    *,
    receipt_id: uuid.UUID | None = None,
    since: datetime | None = None,
) -> int:
    """Answer the open rows that the section already knows; returns how many are left."""
    lines = lines_of(session, user, receipt_ids=None if receipt_id is None else [receipt_id])
    if since is not None:
        lines = [line for line in lines if line.row.created_at >= since]
    keys = {key for line in lines for key in line.keys}
    aliases = {
        alias.key: alias
        for alias in session.scalars(
            select(StockAlias).where(
                StockAlias.household_id == household.id, StockAlias.key.in_(keys)
            )
        )
    }
    skips = set(
        session.scalars(
            select(StockSkip.key).where(StockSkip.user_id == user.id, StockSkip.key.in_(keys))
        )
    )
    left = 0
    for line in lines:
        if any(key in skips for key in line.keys):
            line.row.state = ReceiptRowState.SKIPPED
        elif alias := next((aliases[key] for key in line.keys if key in aliases), None):
            put(session, user, line, session.get_one(StockItem, alias.item_id), alias.pack)
        else:
            left += 1
    session.flush()
    return left


def put(session: Session, user: User, line: Line, item: StockItem, pack: int) -> None:
    """Move a row into the storage; a refund takes it out."""
    row = line.row
    day = session.scalar(select(ExpenseReceipt.date).where(ExpenseReceipt.id == row.receipt_id))
    amount = round(abs(row.quantity) * pack)
    if row.quantity >= 0:
        assert day is not None
        # What was scanned or ticked off before the receipt came is not counted twice.
        left = amount - _confirm(session, item, row, day)
        if left > 0 or item.unit is None:
            stock.bring(
                session,
                user,
                item,
                left,
                MovementReason.RECEIPT,
                day=day,
                receipt_row_id=row.id,
                pack=pack,
            )
        done_with(session, item)
    elif item.unit is not None:
        stock.take(
            session, user, item, amount, MovementReason.RECEIPT, day=day, receipt_row_id=row.id
        )
    row.state = ReceiptRowState.ADDED
    session.flush()


def _confirm(session: Session, item: StockItem, row: StorageReceiptRow, day: date) -> int:
    """Tie what was put away by hand to its receipt; returns how much that was."""
    found = session.scalars(
        select(StockMovement).where(
            StockMovement.item_id == item.id,
            StockMovement.reason.in_((MovementReason.SCAN, MovementReason.SHOPPING)),
            StockMovement.delta > 0,
            StockMovement.confirmed_row_id.is_(None),
            StockMovement.date.between(day, day + PUT_AWAY),
        )
    ).all()
    for movement in found:
        movement.confirmed_row_id = row.id
    return sum(movement.delta or 0 for movement in found)


def recently(session: Session, item: StockItem, today: date) -> tuple[int, date] | None:
    """How much of an item the receipts of the last days have brought, and when."""
    amount, day = session.execute(
        select(func.sum(StockMovement.delta), func.max(StockMovement.date)).where(
            StockMovement.item_id == item.id,
            StockMovement.reason == MovementReason.RECEIPT,
            StockMovement.delta > 0,
            StockMovement.date >= today - PUT_AWAY,
        )
    ).one()
    return (amount, day) if amount else None


def done_with(session: Session, item: StockItem) -> None:
    """A row added to the list by hand is done once the thing is at home."""
    row = session.scalars(
        select(ShoppingRow).where(
            ShoppingRow.household_id == item.household_id, ShoppingRow.item_id == item.id
        )
    ).one_or_none()
    if row is not None:
        session.delete(row)


# ---- Answers ----


def learn(
    session: Session, household: Household, user: User, line: Line, item: StockItem, pack: int
) -> None:
    """The next receipt with this name or bar code goes in without asking, whoever of the
    household adds it."""
    known = {
        alias.key: alias
        for alias in session.scalars(
            select(StockAlias).where(
                StockAlias.household_id == household.id, StockAlias.key.in_(line.keys)
            )
        )
    }
    for key in line.keys:
        alias = known.get(key)
        if alias is None:
            alias = StockAlias(household_id=household.id, key=key)
            session.add(alias)
        alias.item_id, alias.pack = item.id, pack
        alias.name = line.printed or item.name
        alias.updated_at = utc_now()
    for skip in session.scalars(
        select(StockSkip).where(StockSkip.user_id == user.id, StockSkip.key.in_(line.keys))
    ):
        session.delete(skip)
    session.flush()


def skip(session: Session, user: User, line: Line, *, remember: bool) -> None:
    line.row.state = ReceiptRowState.SKIPPED
    if remember:
        known = set(
            session.scalars(
                select(StockSkip.key).where(
                    StockSkip.user_id == user.id, StockSkip.key.in_(line.keys)
                )
            )
        )
        session.add_all(
            StockSkip(user_id=user.id, key=key, name=line.printed or key)
            for key in line.keys
            if key not in known
        )
    session.flush()


def reopen(session: Session, household: Household, user: User, line: Line) -> None:
    """A wrong answer: take back what the row has brought, forget what was learned from it
    and ask again."""
    ours = StockMovement.household_id == household.id
    for movement in session.scalars(
        select(StockMovement).where(ours, StockMovement.receipt_row_id == line.row.id)
    ):
        session.delete(movement)
    for movement in session.scalars(
        select(StockMovement).where(ours, StockMovement.confirmed_row_id == line.row.id)
    ):
        movement.confirmed_row_id = None
    for alias in session.scalars(
        select(StockAlias).where(
            StockAlias.household_id == household.id, StockAlias.key.in_(line.keys)
        )
    ):
        session.delete(alias)
    for one in session.scalars(
        select(StockSkip).where(StockSkip.user_id == user.id, StockSkip.key.in_(line.keys))
    ):
        session.delete(one)
    line.row.state = ReceiptRowState.OPEN
    session.flush()


def settle_everybody(session: Session, household: Household, user: User) -> None:
    """After the member's answer: the same product can wait in the other receipts too. Of
    the others only what they have bought for this home: a purchase from before they joined,
    or one of somebody who has turned the section off, waits for its owner."""
    settle_known(session, household, user)
    for member, joined in session.execute(
        select(User, HouseholdMember.created_at)
        .join(HouseholdMember, HouseholdMember.user_id == User.id)
        .where(HouseholdMember.household_id == household.id, User.id != user.id)
    ).all():
        if Section.STORAGE in member.enabled_sections:
            settle_known(session, household, member, since=joined)


def count_open(session: Session, user: User) -> tuple[int, int]:
    """How many receipts of the member's have open rows, and how many rows."""
    receipts, rows = session.execute(
        select(func.count(func.distinct(StorageReceiptRow.receipt_id)), func.count()).where(
            StorageReceiptRow.user_id == user.id,
            StorageReceiptRow.state == ReceiptRowState.OPEN,
        )
    ).one()
    return receipts, rows
