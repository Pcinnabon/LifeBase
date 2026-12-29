"""Recipes from an assistant of the member's choice: LifeBase says what is at home, the
member takes the request there and brings the answer back. LifeBase sends nothing itself.
What the assistant wrote is shown before anything is stored."""

import re
from datetime import date
from typing import Any

from sqlalchemy.orm import Session

from app.models import Household, Locale, StockLevel, StockUnit, User
from app.models.storage import (
    RECIPE_NAME_MAX_LENGTH,
    RECIPE_TEXT_MAX_LENGTH,
    STOCK_NAME_MAX_LENGTH,
)
from app.services.assistant_requests import filled_text
from app.services.expenses.formats import cut, squeeze
from app.services.json_answers import read_all
from app.services.storage import categories, stock
from app.services.storage.meals import IngredientInput, RecipeInput

MAX_RECIPES = 50
MAX_INGREDIENTS = 60
MAX_AMOUNT = 1_000_000
MAX_PORTIONS = 50


class ForeignError(Exception):
    """JSON, but no recipes in it."""


class TooManyError(Exception):
    pass


def recipes_request(
    session: Session,
    household: Household,
    user: User,
    today: date,
    *,
    portions: int,
    wishes: str = "",
) -> str:
    codes = categories.codes_of(categories.list_categories(session, household))
    inedible = {codes.get(code) for code in categories.INEDIBLE} - {None}
    lines = []
    states = [
        one
        for one in stock.list_states(session, household, today)
        if one.at_home and one.item.category_id not in inedible
    ]
    states.sort(key=lambda one: one.expires_on or date.max)
    for state in states:
        line = f"- {state.item.name}"
        if state.item.unit is not None:
            line += f": {state.amount} {state.item.unit}"
        elif state.level is StockLevel.LOW:
            line += ": low"
        if state.expires_on is not None:
            line += f" (<= {state.expires_on.isoformat()})"
        lines.append(line)
    return filled_text(
        "recipes.{locale}.md",
        Locale(user.locale),
        stock="\n".join(lines) or "-",
        portions=str(portions),
        wishes=squeeze(wishes) or "-",
    )


def read_recipes(text: str) -> list[RecipeInput]:
    found: list[dict[str, Any]] = []
    for value in read_all(text, "name"):
        listed = value.get("recipes") if isinstance(value, dict) else value
        listed = listed if isinstance(listed, list) else [value]
        found += [one for one in listed if isinstance(one, dict) and "ingredients" in one]
    recipes = [recipe for one in found if (recipe := _recipe(one)) is not None]
    if not recipes:
        raise ForeignError
    if len(recipes) > MAX_RECIPES:
        raise TooManyError
    return recipes


def _recipe(raw: dict[str, Any]) -> RecipeInput | None:
    name = _text(raw.get("name"), RECIPE_NAME_MAX_LENGTH)
    if name is None:
        return None
    steps = raw.get("steps")
    if isinstance(steps, list):
        steps = "\n".join(str(step) for step in steps)
    ingredients = raw.get("ingredients")
    rows = ingredients if isinstance(ingredients, list) else []
    return RecipeInput(
        name=name,
        portions=_whole(raw.get("portions"), MAX_PORTIONS) or 2,
        minutes=_whole(raw.get("minutes"), 24 * 60),
        text=cut(steps.replace("\0", "").strip(), RECIPE_TEXT_MAX_LENGTH) or None
        if isinstance(steps, str)
        else None,
        ingredients=[
            one
            for row in rows[:MAX_INGREDIENTS]
            if isinstance(row, dict) and (one := _ingredient(row)) is not None
        ],
    )


def _ingredient(raw: dict[str, Any]) -> IngredientInput | None:
    name = _text(raw.get("name"), STOCK_NAME_MAX_LENGTH)
    if name is None:
        return None
    unit, times = _unit(raw.get("unit"))
    amount = _whole(raw.get("amount"), MAX_AMOUNT, times) if unit else None
    return IngredientInput(
        name=name,
        amount=amount,
        unit=unit if amount else None,
        # Salt "to taste" is no reason to go to a shop.
        optional=raw.get("optional") is True or amount is None,
    )


def _unit(value: Any) -> tuple[StockUnit | None, int]:
    word = str(value).strip().lower()
    if word in {"kg", "l"}:
        return (StockUnit.GRAM if word == "kg" else StockUnit.MILLILITRE), 1000
    return (StockUnit(word), 1) if word in set(StockUnit) else (None, 1)


def _whole(value: Any, most: int, times: int = 1) -> int | None:
    if isinstance(value, str):
        found = re.search(r"\d+(?:[.,]\d+)?", value)
        value = float(found[0].replace(",", ".")) if found else None
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    if not 0 < value * times <= most:
        return None
    return max(1, round(value * times))


def _text(value: Any, length: int) -> str | None:
    if not isinstance(value, str):
        return None
    text = squeeze(value.encode("utf-8", "ignore").decode("utf-8").replace("\0", ""))
    return cut(text, length) or None
