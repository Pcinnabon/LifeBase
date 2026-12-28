"""Fill the section Storage of a local account with a made-up home.

Run from the repository root (see scripts/load_demo_storage.py):
    python scripts/load_demo_storage.py you@example.test
After scripts/load_demo_expenses.py the receipts of the last week wait for an answer, to
see how the section asks. Refuses to run with APP_ENV=production and in a household that
already keeps something.
"""

import argparse
import json
import sys
from collections.abc import Callable, Sequence
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings, get_settings
from app.core.db import get_session_factory
from app.models import (
    Meal,
    MovementReason,
    Section,
    ShoppingRow,
    StockItem,
    StockLevel,
    StorageOrder,
    User,
)
from app.models.user import normalize_email
from app.services.household import ensure_household, keeps_something
from app.services.profile import open_section
from app.services.storage import assistant_recipes, categories, meals, orders, receipts, stock
from app.services.users import get_user_by_email

SEED_FILE = REPO_ROOT / "seed" / "storage" / "demo.json"


def fill(session: Session, user: User, data: dict[str, Any], today: date) -> tuple[int, int]:
    """Returns how many things and recipes were added."""
    open_section(session, user, Section.STORAGE)
    household = ensure_household(session, user)
    codes = categories.codes_of(categories.ensure_categories(session, household))
    for one in data["items"]:
        item = StockItem(
            household_id=household.id,
            name=one["name"],
            category_id=codes[one["category"]],
            unit=one.get("unit"),
            pack=one.get("pack"),
            enough=one.get("enough"),
            minimum=one.get("minimum"),
            shelf_days=one.get("shelf_days"),
            by_order=one.get("by_order", False),
            order_url=one.get("order_url"),
        )
        session.add(item)
        session.flush()
        if item.unit is None:
            stock.say(session, user, item, level=StockLevel(one["level"]))
            continue
        left = 0
        for ago, amount in one["came"]:
            day = today - timedelta(days=ago)
            if left:
                # Everything was used by the next purchase.
                stock.take(session, user, item, left, MovementReason.MANUAL, day=day)
            stock.bring(session, user, item, amount, MovementReason.MANUAL, day=day, pack=item.pack)
            left = amount
        if used := left - one["left"]:
            stock.take(session, user, item, used, MovementReason.MANUAL, day=today)
    recipes = {}
    for recipe in assistant_recipes.read_recipes(json.dumps({"recipes": data["recipes"]})):
        recipes[recipe.name] = meals.save_recipe(session, household, recipe)
    for days, name, portions in data["meals"]:
        session.add(
            Meal(
                household_id=household.id,
                recipe_id=recipes[name].id,
                date=today + timedelta(days=days),
                portions=portions,
            )
        )
    for text in data["to_buy"]:
        session.add(ShoppingRow(household_id=household.id, text=text, by_hand=True))
    for one in data["orders"]:
        known = stock.find_by_name(session, household, one["name"])
        order = StorageOrder(
            household_id=household.id,
            item_id=known.id if known else None,
            name=one["name"],
            amount=one.get("amount"),
            url=one.get("url") or (known.order_url if known else None),
            note=one.get("note"),
            due_on=today + timedelta(days=one["due"]) if "due" in one else None,
        )
        orders.set_state(order, orders.OrderState(one.get("state", "to_order")))
        session.add(order)
    receipts.take_recent(session, user, today, 7)
    session.flush()
    return len(data["items"]), len(recipes)


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
    settings: Settings | None = None,
    seed_file: Path = SEED_FILE,
) -> int:
    parser = argparse.ArgumentParser(
        prog="load_demo_storage", description="A made-up home (local only)."
    )
    parser.add_argument("email", help="your own local account")
    args = parser.parse_args(argv)
    if (settings or get_settings()).app_env == "production":
        print("Error: demo data is never loaded with APP_ENV=production.", file=sys.stderr)
        return 1
    data = json.loads(seed_file.read_text(encoding="utf-8"))
    make_session = session_factory or get_session_factory()
    with make_session() as session:
        user = get_user_by_email(session, normalize_email(args.email))
        if user is None:
            print("Error: no local user with this email; sign in first.", file=sys.stderr)
            return 1
        if keeps_something(session, ensure_household(session, user).id):
            print("Error: this household already keeps something.", file=sys.stderr)
            return 1
        items, recipes = fill(session, user, data, date.today())
        session.commit()
    print(f"Added {items} things and {recipes} recipes.")
    return 0
