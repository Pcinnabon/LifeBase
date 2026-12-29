"""The shopping list. It is counted every time from the menu, the minimums and what is at
home, so it is never out of date; only what people did to it is kept."""

import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Household,
    Meal,
    MovementReason,
    Recipe,
    RecipeIngredient,
    ShoppingRow,
    StockItem,
    StockUnit,
    User,
)
from app.services.storage import stock
from app.services.storage.meals import scaled
from app.services.storage.stock import ItemState, round_up

# The list looks this far into the menu, today included.
MENU_DAYS = 7


class ShoppingReason(StrEnum):
    # A dish of the menu needs it.
    MEAL = "meal"
    # Its minimum or less is left, or it is marked as low.
    LOW = "low"
    # Added by hand.
    MANUAL = "manual"


@dataclass(frozen=True)
class ShoppingLine:
    row_id: uuid.UUID | None
    item: StockItem | None
    name: str
    amount: int | None
    reason: ShoppingReason
    # The first dish that needs it, and its day.
    meal: str | None
    need_by: date | None
    checked: bool
    # What is left of the item.
    state: ItemState | None = None


@dataclass
class _Need:
    amount: int
    recipe: str
    day: date
    # Somebody needs it, however much.
    some: bool = False


def _needs(session: Session, household: Household, today: date) -> dict[uuid.UUID, _Need]:
    found: dict[uuid.UUID, _Need] = {}
    for meal, recipe, row in session.execute(
        select(Meal, Recipe, RecipeIngredient)
        .join(Recipe, Recipe.id == Meal.recipe_id)
        .join(RecipeIngredient, RecipeIngredient.recipe_id == Recipe.id)
        .where(
            Meal.household_id == household.id,
            Meal.cooked_at.is_(None),
            Meal.date >= today,
            Meal.date < today + timedelta(days=MENU_DAYS),
            RecipeIngredient.optional.is_(False),
        )
        .order_by(Meal.date, Meal.created_at)
    ):
        need = found.setdefault(row.item_id, _Need(0, recipe.name, meal.date))
        if row.amount is None:
            need.some = True
        else:
            need.amount += scaled(row.amount, meal.portions, recipe.portions)
    return found


def _lacking(state: ItemState, need: _Need | None) -> tuple[ShoppingReason, int | None] | None:
    """Why an item is on the list and how much of it, or nothing."""
    item = state.item
    if item.unit is None:
        if state.low:
            return ShoppingReason.LOW, None
        return (ShoppingReason.MEAL, None) if need and not state.at_home else None
    there, wanted = state.amount or 0, need.amount if need else 0
    if need and need.some and not wanted and not there:
        return ShoppingReason.MEAL, item.pack
    # The dishes of the week go first, and what they leave is compared with the minimum.
    left = there - wanted
    is_set = state.watched and bool(item.minimum or item.enough)
    if state.low or (is_set and left <= (item.minimum or 0)):
        return ShoppingReason.LOW if left >= 0 else ShoppingReason.MEAL, state.lack(left)
    return (ShoppingReason.MEAL, round_up(-left, item)) if left < 0 else None


