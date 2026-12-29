"""What is left at home. The journal is the only source: an amount is the sum of its rows,
a level is its last word, and what spoils first is counted from what came in."""

import uuid
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from math import ceil

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Household,
    MovementReason,
    ShoppingRow,
    StockItem,
    StockLevel,
    StockMovement,
    StockUnit,
    StorageCategory,
    StorageOrder,
    User,
)
from app.services.local_dates import user_today
from app.services.storage import rhythm
from app.services.storage.categories import FROZEN
from app.services.storage.rhythm import Rhythm

# What has run out this long ago and was not bought again is probably not needed.
GONE_LATELY = timedelta(days=30)


@dataclass(frozen=True)
class Lot:
    """A part of what is left that spoils on one day."""

    expires_on: date
    amount: int | None


@dataclass(frozen=True)
class Packages:
    """What is left as whole packages of one size; what is over is an open one."""

    count: int
    size: int


@dataclass
class ItemState:
    item: StockItem
    # The sum of the journal; it can be below zero when a receipt was taken back after
    # its food was eaten. Null for an item with a level.
    raw: int | None = None
    level: StockLevel | None = None
    # When it last changed.
    moved_at: datetime | None = None
    # Its last change was a short time ago.
    moved_lately: bool = False
    lots: list[Lot] = field(default_factory=list)
    # Only when all that is left came in packages of one size, and there are several.
    packages: Packages | None = None
    # How often it is bought and how much of it, when that is a habit.
    rhythm: Rhythm | None = None
    # An order of it that has not come yet; the one that comes first.
    order: StorageOrder | None = None
    # Somebody has put it on the shopping list by hand.
    by_hand: bool = False

    @property
    def amount(self) -> int | None:
        return None if self.raw is None else max(0, self.raw)

    @property
    def at_home(self) -> bool:
        if self.item.unit is None:
            return self.level in (StockLevel.ENOUGH, StockLevel.LOW)
        return bool(self.amount)

    @property
    def watched(self) -> bool:
        """It is offered to buy. A zero without enough: the member does not want that."""
        return self.item.minimum != 0 or bool(self.item.enough)

    @property
    def buy_at(self) -> int | None:
        """With so much left it is time to buy: the minimum of the member, or when nothing is
        left. Null: it is not offered, or has a level instead of an amount."""
        return (self.item.minimum or 0) if self.watched and self.item.unit is not None else None

    @property
    def low(self) -> bool:
        """Goes to the shopping list, or to the orders, by itself."""
        if self.item.unit is None:
            return self.level in (StockLevel.LOW, StockLevel.NONE)
        if self.buy_at is None or (self.amount or 0) > self.buy_at:
            return False
        # Something that only a recipe names has never been at home.
        return bool(self.item.minimum or self.item.enough) or self.moved_lately

    def lack(self, left: int) -> int | None:
        """How much to buy when so much is left (below zero: the dishes need more): up to
        enough, or as much as usual. Null: nobody has said and there is no habit."""
        item, usual = self.item, self.rhythm.amount if self.rhythm else None
        wanted = item.enough - left if item.enough else usual or 0
        if left >= 0 and not (wanted or item.minimum):
            return item.pack
        # One package may be less than the minimum.
        above = item.minimum + 1 if item.minimum else 0
        return round_up(max(above - left, wanted), item)

    @property
    def expires_on(self) -> date | None:
        return self.lots[0].expires_on if self.lots else None

    def days_left(self, today: date) -> int | None:
        """How long it probably lasts, when the habit is known."""
        if self.rhythm is None or not self.at_home:
            return None
        return max(0, (self.rhythm.ends_on - today).days)

    def doubtful(self, today: date) -> bool:
        """The usual time has passed, nothing new has come and nobody has said a word: worth
        asking whether there is still some."""
        # What is on a list or on its way already needs no question.
        is_coming = self.low or self.by_hand or self.order is not None
        is_kept = self.at_home and self.watched and self.item.ask
        if self.rhythm is None or is_coming or not is_kept:
            return False
        return self.rhythm.ask_on <= today


def suggest_minimum(enough: int, unit: StockUnit, pack: int | None) -> int:
    """To start with: a third of enough in whole packages (eggs one by one), but not nothing
    when there are several."""
    step = 1 if unit is StockUnit.PIECE else pack or 100
    parts = enough / step
    return max(round(parts / 3), int(parts >= 2)) * step


