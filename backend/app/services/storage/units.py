"""Another way to count an item: pieces become grams, or nobody measures it any more. Amounts
in two units are never added up, so everything that was said in the old one goes: the journal
starts anew, and what recipes, orders and the shopping list have is asked again. The item
itself stays, with its name, photo, category, bar codes and place in recipes."""

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.models import (
    Recipe,
    RecipeIngredient,
    ShoppingRow,
    StockAlias,
    StockItem,
    StockMovement,
    StockUnit,
    StorageOrder,
)
from app.services.storage.guess import pack_said


def has_history(session: Session, item: StockItem) -> bool:
    found = select(StockMovement.id).where(StockMovement.item_id == item.id).limit(1)
    return session.scalar(found) is not None


def recipes_of(session: Session, item: StockItem) -> list[str]:
    """The recipes that say how much of it they need."""
    return list(
        session.scalars(
            select(Recipe.name)
            .join(RecipeIngredient, RecipeIngredient.recipe_id == Recipe.id)
            .where(
                RecipeIngredient.item_id == item.id,
                RecipeIngredient.amount.is_not(None),
                Recipe.household_id == item.household_id,
            )
            .order_by(Recipe.name, Recipe.id)
        )
    )


def change_unit(
    session: Session, item: StockItem, unit: StockUnit | None, pack: int | None
) -> None:
    """Count it in `unit` from now on. `pack` is its usual package in the new unit."""
    before, item.unit = item.unit, unit
    item.minimum = item.enough = item.seen_on = None
    item.pack = pack
    session.execute(delete(StockMovement).where(StockMovement.item_id == item.id))
    session.execute(
        update(RecipeIngredient).where(RecipeIngredient.item_id == item.id).values(amount=None)
    )
    # What is on the list stays there; how much of it is counted again.
    session.execute(
        update(ShoppingRow)
        .where(ShoppingRow.item_id == item.id)
        .values(amount=None, checked_at=None, hidden_at=None)
    )
    _keep_orders(session, item, before)
    _learn_again(session, item)
    session.flush()


def _keep_orders(session: Session, item: StockItem, before: StockUnit | None) -> None:
    """What has come keeps its true amount, so it is about the item no more: an order speaks
    in the unit of its item. What is still to come is asked when it does."""
    ours = (StorageOrder.household_id == item.household_id, StorageOrder.item_id == item.id)
    session.execute(
        update(StorageOrder)
        .where(*ours, StorageOrder.received_at.is_not(None))
        .values(item_id=None, unit=before)
    )
    session.execute(
        update(StorageOrder).where(*ours).values(amount=None, pack=None, unit=item.unit)
    )


def _learn_again(session: Session, item: StockItem) -> None:
    """How much one package is now: what its name says, or the usual package. What nobody can
    count in the new unit is forgotten: the next receipt or scan asks again."""
    for alias in session.scalars(select(StockAlias).where(StockAlias.item_id == item.id)):
        is_weighed = alias.key.startswith("shop:")
        pack = pack_said(item.unit, alias.name, is_weighed=is_weighed) or item.pack
        if pack is None:
            session.delete(alias)
        else:
            alias.pack = pack