def list_shopping(
    session: Session, household: Household, today: date, *, by_order: bool = False
) -> list[ShoppingLine]:
    """What is still to buy first, by the day it is needed; then what is in the cart. With
    `by_order` what has to be ordered instead of going to a shop. What is ordered already is
    in neither, unless somebody has added it by hand to buy it now."""
    needs = _needs(session, household, today)
    rows = session.scalars(select(ShoppingRow).where(ShoppingRow.household_id == household.id))
    by_item: dict[uuid.UUID, ShoppingRow] = {}
    lines = []
    for row in rows:
        if row.item_id is not None:
            by_item[row.item_id] = row
        elif row.text is not None and not by_order:
            lines.append(
                ShoppingLine(
                    row_id=row.id,
                    item=None,
                    name=row.text,
                    amount=row.amount,
                    reason=ShoppingReason.MANUAL,
                    meal=None,
                    need_by=None,
                    checked=row.checked_at is not None,
                )
            )
    for state in stock.list_states(session, household, today):
        item, mark = state.item, by_item.get(state.item.id)
        need = needs.get(item.id)
        is_by_hand = mark is not None and mark.by_hand
        if by_order != (item.by_order and not is_by_hand):
            continue
        if state.order is not None and not is_by_hand:
            continue
        lacking = _lacking(state, need)
        if lacking is None and is_by_hand:
            lacking = ShoppingReason.MANUAL, item.pack
        if lacking is None or (mark and _holds(mark.hidden_at, state)):
            continue
        reason, amount = lacking
        is_meal = reason is ShoppingReason.MEAL and need is not None
        lines.append(
            ShoppingLine(
                row_id=mark.id if mark else None,
                item=item,
                name=item.name,
                amount=mark.amount if mark and mark.amount else amount,
                reason=reason,
                meal=need.recipe if is_meal and need else None,
                need_by=need.day if is_meal and need else None,
                checked=bool(mark and _holds(mark.checked_at, state)),
                state=state,
            )
        )
    lines.sort(key=lambda one: (one.checked, one.need_by or date.max, one.name.lower()))
    return lines


def _holds(moment: datetime | None, state: ItemState) -> bool:
    """A mark is about what was at home then: any change of it starts over."""
    return moment is not None and (state.moved_at is None or state.moved_at <= moment)


def row_for(session: Session, household: Household, item: StockItem) -> ShoppingRow:
    row = session.scalars(
        select(ShoppingRow).where(
            ShoppingRow.household_id == household.id, ShoppingRow.item_id == item.id
        )
    ).one_or_none()
    if row is None:
        row = ShoppingRow(household_id=household.id, item_id=item.id)
        session.add(row)
        session.flush()
    return row


def get_row(session: Session, household: Household, row_id: uuid.UUID) -> ShoppingRow | None:
    return session.scalars(
        select(ShoppingRow).where(
            ShoppingRow.household_id == household.id, ShoppingRow.id == row_id
        )
    ).one_or_none()


def count_rows(session: Session, household: Household) -> int:
    found = session.scalar(
        select(func.count())
        .select_from(ShoppingRow)
        .where(ShoppingRow.household_id == household.id)
    )
    return found or 0


def cart(session: Session, household: Household, today: date) -> dict[uuid.UUID, ShoppingLine]:
    """What is taken from the shelves, by the item, and words by their row."""
    return {
        key: line
        for line in list_shopping(session, household, today)
        if line.checked and (key := line.item.id if line.item else line.row_id)
    }


def put_away(
    session: Session,
    household: Household,
    user: User,
    line: ShoppingLine,
    item: StockItem | None,
    amount: int | None,
    *,
    pack: int | None = None,
    expires_on: date | None = None,
) -> None:
    """Bring in what was bought and close its row; words without an item are only crossed out."""
    if item is not None:
        stock.bring(
            session,
            user,
            item,
            amount,
            MovementReason.SHOPPING,
            pack=pack,
            expires_on=expires_on,
        )
    if line.row_id is not None and (row := get_row(session, household, line.row_id)):
        session.delete(row)
    session.flush()


def finish(session: Session, household: Household, user: User, today: date) -> int:
    """The whole cart as the list has it, for clients that do not ask how much was bought.
    What is weighed stays in the cart when nobody has said how much: one gram is never true."""
    added = 0
    for line in cart(session, household, today).values():
        item = line.item
        amount = line.amount or (item.pack if item else None)
        if item is not None and amount is None and item.unit is not None:
            if item.unit is not StockUnit.PIECE:
                continue
            amount = 1
        put_away(session, household, user, line, item, amount, pack=item.pack if item else None)
        added += item is not None
    return added