def round_up(amount: int, item: StockItem) -> int:
    """To whole packages; without one, to a round number."""
    step = item.pack or (1 if item.unit is StockUnit.PIECE else 100)
    return ceil(amount / step) * step


def list_states(
    session: Session,
    household: Household,
    today: date,
    item_ids: Iterable[uuid.UUID] | None = None,
) -> list[ItemState]:
    """By name. Counted with a few queries, however many items there are."""
    row = StockMovement
    wanted = select(StockItem).where(StockItem.household_id == household.id)
    ours = [row.household_id == household.id]
    if item_ids is not None:
        ids = list(item_ids)
        wanted = wanted.where(StockItem.id.in_(ids))
        ours.append(row.item_id.in_(ids))
    items = session.scalars(wanted.order_by(func.lower(StockItem.name), StockItem.id)).all()
    states = {item.id: ItemState(item, raw=None if item.unit is None else 0) for item in items}
    for item_id, total, moved_at, day in session.execute(
        select(row.item_id, func.sum(row.delta), func.max(row.created_at), func.max(row.date))
        .where(*ours)
        .group_by(row.item_id)
    ):
        state = states[item_id]
        state.moved_at = moved_at
        state.moved_lately = day >= today - GONE_LATELY
        if state.item.unit is not None:
            state.raw = int(total or 0)
    order = func.row_number().over(
        partition_by=row.item_id, order_by=(row.created_at.desc(), row.id)
    )
    last = select(row.item_id, row.level, order.label("place")).where(*ours, row.level.is_not(None))
    levels = last.subquery()
    for item_id, level in session.execute(
        select(levels.c.item_id, levels.c.level).where(levels.c.place == 1)
    ):
        if states[item_id].item.unit is None:
            states[item_id].level = StockLevel(level)
    for open_order in session.scalars(
        select(StorageOrder)
        .where(
            StorageOrder.household_id == household.id,
            StorageOrder.item_id.is_not(None),
            StorageOrder.received_at.is_(None),
        )
        # What is on its way says more than what is only wanted.
        .order_by(
            StorageOrder.arrived_at.is_(None),
            StorageOrder.ordered_at.is_(None),
            StorageOrder.created_at,
        )
    ):
        ordered = states.get(open_order.item_id) if open_order.item_id else None
        if ordered is not None and ordered.order is None:
            ordered.order = open_order
    for listed in session.scalars(
        select(ShoppingRow.item_id).where(
            ShoppingRow.household_id == household.id, ShoppingRow.by_hand.is_(True)
        )
    ):
        if listed in states:
            states[listed].by_hand = True
    history: defaultdict[uuid.UUID, list[StockMovement]] = defaultdict(list)
    for movement in session.scalars(
        select(row).where(*ours, row.date >= today - rhythm.HISTORY).order_by(row.created_at)
    ):
        history[movement.item_id].append(movement)
    for item_id, movements in history.items():
        state = states[item_id]
        state.lots = _lots(state, movements)
        if state.item.unit is not None:
            state.packages = _packages(state, movements)
        before = (state.raw or 0) - sum(one.delta or 0 for one in movements)
        state.rhythm = rhythm.of(movements, before, state.item.seen_on)
    return list(states.values())


def get_state(
    session: Session, household: Household, today: date, item_id: uuid.UUID
) -> ItemState | None:
    return next(iter(list_states(session, household, today, [item_id])), None)


def to_check(states: Iterable[ItemState], today: date) -> list[ItemState]:
    """What the members are asked about: is there still some? What waits longest goes first."""
    found = [
        (state.rhythm.ask_on, state)
        for state in states
        if state.rhythm is not None and state.doubtful(today)
    ]
    return [state for _, state in sorted(found, key=lambda one: one[0])]


def _lots(state: ItemState, movements: list[StockMovement]) -> list[Lot]:
    """The oldest is eaten first, so what is left is of the latest."""
    if state.item.unit is None:
        came = [one for one in movements if one.level is not None]
        if not state.at_home:
            return []
        enough = [one for one in came if one.level is StockLevel.ENOUGH]
        day = enough[-1].expires_on if enough else None
        return [Lot(day, None)] if day else []
    by_day: dict[date, int] = {}
    for one, part in _remaining(state, movements):
        if one.expires_on:
            by_day[one.expires_on] = by_day.get(one.expires_on, 0) + part
    return [Lot(day, by_day[day]) for day in sorted(by_day)]


