"""The tools of Errands."""

from typing import TYPE_CHECKING

from app.services.assistants.catalog.friends import (
    TO_A_FRIEND,
    ask_when_with_a_friend,
    check_answered,
)
from app.services.assistants.tool import Arguments, Result, Tool, either, over, takes

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


async def _move(call: "Call", arguments: Arguments) -> Result:
    """The hour stays unless something is said about it: a call moved to Friday is still at ten."""
    if "time" not in arguments and arguments["date"] is not None:
        errand = await call.request("get_errand", {"errand_id": arguments["errand_id"]})
        if errand.is_error:
            return errand
        arguments = {**arguments, "time": errand.data["time"]}
    return await call.request("move_errand", arguments)


ERRANDS: tuple[Tool, ...] = (
    over("errands_overview", "get_errand_home", "How many errands are for today, late, ahead."),
    over(
        "errands_list",
        "list_errands",
        "Errands by day and importance. Filter by `view`, `when`, label, or words in the title "
        "(`q`). `total` says how many there are in all pages.",
    ),
    over(
        "errands_get",
        "get_errand",
        "One errand with its checklist, and when it comes next if it repeats.",
    ),
    over("errands_labels", "list_errand_labels", "The member's labels."),
    over("errands_templates", "list_errand_templates", "Templates of errands."),
    over(
        "errands_add",
        "create_errand",
        "Add an errand: for a day, an hour or some day, with a checklist, labels and `repeat`. "
        "Work or a lesson has `time`, `end` and `busy`: it only takes up its hours. "
        "It also stands in the plan of its day.",
        hides=TO_A_FRIEND,
        new_id=True,
    ),
    over(
        "errands_add_many",
        "create_errands",
        "Add a whole list of errands at once, all or none. Look through `errands_list` first, so "
        "that nothing is there twice.",
        hides=TO_A_FRIEND | {"id"},
    ),
    over(
        "errands_change",
        "update_errand",
        "Change an errand. `for_series` changes those to come, too; `repeat` changes the rule. New "
        "words in one a friend already has need a yes.",
        hides=TO_A_FRIEND,
        asks=ask_when_with_a_friend,
        asks_rarely=True,
    ),
    Tool(
        "errands_move",
        "Another day for this errand alone; when it repeats, the rule stays.",
        schema=takes(
            ("errand_id", "date"),
            errand_id={"type": "string"},
            date={
                "anyOf": [{"type": "string", "format": "date"}, {"type": "null"}],
                "description": "Null: some day.",
            },
            time={
                "anyOf": [{"type": "string"}, {"type": "null"}],
                "description": "As 09:30. Left out, the hour stays; null takes it away.",
            },
        ),
        run=_move,
    ),
    either(
        "errands_mark",
        {"done": "finish_errand", "skip": "skip_errand", "reopen": "reopen_errand"},
        "`done`, `skip` (not this time), or `reopen` to take either back.",
        before=check_answered,
    ),
    over("errands_tick", "tick_errand_step", "Tick a step of the checklist off, or untick it."),
    either(
        "errands_save_label",
        {"add": "create_errand_label", "change": "update_errand_label"},
        "Add a label, or rename one or change its icon (by `label_id`).",
    ),
    either(
        "errands_save_template",
        {"add": "create_errand_template", "change": "update_errand_template"},
        "Save a template of an errand, or change one (by `template_id`).",
    ),
)
