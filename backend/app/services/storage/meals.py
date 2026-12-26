"""Recipes and the menu. Cooking takes the food out of the storage; a task manager can call
the same functions when a dinner is marked done."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from math import ceil

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import (
    Household,
    Meal,
    MovementReason,
    Recipe,
    RecipeIngredient,
    StockItem,
    StockMovement,
    StockUnit,
    User,
)
from app.models.common import utc_now
from app.services.storage import categories, guess, stock
from app.services.storage.stock import ItemState

# What spoils within so many days is worth cooking first.
SOON_DAYS = 2
# Until the first dish is planned.
PORTIONS = 2


@dataclass(frozen=True)
class IngredientInput:
    name: str
    amount: int | None = None
    unit: StockUnit | None = None
    optional: bool = False


@dataclass(frozen=True)
class RecipeInput:
    name: str
    portions: int
    minutes: int | None
    text: str | None
    ingredients: Sequence[IngredientInput]


@dataclass(frozen=True)
class RecipeView:
    recipe: Recipe
    ingredients: list[tuple[RecipeIngredient, ItemState]]
    # What the household has too little of.
    missing: set[uuid.UUID]
    # What of it spoils soon.
    soon: set[uuid.UUID]


def scaled(amount: int, portions: int, of: int) -> int:
    return ceil(amount * portions / of)


def lacks(ingredient: RecipeIngredient, state: ItemState, portions: int, of: int) -> bool:
    if ingredient.optional:
        return False
    if state.item.unit is None or ingredient.amount is None:
        return not state.at_home
    return (state.amount or 0) < scaled(ingredient.amount, portions, of)


def list_recipes(
    session: Session,
    household: Household,
    today: date,
    *,
    portions: int | None = None,
    recipe_id: uuid.UUID | None = None,
) -> list[RecipeView]:
    """First what uses the food that spoils, then what needs the fewest purchases."""
    query = select(Recipe).where(Recipe.household_id == household.id)
    if recipe_id is not None:
        query = query.where(Recipe.id == recipe_id)
    recipes = session.scalars(query.order_by(func.lower(Recipe.name), Recipe.id)).all()
    by_recipe: dict[uuid.UUID, list[RecipeIngredient]] = {recipe.id: [] for recipe in recipes}
    for row in session.scalars(
        select(RecipeIngredient)
        .where(RecipeIngredient.recipe_id.in_(by_recipe))
        .order_by(RecipeIngredient.position)
    ):
        by_recipe[row.recipe_id].append(row)
    used = {row.item_id for rows in by_recipe.values() for row in rows}
    states = {state.item.id: state for state in stock.list_states(session, household, today, used)}
    last = today + timedelta(days=SOON_DAYS)
    views = []
    for recipe in recipes:
        pairs = [(row, states[row.item_id]) for row in by_recipe[recipe.id]]
        people = portions or recipe.portions
        views.append(
            RecipeView(
                recipe,
                pairs,
                missing={
                    row.item_id
                    for row, state in pairs
                    if lacks(row, state, people, recipe.portions)
                },
                soon={
                    row.item_id
                    for row, state in pairs
                    if state.expires_on is not None and state.expires_on <= last
                },
            )
        )
    views.sort(key=lambda view: (-len(view.soon), len(view.missing)))
    return views


def usual_portions(session: Session, household: Household) -> int:
    """For how many people the last dish was planned: every dish can have its own number."""
    last = session.scalar(
        select(Meal.portions)
        .where(Meal.household_id == household.id)
        .order_by(Meal.created_at.desc(), Meal.id)
        .limit(1)
    )
    return last or PORTIONS


def get_recipe(session: Session, household: Household, recipe_id: uuid.UUID) -> Recipe | None:
    return session.scalars(
        select(Recipe).where(Recipe.household_id == household.id, Recipe.id == recipe_id)
    ).one_or_none()


def save_recipe(
    session: Session, household: Household, data: RecipeInput, recipe: Recipe | None = None
) -> Recipe:
    """A new recipe, or another version of one. Food that the household does not keep yet
    is added to what it can keep."""
    if recipe is None:
        recipe = Recipe(household_id=household.id)
        session.add(recipe)
    recipe.name, recipe.portions = data.name, data.portions
    recipe.minutes, recipe.text = data.minutes, data.text
    recipe.updated_at = utc_now()
    session.flush()
    session.execute(delete(RecipeIngredient).where(RecipeIngredient.recipe_id == recipe.id))
    used: set[uuid.UUID] = set()
    for position, one in enumerate(data.ingredients):
        item = _item_for(session, household, one)
        if item.id in used:
            continue
        used.add(item.id)
        session.add(
            RecipeIngredient(
                recipe_id=recipe.id,
                item_id=item.id,
                # An amount in another unit than the item's cannot be taken out.
                amount=one.amount if item.unit is not None and item.unit is one.unit else None,
                optional=one.optional,
                position=position,
            )
        )
    session.flush()
    return recipe


def _item_for(session: Session, household: Household, one: IngredientInput) -> StockItem:
    found = stock.find_by_name(session, household, one.name)
    if found is not None:
        return found
    kind = guess.kind_of(one.name)
    codes = categories.codes_of(categories.ensure_categories(session, household))
    item = StockItem(
        household_id=household.id,
        name=one.name,
        unit=kind.unit if kind.unit is None else (one.unit or kind.unit),
        category_id=codes.get(kind.category or ""),
        shelf_days=kind.shelf_days,
    )
    session.add(item)
    session.flush()
    return item


# ---- The menu ----


def get_meal(session: Session, household: Household, meal_id: uuid.UUID) -> Meal | None:
    return session.scalars(
        select(Meal).where(Meal.household_id == household.id, Meal.id == meal_id)
    ).one_or_none()


def list_meals(session: Session, household: Household, first: date, last: date) -> list[Meal]:
    return list(
        session.scalars(
            select(Meal)
            .where(Meal.household_id == household.id, Meal.date >= first, Meal.date <= last)
            .order_by(Meal.date, Meal.created_at)
        )
    )


def cook(session: Session, household: Household, user: User, meal: Meal) -> list[StockItem]:
    """Take the food out. Returns the items with a level: nobody measures them, so the
    members are asked whether there is still enough."""
    recipe = session.get_one(Recipe, meal.recipe_id)
    asked = []
    for row, item in session.execute(
        select(RecipeIngredient, StockItem)
        .join(StockItem, StockItem.id == RecipeIngredient.item_id)
        .where(RecipeIngredient.recipe_id == recipe.id)
        .order_by(RecipeIngredient.position)
    ):
        if item.unit is None:
            asked.append(item)
        elif row.amount is not None:
            amount = scaled(row.amount, meal.portions, recipe.portions)
            stock.take(session, user, item, amount, MovementReason.RECIPE, meal_id=meal.id)
    meal.cooked_at = utc_now()
    session.flush()
    states = {
        state.item.id: state
        for state in stock.list_states(session, household, meal.date, [one.id for one in asked])
    }
    return [one for one in asked if states[one.id].at_home]


def uncook(session: Session, meal: Meal) -> None:
    session.execute(delete(StockMovement).where(StockMovement.meal_id == meal.id))
    meal.cooked_at = None
    session.flush()