def _remaining(state: ItemState, movements: list[StockMovement]) -> list[tuple[StockMovement, int]]:
    """What came and how much of it is still there."""
    left = state.amount or 0
    brought = [one for one in movements if (one.delta or 0) > 0]
    brought.sort(key=lambda one: (one.expires_on or date.min, one.created_at), reverse=True)
    parts = []
    for one in brought:
        part = min(left, one.delta or 0)
        left -= part
        if part:
            parts.append((one, part))
    return parts


def _packages(state: ItemState, movements: list[StockMovement]) -> Packages | None:
    parts = _remaining(state, movements)
    amount = sum(part for _, part in parts)
    sizes = {one.pack for one, _ in parts}
    # Something older than the history is there too, or the sizes differ.
    if amount != state.amount or len(sizes) != 1:
        return None
    size = sizes.pop()
    if size is None or amount < 2 * size:
        return None
    return Packages(amount // size, size)


# ---- Changes ----


def get_item(session: Session, household: Household, item_id: uuid.UUID) -> StockItem | None:
    return session.scalars(
        select(StockItem).where(StockItem.household_id == household.id, StockItem.id == item_id)
    ).one_or_none()


def find_by_name(session: Session, household: Household, name: str) -> StockItem | None:
    return session.scalars(
        select(StockItem)
        .where(StockItem.household_id == household.id, func.lower(StockItem.name) == name.lower())
        .limit(1)
    ).one_or_none()


def _raw_amount(session: Session, item: StockItem) -> int:
    total = session.scalar(
        select(func.sum(StockMovement.delta)).where(StockMovement.item_id == item.id)
    )
    return int(total or 0)


def expiry_of(session: Session, item: StockItem, day: date) -> date | None:
    """Until when something brought that day is good by the usual number of days."""
    if item.shelf_days is None:
        return None
    category = session.get(StorageCategory, item.category_id) if item.category_id else None
    if category is not None and category.code == FROZEN:
        return None
    return day + timedelta(days=item.shelf_days)


def bring(
    session: Session,
    user: User,
    item: StockItem,
    amount: int | None,
    reason: MovementReason,
    *,
    day: date | None = None,
    expires_on: date | None = None,
    receipt_row_id: uuid.UUID | None = None,
    pack: int | None = None,
) -> StockMovement:
    """Put something in. An item with a level becomes "enough". The size of a package is kept
    for what is measured and came in whole packages."""
    is_measured = item.unit in (StockUnit.GRAM, StockUnit.MILLILITRE)
    is_whole = bool(pack and amount) and (amount or 0) % (pack or 1) == 0
    today = user_today(user)
    day = day or today
    return _write(
        session,
        user,
        item,
        reason,
        day,
        delta=None if item.unit is None else amount or 0,
        level=StockLevel.ENOUGH if item.unit is None else None,
        expires_on=expires_on or expiry_of(session, item, day),
        receipt_row_id=receipt_row_id,
        pack=pack if is_measured and is_whole else None,
    )


def take(
    session: Session,
    user: User,
    item: StockItem,
    amount: int,
    reason: MovementReason,
    *,
    meal_id: uuid.UUID | None = None,
    receipt_row_id: uuid.UUID | None = None,
    day: date | None = None,
) -> StockMovement:
    """Take out, but never more than there is."""
    there = max(0, _raw_amount(session, item))
    return _write(
        session,
        user,
        item,
        reason,
        day or user_today(user),
        delta=-min(amount, there),
        meal_id=meal_id,
        receipt_row_id=receipt_row_id,
    )


def say(
    session: Session,
    user: User,
    item: StockItem,
    *,
    amount: int | None = None,
    level: StockLevel | None = None,
) -> StockMovement:
    """Somebody looked: there is exactly this much."""
    delta = None if item.unit is None else (amount or 0) - _raw_amount(session, item)
    return _write(
        session, user, item, MovementReason.INVENTORY, user_today(user), delta=delta, level=level
    )


def _write(
    session: Session,
    user: User,
    item: StockItem,
    reason: MovementReason,
    day: date,
    *,
    delta: int | None = None,
    level: StockLevel | None = None,
    expires_on: date | None = None,
    receipt_row_id: uuid.UUID | None = None,
    meal_id: uuid.UUID | None = None,
    pack: int | None = None,
) -> StockMovement:
    movement = StockMovement(
        household_id=item.household_id,
        item_id=item.id,
        delta=delta,
        level=level,
        reason=reason,
        date=day,
        expires_on=expires_on,
        member_id=user.id,
        receipt_row_id=receipt_row_id,
        meal_id=meal_id,
        pack=pack,
    )
    session.add(movement)
    session.flush()
    return movement
