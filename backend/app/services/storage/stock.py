"""What is left at home. The journal is the only source: an amount is the sum of its rows,
a level is its last word, and what spoils first is counted from what came in."""

import uuid
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from enum import StrEnum
from math import ceil, floor

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Household,
    MovementReason,
    StockItem,
    StockLevel,
    StockMovement,
    StockUnit,
    StorageCategory,
    StorageOrder,
    User,
)
from app.services.local_dates import user_today
from app.services.storage.categories import FROZEN

# Long enough to see how fast something goes, and longer than anything perishable keeps.
HISTORY = timedelta(days=180)
# A forecast needs this many purchases.
PURCHASES = 3
# A minimum that is counted by the usual speed lasts this many days.
MINIMUM_DAYS = 3
# While nobody has said how much is enough, a purchase is for this many days.
BUY_DAYS = 7
# What has run out this long ago and was not bought again is probably not needed.
GONE_LATELY = timedelta(days=30)
BOUGHT = (
    MovementReason.RECEIPT,
    MovementReason.SHOPPING,
    MovementReason.MANUAL,
    MovementReason.SCAN,
)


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


class MinimumBy(StrEnum):
    # A member has set it, and it stays.
    HAND = "hand"
    # It lasts MINIMUM_DAYS at the usual speed.
    SPEED = "speed"
    # A third of enough, while there is no speed.
    ENOUGH = "enough"
    # Nothing to count it from: when the item has run out.
    GONE = "gone"


@dataclass(frozen=True)
class Minimum:
    amount: int
    by: MinimumBy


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
    # How much goes in a day, when there is enough history.
    daily: float | None = None
    # What is probably left today: people do not write down every glass of milk.
    expected: int | None = None
    # An order of it that has not come yet; the one that comes first.
    order: StorageOrder | None = None

    @property
    def amount(self) -> int | None:
        return None if self.raw is None else max(0, self.raw)

    @property
    def at_home(self) -> bool:
        if self.item.unit is None:
            return self.level in (StockLevel.ENOUGH, StockLevel.LOW)
        return bool(self.amount)

    @property
    def low(self) -> bool:
        """Goes to the shopping list, or to the orders, by itself."""
        if self.item.unit is None:
            return self.level in (StockLevel.LOW, StockLevel.NONE)
        if self.minimum is None or (self.probable or 0) > self.minimum.amount:
            return False
        # Something that only a recipe names has never been at home.
        return self.minimum.by is not MinimumBy.GONE or self.moved_lately

    @property
    def probable(self) -> int | None:
        """What is left by the usual speed, or by the journal while there is no speed."""
        return self.amount if self.expected is None else self.expected

    @property
    def minimum(self) -> Minimum | None:
        """With so much left it is time to buy; nothing when the item is not watched."""
        own, enough = self.item.minimum, self.item.enough
        if self.item.unit is None or (own == 0 and not enough):
            return None
        return self.counted_minimum(enough) if own is None else Minimum(own, MinimumBy.HAND)

    def counted_minimum(self, enough: int | None) -> Minimum:
        """The one LifeBase counts by itself. Never more than a half of enough: otherwise a
        purchase would be on the list again the next day."""
        step = _step(self.item)
        if self.daily:
            amount = ceil(self.daily * MINIMUM_DAYS / step) * step
            if enough:
                amount = min(amount, enough // step // 2 * step)
            return Minimum(amount, MinimumBy.SPEED)
        if not enough:
            return Minimum(0, MinimumBy.GONE)
        parts = enough / step
        return Minimum(max(round(parts / 3), int(parts >= 2)) * step, MinimumBy.ENOUGH)

    @property
    def buy_to(self) -> int:
        """How much there should be after a purchase."""
        above = self.minimum.amount + 1 if self.minimum else 0
        return max(above, self.item.enough or ceil((self.daily or 0) * BUY_DAYS))

    @property
    def expires_on(self) -> date | None:
        return self.lots[0].expires_on if self.lots else None

    @property
    def days_left(self) -> int | None:
        if not self.daily or self.expected is None:
            return None
        return floor(self.expected / self.daily)

    @property
    def doubtful(self) -> bool:
        """By the journal there is enough, by the usual speed there is not: worth asking."""
        return bool(self.amount) and self.expected == 0


def _step(item: StockItem) -> int:
    """What an amount at home is counted in: cartons, but eggs one by one."""
    return 1 if item.unit is StockUnit.PIECE else item.pack or 100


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
    history: defaultdict[uuid.UUID, list[StockMovement]] = defaultdict(list)
    for movement in session.scalars(
        select(row).where(*ours, row.date >= today - HISTORY).order_by(row.created_at)
    ):
        history[movement.item_id].append(movement)
    for item_id, movements in history.items():
        state = states[item_id]
        state.lots = _lots(state, movements)
        if state.item.unit is not None:
            state.packages = _packages(state, movements)
            _forecast(state, movements, today)
    return list(states.values())


def get_state(
    session: Session, household: Household, today: date, item_id: uuid.UUID
) -> ItemState | None:
    return next(iter(list_states(session, household, today, [item_id])), None)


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


def _forecast(state: ItemState, movements: list[StockMovement], today: date) -> None:
    bought = [one for one in movements if one.reason in BOUGHT and (one.delta or 0) > 0]
    days = sorted({one.date for one in bought})
    if len(days) < PURCHASES:
        return
    # What was bought last is still being used.
    used = sum(one.delta or 0 for one in bought if one.date < days[-1])
    state.daily = used / (days[-1] - days[0]).days
    # Nobody writes down every glass, so what was left before a purchase is a guess too.
    # Only a word on what is left, or on what was taken, is believed as it stands.
    movements = sorted(movements, key=lambda one: one.date)
    journal = (state.raw or 0) - sum(one.delta or 0 for one in movements)
    left, since, cooked = float(max(0, journal)), movements[0].date, 0
    for one in movements:
        delta = one.delta or 0
        journal += delta
        if one.reason is MovementReason.RECIPE:
            cooked -= delta
            continue
        if one.reason in BOUGHT and delta > 0:
            left = max(0.0, left - max(cooked, state.daily * (one.date - since).days)) + delta
        else:
            left = max(0, journal)
        since, cooked = one.date, 0
    left -= max(cooked, state.daily * (today - since).days)
    state.expected = min(max(0, round(left)), state.amount or 0)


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
