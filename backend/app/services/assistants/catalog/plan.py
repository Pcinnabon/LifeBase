"""The tools of the plan of the day.

The plan holds things of every section, and a change of an item can reach its section: what is
done here is done there. So an item of a section the member has switched off stays as it is. An
item written down in the plan is an errand, kept in the section Errands.
"""

from typing import TYPE_CHECKING

from app.models import Section
from app.services.assistants.catalog.friends import (
    TO_A_FRIEND,
    ask_when_with_a_friend,
    check_answered,
)
from app.services.assistants.tool import Arguments, Tool, either, over

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


async def _may_change(call: "Call", arguments: Arguments) -> None:
    await call.check_plan_item(arguments.get("item_id", ""))


async def _may_mark(call: "Call", arguments: Arguments) -> None:
    await _may_change(call, arguments)
    await check_answered(call, arguments)


async def _may_add(call: "Call", arguments: Arguments) -> None:
    if arguments.get("parent_id") is not None:
        await call.check_plan_item(arguments["parent_id"])


async def _may_arrange(call: "Call", arguments: Arguments) -> None:
    placed = arguments.get("placed")
    for one in placed if isinstance(placed, list) else []:
        if isinstance(one, dict):
            await call.check_plan_item(one.get("item_id", ""))


async def _may_save_chain(call: "Call", arguments: Arguments) -> None:
    """Both sides of a pair are in sections that are on, also as it was before the change."""
    sides = [arguments]
    if (chain_id := arguments.get("chain_id")) is not None:
        chains = await call.raw("list_plan_chains", {"limit": 100})
        sides += [one for one in chains.data.get("items", []) if one["id"] == chain_id]
    for one in sides:
        for section in (one.get("after_section"), one.get("section")):
            if section in {*Section}:
                call.check_open(str(section))


# Many days at once are long. `id`, `title`, the hours, the state and the people stay.
_NOT_IN_THE_CALENDAR = frozenset(
    {
        "source_ref",
        "note",
        "start_at",
        "window",
        "place",
        "due_before_min",
        "completion",
        "link",
        "created_by",
        "handover_note",
        "checklist_done",
        "checklist_total",
        "parent_id",
        "steps",
        "waits_for",
    }
)

PLAN: tuple[Tool, ...] = (
    over(
        "plan_day",
        "get_plan_day",
        "The plan of a day, today by default: what stands at an hour, what has none, free time, "
        "what was left undone. `hidden` marks what is not told to you: taken time of a section "
        "that is off, or the name of a movie.",
    ),
    over(
        "plan_calendar",
        "get_plan_calendar",
        "The plan of several days in short, at most 42: a week is usually enough. `plan_item` "
        "tells the rest about one thing, its note and steps too.",
        leaves_out=_NOT_IN_THE_CALENDAR,
    ),
    over("plan_someday", "list_someday_plan_items", "Things of the plan without a day."),
    over("plan_item", "get_plan_item", "One thing of the plan with its steps."),
    over(
        "plan_draft",
        "draft_plan_day",
        "Find an hour for everything of a day that has none. Changes nothing: show it to the "
        "member, then send what they keep with `plan_arrange`.",
    ),
    over("plan_hours", "get_plan_hours", "When the member's day and work begin and end."),
    over(
        "plan_chains",
        "list_plan_chains",
        "Pairs one after another: when one thing is done, the next one appears.",
    ),
    over(
        "plan_add",
        "create_plan_item",
        "Write something down for a day, with an hour or without, or for some day. It is an "
        "errand and is kept in Errands. For one that repeats or has labels use `errands_add`.",
        hides=TO_A_FRIEND,
        needs=(Section.PERSONAL,),
        before=_may_add,
    ),
    over(
        "plan_change",
        "update_plan_item",
        "Change a thing of the plan or move it to another day and hour. Name, note and kind only "
        "of one with `editable`. New words in one a friend already has need a yes.",
        hides=TO_A_FRIEND,
        before=_may_change,
        asks=ask_when_with_a_friend,
        asks_rarely=True,
    ),
    over(
        "plan_arrange",
        "arrange_plan_day",
        "Put several things of a day at their hours at once, for example an accepted draft.",
        before=_may_arrange,
    ),
    either(
        "plan_mark",
        {"done": "finish_plan_item", "skip": "skip_plan_item", "reopen": "reopen_plan_item"},
        "`done`, `skip` (not this time), or `reopen` to take either back. With `completion: "
        "section` it is marked in its section, such as a workout.",
        before=_may_mark,
    ),
    over(
        "plan_postpone",
        "postpone_plan_item",
        "Put a thing off: to the next free time today, to tomorrow or to some day.",
        before=_may_change,
    ),
    over("plan_set_hours", "put_plan_hours", "Set the usual and the working hours."),
    either(
        "plan_save_chain",
        {"add": "create_plan_chain", "change": "put_plan_chain"},
        "Add a pair one after another, or change one (by `chain_id`) or switch it off.",
        before=_may_save_chain,
    ),
)
