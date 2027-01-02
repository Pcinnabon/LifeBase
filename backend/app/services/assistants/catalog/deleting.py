"""The tool `delete`, one for every section. It shows first what would be gone."""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from app.models import WatchlistRole
from app.services.assistants.tool import Arguments, Result, Tool, refused, takes, text
from app.services.storage.orders import OrderState

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


@dataclass(frozen=True)
class Target:
    """How to find what is to be deleted, and how to delete it."""

    delete: str
    argument: str
    # The operation that shows it. A list is looked through for the id.
    shows: str
    is_list: bool = False
    # Long parts of it that do not help the member to say yes or no.
    leaves_out: tuple[str, ...] = ()
    # What else goes, or stays.
    note: str | None = None
    # The list needs one of these besides, in turn: the argument and its values.
    through: tuple[str, tuple[str, ...]] | None = None


_TARGETS: dict[str, Target] = {
    "transaction": Target(
        "delete_expense_transaction", "transaction_id", "get_expense_transaction"
    ),
    # A receipt is a part of its transaction: see `_found`.
    "receipt": Target(
        "delete_expense_receipt",
        "receipt_id",
        "get_expense_transaction",
        note="Its purchase goes too, unless a statement has it.",
    ),
    "statement": Target(
        "delete_expense_statement", "statement_id", "list_expense_statements", is_list=True
    ),
    "category": Target(
        "delete_expense_category",
        "category_id",
        "list_expense_categories",
        is_list=True,
        note="Its purchases stay without a category, and its shops are asked about again.",
    ),
    "rule": Target("delete_expense_rule", "rule_id", "list_expense_rules", is_list=True),
    "bank": Target("delete_expense_bank", "bank_id", "list_expense_banks", is_list=True),
    "plan_item": Target(
        "delete_plan_item",
        "item_id",
        "get_plan_item",
        note="Written down in the plan, it is an errand and is gone for good with its steps. "
        "Anything else only leaves the plan and stays in its section.",
    ),
    "plan_chain": Target("delete_plan_chain", "chain_id", "list_plan_chains", is_list=True),
    "errand": Target(
        "delete_errand",
        "errand_id",
        "get_errand",
        note="When it repeats, all those to come go too. To leave out one time, skip it.",
    ),
    "errand_label": Target(
        "delete_errand_label",
        "label_id",
        "list_errand_labels",
        is_list=True,
        note="The errands stay.",
    ),
    "errand_template": Target(
        "delete_errand_template", "template_id", "list_errand_templates", is_list=True
    ),
    "home_item": Target(
        "delete_stock_item",
        "item_id",
        "get_stock_item",
        leaves_out=("history", "lots"),
        note="For everybody who keeps the storage together. Its journal and its place in "
        "recipes go too. When it has only run out, set its amount to 0 instead.",
    ),
    "home_category": Target(
        "delete_storage_category",
        "category_id",
        "list_storage_categories",
        is_list=True,
        note="Its things stay without a category.",
    ),
    "home_recipe": Target(
        "delete_recipe", "recipe_id", "get_recipe", note="Its days in the menu go too."
    ),
    "home_order": Target(
        "delete_storage_order",
        "order_id",
        "list_storage_orders",
        is_list=True,
        through=("state", tuple(OrderState)),
    ),
    "home_rule": Target("delete_storage_rule", "rule_id", "list_storage_rules", is_list=True),
    "program": Target(
        "delete_program",
        "program_id",
        "get_program",
        leaves_out=("document", "minutes", "coming"),
        note="Its workouts and statistics go too. Only a program of the archive can be deleted.",
    ),
    "workout": Target(
        "delete_workout_session",
        "workout_id",
        "get_workout_session",
        leaves_out=("marks",),
        note="Only the latest workout of its program, or a mark of a missed day.",
    ),
    "weight": Target(
        "delete_body_weight",
        "day",
        "list_body_weights",
        is_list=True,
    ),
    "weight_goal": Target("delete_body_weight_goal", "", "get_body_weight_goal"),
    "watchlist": Target(
        "delete_watchlist",
        "watchlist_id",
        "list_watchlists",
        is_list=True,
        note="For everybody in it, with all its entries, labels and ratings.",
    ),
    "watchlist_entry": Target(
        "delete_title",
        "title_id",
        "get_title",
        note="For everybody in the watchlist, with the ratings all of them gave.",
    ),
    "watchlist_label": Target(
        "delete_label",
        "label_id",
        "list_watchlist_labels",
        is_list=True,
        note="For everybody in the watchlist. The entries stay.",
    ),
}

_IDS = {
    "receipt": "the id of its transaction",
    "weight": "its day, as 2026-12-31",
    "weight_goal": "anything, there is one",
}


async def _found(call: "Call", what: str, target: Target, found_id: str) -> Any:
    """The record as the assistant may see it, or null."""
    if not target.is_list:
        arguments = {} if what == "weight_goal" else {target.argument: found_id}
        if what == "receipt":
            arguments = {"transaction_id": found_id}
        shown = await call.request(target.shows, arguments)
        if shown.is_error:
            return None
        return shown.data["receipt"] if what == "receipt" else shown.data
    key = "date" if what == "weight" else "id"
    ways: list[dict[str, str]] = [{}]
    if what == "watchlist_label":
        ways = [{"watchlist_id": one["id"]} async for one in call.every("list_watchlists")]
    elif target.through is not None:
        name, values = target.through
        ways = [{name: value} for value in values]
    for way in ways:
        async for one in call.every(target.shows, **way):
            if one[key] == found_id:
                return one
    return None


def _missing() -> Result:
    return refused(404, "not_found", "The member has nothing like this with this id.")


async def _ask(call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    what = str(arguments["what"])
    target = _TARGETS.get(what)
    if target is None:
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "what"})
    if what == "plan_item":
        await call.check_plan_item(arguments["id"])
    found = await _found(call, what, target, str(arguments["id"]))
    if found is None or found.get("own") is False:
        return _missing()
    if what == "watchlist" and found["my_role"] != WatchlistRole.OWNER:
        return refused(403, "forbidden", "Only the owner of a watchlist can delete it.")
    shown = {name: one for name, one in found.items() if name not in target.leaves_out}
    return {
        "deleted": False,
        "would_delete": shown,
        **({"note": target.note} if target.note else {}),
    }


async def _delete(call: "Call", arguments: Arguments) -> Result:
    what = str(arguments["what"])
    target = _TARGETS[what]
    found = await _found(call, what, target, str(arguments["id"]))
    if found is None:
        return _missing()
    key = "date" if what == "weight" else "id"
    sent = {target.argument: found[key]} if target.argument else {}
    done = await call.request(target.delete, sent)
    return done if done.is_error else Result(200, {"deleted": True})


DELETING = Tool(
    "delete",
    "Delete something for good.",
    schema=takes(
        ("what", "id"),
        what={
            "type": "string",
            "enum": list(_TARGETS),
            "description": "`receipt` leaves the purchase when a statement has it; `statement` "
            "takes back everything it added.",
        },
        id=text("Its id; " + "; ".join(f"for `{name}` {one}" for name, one in _IDS.items()) + "."),
    ),
    asks=_ask,
    run=_delete,
)
