"""The tools that reach a friend: giving them something of the plan or of Errands, and answering
what they have given. Both show the member first what the friend will see."""

from typing import TYPE_CHECKING, Any

from app.models.planner import PlanHandover
from app.services.assistants.tool import (
    Arguments,
    Result,
    StoppedError,
    Tool,
    over,
    refused,
    takes,
    text,
)

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

# How a friend gets something by the tools that change it: here it is asked about first.
TO_A_FRIEND = frozenset({"assignee_id", "person_id"})

ERRAND, PLAN_ITEM = "errand", "plan_item"
# What shows it, and the name of its id.
_SHOWS = {ERRAND: ("get_errand", "errand_id"), PLAN_ITEM: ("get_plan_item", "item_id")}
# What a friend sees of it, by both of its names.
_SEEN = ("title", "notes", "note", "date", "day", "time", "start", "repeat", "hidden")

_WHAT = {
    "type": "string",
    "enum": [ERRAND, PLAN_ITEM],
    "description": "`errand`: the id is of Errands; `plan_item`: of the plan.",
}


async def _found(call: "Call", arguments: Arguments) -> Result:
    what = str(arguments["what"])
    if what not in _SHOWS:
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "what"})
    if what == PLAN_ITEM:
        await call.check_plan_item(arguments["id"])
    operation, name = _SHOWS[what]
    return await call.request(operation, {name: arguments["id"]})


def _seen(found: dict[str, Any]) -> dict[str, Any]:
    return {
        **{name: found[name] for name in _SEEN if name in found},
        "steps": [step.get("text", step.get("title")) for step in found["steps"]],
    }


async def _friend(call: "Call", username: object) -> dict[str, Any] | None:
    name = str(username).strip().removeprefix("@").lower()
    async for one in call.every("list_plan_people"):
        if one["username"].lower() == name:
            person: dict[str, Any] = one
            return person
    return None


async def _ask_to_give(call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    found = await _found(call, arguments)
    if found.is_error:
        return found
    if arguments["friend"] is None:
        return None
    friend = await _friend(call, arguments["friend"])
    if friend is None:
        return refused(404, "person_not_found", "No such friend. `friends` has their usernames.")
    return {
        "given": False,
        "to": {"name": friend["display_name"], "username": friend["username"]},
        "they_will_see": _seen(found.data),
    }


async def _give(call: "Call", arguments: Arguments) -> Result:
    friend = None
    if arguments["friend"] is not None:
        friend = await _friend(call, arguments["friend"])
        if friend is None:
            return refused(404, "person_not_found", "No such friend any more.")
    person_id = None if friend is None else friend["user_id"]
    if arguments["what"] == ERRAND:
        operation, sent = "update_errand", {"errand_id": arguments["id"], "person_id": person_id}
    else:
        operation, sent = "update_plan_item", {"item_id": arguments["id"], "assignee_id": person_id}
    return await call.request(operation, sent, None if friend is None else "give_to_friend")


async def _ask_to_answer(call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    found = await _found(call, arguments)
    if found.is_error:
        return found
    if not isinstance(arguments["take"], bool):
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "take"})
    if "note" in arguments and arguments["what"] == ERRAND:
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "note"})
    owner = found.data.get("owner")
    if owner is None:
        return refused(409, "not_given", "It is the member's own: no friend has given it to them.")
    return {
        "answered": False,
        "answer": "take it" if arguments["take"] else "give it back",
        **({"note": arguments["note"]} if "note" in arguments else {}),
        "from": owner["display_name"],
        "what": _seen(found.data),
    }


async def _answer(call: "Call", arguments: Arguments) -> Result:
    take = bool(arguments["take"])
    if arguments["what"] == ERRAND:
        operation = "accept_errand" if take else "decline_errand"
        return await call.request(operation, {"errand_id": arguments["id"]})
    sent = {"item_id": arguments["id"], "take": take, "note": arguments.get("note", "")}
    return await call.request("answer_plan_item", sent)


# What a friend reads in an errand or a thing of the plan they already have. Its day is not here:
# moving it is an ordinary change.
_READ_BY_THEM = ("title", "notes", "note", "steps")


async def ask_when_with_a_friend(
    call: "Call", arguments: Arguments
) -> dict[str, Any] | Result | None:
    """Something a friend already has is changed: they read the new words, and by a rule of
    repeating they get all those to come. So it is asked about as giving is."""
    operation, name = _SHOWS[ERRAND if "errand_id" in arguments else PLAN_ITEM]
    found = await call.request(operation, {name: arguments.get(name, "")})
    if found.is_error:
        return found
    friend = found.data.get("person") or found.data.get("assignee")
    changes = {one: arguments[one] for one in _READ_BY_THEM if one in arguments}
    is_for_more = bool(arguments.get("repeat") or arguments.get("for_series"))
    if friend is None or not (changes or is_for_more):
        return None
    return {
        "changed": False,
        "with_friend": friend["display_name"],
        "they_will_see": changes,
        **({"means": "Those to come will go to this friend, too."} if is_for_more else {}),
    }


async def check_answered(call: "Call", arguments: Arguments) -> None:
    """What a friend has given is taken first and done then: marking it would be an answer, and
    an answer waits for the member's yes."""
    if arguments.get("action") == "reopen":
        return
    operation, name = _SHOWS[ERRAND if "errand_id" in arguments else PLAN_ITEM]
    found = await call.raw(operation, {name: arguments.get(name, "")})
    if found.is_error or found.data["owner"] is None:
        return
    is_taken = found.data.get("accepted") or found.data.get("handover") == PlanHandover.TAKEN
    if not is_taken:
        meaning = "A friend has given it, and the member has not answered yet: `answer_friend`."
        raise StoppedError(refused(409, "not_answered", meaning))


FRIENDS: tuple[Tool, ...] = (
    over("friends", "list_plan_people", "Friends something can be given to, by their usernames."),
    Tool(
        "give_to_friend",
        "Give an errand or a thing of the plan to a friend. `friend: null` takes it back.",
        schema=takes(
            ("what", "id", "friend"),
            what=_WHAT,
            id={"type": "string"},
            friend={
                "anyOf": [{"type": "string"}, {"type": "null"}],
                "description": "Their username from `friends`.",
            },
        ),
        asks=_ask_to_give,
        run=_give,
    ),
    Tool(
        "answer_friend",
        "Answer a friend who has given something to the member: take it, or give it back.",
        schema=takes(
            ("what", "id", "take"),
            what=_WHAT,
            id={"type": "string"},
            take={"type": "boolean"},
            note=text("Why not, for the friend. Only with `plan_item`."),
        ),
        asks=_ask_to_answer,
        run=_answer,
    ),
)
