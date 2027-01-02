"""The tools of Home and kitchen. What they change is changed for everybody who keeps the
storage together."""

from typing import TYPE_CHECKING, Any

from app.models import Section
from app.services.assistants.tool import Arguments, Result, Tool, either, over

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


async def _ask_to_replace(call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    """A recipe with the name of one that is there takes its place, for everybody at home."""
    given = arguments.get("recipes")
    names = {
        str(one.get("name", "")).strip().lower()
        for one in (given if isinstance(given, list) else [])
        if isinstance(one, dict)
    }
    replaced = [
        {"id": one["id"], "name": one["name"]}
        async for one in call.every("list_recipes")
        if one["name"].lower() in names
    ]
    return {"added": False, "would_replace": replaced} if replaced else None


async def _ask_to_recount(call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    """Counted in another unit, a thing loses its journal and its amounts in recipes."""
    item = await call.request("get_stock_item", {"item_id": arguments.get("item_id", "")})
    if item.is_error:
        return item
    is_other = "unit" in arguments and arguments["unit"] != item.data["unit"]
    if not is_other or not (item.data["history"] or item.data["recipes"]):
        return None
    return {
        "changed": False,
        "name": item.data["name"],
        "now": {name: item.data[name] for name in ("unit", "amount", "level")},
        "new": {name: arguments[name] for name in ("unit", "recount") if name in arguments},
        "recipes_lose_its_amount": item.data["recipes"],
        "means": "The journal of this thing is deleted for good, for everybody at home, and "
        "starts anew. Its amounts in recipes and orders are emptied.",
    }


MISSING = "`missing`: less at home than it needs, not always none."

# Rows of receipts are what the member bought, so they are closed together with Expenses.
_RECEIPTS = (Section.EXPENSES,)

STORAGE: tuple[Tool, ...] = (
    over(
        "home_overview",
        "get_storage_overview",
        "What needs a look at home: what spoils soon, what runs out, how much there is to buy "
        "and to pick up, open rows of receipts.",
    ),
    over(
        "home_items",
        "list_stock_items",
        "Everything that is kept at home with its amount. Amounts are in the item's `unit`: "
        "pieces, grams or millilitres; without a unit it has a level.",
    ),
    over(
        "home_item",
        "get_stock_item",
        "One thing with its journal, until when it is good, and its bar codes.",
    ),
    over("home_people", "get_household", "Who keeps the storage together with the member."),
    over("home_categories", "list_storage_categories", "Categories of things."),
    over(
        "home_receipts",
        "list_storage_receipts",
        "The member's receipts as they went to the storage, the latest first. A row with "
        "`state: open` waits for an answer.",
        page=10,
        needs=_RECEIPTS,
    ),
    over("home_rules", "list_storage_rules", "How rows of receipts are recognized."),
    over("home_barcode", "find_stock_barcode", "What a bar code is, by its digits."),
    over(
        "home_shopping",
        "get_shopping_list",
        "What to buy and why: it runs out, the menu needs it, or somebody added it.",
    ),
    over("home_orders", "list_storage_orders", "Orders and parcels of one `state`."),
    over(
        "home_recipes",
        "list_recipes",
        "Recipes with what goes into them: first those that use what spoils. " + MISSING + " How "
        "to cook one is in `home_recipe`.",
        page=20,
        leaves_out=frozenset({"text", "item_id"}),
    ),
    over("home_recipe", "get_recipe", "One recipe, counted for so many `portions`. " + MISSING),
    over("home_menu", "list_meals", "The menu of seven days from `first`, today by default."),
    over(
        "home_add_item",
        "create_stock_item",
        "Keep count of one more thing. Look for it in `home_items` first.",
    ),
    over(
        "home_change_item",
        "update_stock_item",
        "Change how a thing is kept: its name, unit, category, minimum, package. Not how much "
        "there is: that is `home_change_amount`. Another `unit` deletes its journal, so it "
        "needs `recount`, how much there is now in the new unit, and a yes.",
        asks=_ask_to_recount,
        asks_rarely=True,
    ),
    over(
        "home_change_amount",
        "change_stock_item",
        "More has come (`add`), some is gone (`take`), or there is exactly so much (`set`).",
    ),
    over(
        "home_check",
        "check_stock_item",
        "Answer whether there is still some of a thing with `doubtful`.",
    ),
    over("home_fix_expiry", "update_stock_movement", "Correct until when a purchase is good."),
    over(
        "home_undo_change",
        "delete_stock_movement",
        "Take one change of an amount back, by its id in the journal of `home_item`.",
    ),
    either(
        "home_set_barcode",
        {"link": "link_stock_barcode", "forget": "unlink_stock_barcode"},
        "Say what thing a bar code is (by `code`), or forget one (by `barcode_id`).",
    ),
    over(
        "home_put_away",
        "put_away_scanned",
        "Put several things that have come into the storage at once. Not what a receipt has "
        "brought already.",
    ),
    either(
        "home_save_category",
        {"add": "create_storage_category", "rename": "update_storage_category"},
        "Add a category, or rename one (by `category_id`).",
    ),
    over(
        "home_import_receipts",
        "import_storage_receipts",
        "Take in receipts of the last days that Expenses has and the storage does not.",
        needs=_RECEIPTS,
    ),
    over(
        "home_answer_receipts",
        "answer_storage_receipts",
        "Say what open rows of receipts are: a thing at home, a new one, or nothing to keep "
        "(`skip`). The answers are remembered for everybody. What you are not sure of, ask.",
        needs=_RECEIPTS,
    ),
    over(
        "home_reopen_receipt_row",
        "reopen_storage_receipt_row",
        "Take an answer about a row back: what it has brought goes, and it is open again.",
        needs=_RECEIPTS,
    ),
    over("home_add_to_shopping", "add_to_shopping_list", "Add a thing or words to buy."),
    over(
        "home_mark_shopping",
        "mark_shopping_row",
        "Put a row in the cart, take it back, remove it, or say how much.",
    ),
    over(
        "home_finish_shopping",
        "finish_shopping",
        "Put what was bought into the storage. Only for a purchase without a receipt: a receipt "
        "does it by itself.",
    ),
    either(
        "home_save_order",
        {"add": "create_storage_order", "change": "update_storage_order"},
        "Write down an order or a parcel, or change one (by `order_id`) and move it on: ordered, "
        "ready to pick up.",
    ),
    over(
        "home_receive_order",
        "receive_storage_order",
        "An order has come: so much of a thing goes into the storage, or nothing.",
    ),
    over(
        "home_add_recipes",
        "add_recipes",
        "Add recipes the member likes. One with the name of a recipe that is there takes its "
        "place, and only that needs a yes.",
        asks=_ask_to_replace,
    ),
    either(
        "home_change_menu",
        {"add": "create_meal", "change": "update_meal", "remove": "delete_meal"},
        "Put a recipe into the menu of a day, move a dish or change its portions (by `meal_id`), "
        "or take it off; the recipe stays.",
    ),
    either(
        "home_cooked",
        {"cooked": "cook_meal", "undo": "uncook_meal"},
        "A dish was cooked: its food goes out of the storage. `undo` puts it back.",
    ),
)
