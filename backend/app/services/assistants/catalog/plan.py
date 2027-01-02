"""The tools of the plan of the day.

The plan holds things of every section, and a change of an item can reach its section: what is
done here is done there. So an item can be changed only when the member has opened its section
for changes, too. An item written down in the plan is an errand, kept in the section Errands.
"""

from typing import TYPE_CHECKING

from app.models import AssistantPermission
from app.services.assistants.tool import Arguments, Result, Tool, either, over, refused

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

# Handing something to a friend has a tool that asks first: `errands_give`.
TO_A_FRIEND = frozenset({"assignee_id"})


async def _stopped(call: "Call", item_id: object, kind: str) -> Result | None:
    """Why this assistant may not touch the item; null when it may."""
    found = await call.raw("get_plan_item", {"item_id": item_id})
    if found.is_error:
        return found
    if AssistantPermission(f"{found.data['source_section']}:{kind}") in call.permissions:
        return None
    return refused(
        403,
        "assistant_not_allowed",
        "This item belongs to a section the member has not opened to you for this. They can do "
        "it themselves or open the section in the profile of LifeBase.",
    )


async def _may_change(call: "Call", arguments: Arguments) -> Result | None:
    return await _stopped(call, arguments.get("item_id"), "write")


async def _may_add(call: "Call", arguments: Arguments) -> Result | None:
    parent = arguments.get("parent_id")
    return None if parent is None else await _stopped(call, parent, "write")


async def _may_arrange(call: "Call", arguments: Arguments) -> Result | None:
    placed = arguments.get("placed")
    for one in placed if isinstance(placed, list) else []:
        if isinstance(one, dict) and (stop := await _stopped(call, one.get("item_id"), "write")):
            return stop
    return None


PLAN: tuple[Tool, ...] = (
    over(
        "plan_day",
        "get_plan_day",
        "The plan of a day, today by default: what stands at an hour, what has none, free time, "
        "what was left undone. `hidden` marks what is not told to you: taken time of a section "
        "that is not open, or the name of a movie.",
    ),
    over("plan_calendar", "get_plan_calendar", "The plan of several days, at most 42."),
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
        also=(AssistantPermission.PERSONAL_WRITE,),
        before=_may_add,
    ),
    over(
        "plan_change",
        "update_plan_item",
        "Change a thing of the plan or move it to another day and hour. Name, note and kind only "
        "of one with `editable`.",
        hides=TO_A_FRIEND,
        before=_may_change,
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
        before=_may_change,
    ),
    over(
        "plan_postpone",
        "postpone_plan_item",
        "Put a thing off: to the next free time today, to tomorrow or to some day.",
        before=_may_change,
    ),
    over(
        "plan_answer",
        "answer_plan_item",
        "Answer a friend who handed something to the member: take it, or give it back with a "
        "note. The friend sees the answer, so only by the member's word.",
        before=_may_change,
    ),
    over("plan_set_hours", "put_plan_hours", "Set the usual and the working hours."),
    either(
        "plan_save_chain",
        {"add": "create_plan_chain", "change": "put_plan_chain"},
        "Add a pair one after another, or change one (by `chain_id`) or switch it off.",
    ),
)

__all__ = ["PLAN"]
