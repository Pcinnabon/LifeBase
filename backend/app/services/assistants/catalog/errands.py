"""The tools of Errands."""

from typing import TYPE_CHECKING

from app.models import AssistantPermission
from app.services.assistants.tool import (
    CONFIRM,
    Arguments,
    Result,
    Tool,
    either,
    over,
    refused,
    takes,
)

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

# What a friend gets reaches another person: only `errands_give` does it, and it asks first.
TO_A_FRIEND = frozenset({"person_id"})


async def _give(call: "Call", arguments: Arguments) -> Result:
    errand = await call.request("get_errand", {"errand_id": arguments["errand_id"]})
    if errand.is_error:
        return errand
    sent = {"errand_id": arguments["errand_id"]}
    username = arguments["friend"]
    if username is None:
        return await call.request("update_errand", {**sent, "person_id": None})
    name = str(username).strip().removeprefix("@").lower()
    friends = [one async for one in call.every("list_plan_people")]
    friend = next((one for one in friends if one["username"].lower() == name), None)
    if friend is None:
        return refused(
            404, "person_not_found", "No such friend. `errands_friends` has their usernames."
        )
    what = errand.data
    shown = {
        "given": False,
        "to": {"name": friend["display_name"], "username": friend["username"]},
        "they_will_see": {
            **{name: what[name] for name in ("title", "notes", "date", "time", "repeat")},
            "steps": [step["text"] for step in what["steps"]],
        },
    }
    asked = f"give:{what['id']}:{friend['user_id']}"
    if question := call.question(asked, arguments.get("confirm"), shown):
        return question
    return await call.request("update_errand", {**sent, "person_id": friend["user_id"]})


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
    over("errands_friends", "list_plan_people", "Friends an errand can be given to."),
    over(
        "errands_add",
        "create_errand",
        "Add an errand: for a day, an hour or some day, with a checklist, labels and `repeat`. "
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
        "Change an errand. `for_series` changes those to come, too; `repeat` changes the rule.",
        hides=TO_A_FRIEND,
    ),
    over(
        "errands_move",
        "move_errand",
        "Another day for this errand alone; when it repeats, the rule stays.",
    ),
    either(
        "errands_mark",
        {
            "done": "finish_errand",
            "skip": "skip_errand",
            "reopen": "reopen_errand",
            "accept": "accept_errand",
            "decline": "decline_errand",
        },
        "`done`, `skip` (not this time), `reopen` to take either back. `accept` or `decline` what "
        "a friend has given to the member: the friend sees it, so only by the member's word.",
    ),
    over("errands_tick", "tick_errand_step", "Tick a step of the checklist off, or untick it."),
    Tool(
        "errands_give",
        "Give an errand to a friend by their username; null takes it back. The first call gives "
        "nothing: it shows what the friend will see, and `confirm`. Call again with `confirm` "
        "only after the member says yes.",
        permissions=(AssistantPermission.PERSONAL_WRITE,),
        schema=takes(
            ("errand_id", "friend"),
            errand_id={"type": "string"},
            friend={
                "anyOf": [{"type": "string"}, {"type": "null"}],
                "description": "From `errands_friends`.",
            },
            confirm=CONFIRM,
        ),
        run=_give,
    ),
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
