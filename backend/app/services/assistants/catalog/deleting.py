"""The tool `delete`, one for every section. The first call shows what would be gone and gives
a code for exactly that; the second needs it."""

from collections.abc import Collection
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from app.models import AssistantPermission
from app.services.assistants.access import OPERATIONS
from app.services.assistants.tool import CONFIRM, Arguments, Result, Tool, refused, takes, text
from app.services.storage.orders import OrderState

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

DELETE = "delete"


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
    "receipt": Target("delete_expense_receipt", "receipt_id", "get_expense_transaction"),
    "statement": Target(
        "delete_expense_statement", "statement_id", "list_expense_statements", is_list=True
    ),
    "category": Target(
        "delete_expense_category", "category_id", "list_expense_categories", is_list=True
    ),
    "rule": Target("delete_expense_rule", "rule_id", "list_expense_rules", is_list=True),
    "bank": Target("delete_expense_bank", "bank_id", "list_expense_banks", is_list=True),
    "plan_item": Target(
        "delete_plan_item",
        "item_id",
        "get_plan_item",
        note="It leaves the plan. What its section keeps stays there.",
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
ALL = tuple(one for one in AssistantPermission if one.is_deleting)


def _names(given: Collection[AssistantPermission]) -> list[str]:
    return [name for name, one in _TARGETS.items() if OPERATIONS[one.delete] in given]


def schema(given: Collection[AssistantPermission]) -> dict[str, Any]:
    """Only what this assistant may delete."""
    names = _names(given)
    special = "; ".join(f"for `{name}` {what}" for name, what in _IDS.items() if name in names)
    return takes(
        ("what", "id"),
        what={
            "type": "string",
            "enum": names,
            "description": "`receipt` leaves the purchase when a statement has it; `statement` "
            "takes back everything it added."
            if "receipt" in names
            else "What it is.",
        },
        id=text("Its id" + (f"; {special}" if special else "") + "."),
        confirm=CONFIRM,
    )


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


async def _delete(call: "Call", arguments: Arguments) -> Result:
    what, found_id = str(arguments.get("what")), str(arguments.get("id"))
    if what not in _names(call.permissions):
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "what"})
    target = _TARGETS[what]
    found = await _found(call, what, target, found_id)
    if found is None or found.get("own") is False:
        return refused(404, "not_found", "The member has nothing like this with this id.")
    shown = {name: one for name, one in found.items() if name not in target.leaves_out}
    told = {
        "deleted": False,
        "would_delete": shown,
        **({"note": target.note} if target.note else {}),
    }
    if question := call.question(f"{what}:{found_id}", arguments.get("confirm"), told):
        return question
    key = "date" if what == "weight" else "id"
    sent = {target.argument: found[key]} if target.argument else {}
    done = await call.confirmed(target.delete, sent)
    return done if done.is_error else Result(200, {"deleted": True})


DELETING = Tool(
    DELETE,
    "Delete something for good. The first call deletes nothing: it shows what would be gone and "
    "gives `confirm`. Show that to the member, and call again with `confirm` only after they say "
    "yes to exactly this.",
    any_of=ALL,
    schema=schema(ALL),
    run=_delete,
)
