"""The few things of the profile an assistant may do: sections on and off, settings of reminders,
a letter to the people who run the server. The rest of the profile is closed."""

from typing import TYPE_CHECKING, Any

from app.models import Section
from app.services.assistants.tool import Arguments, Result, Tool, either, over, takes
from app.services.reminders.service import ReminderNotFoundError, find_kind

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


def _sections(call: "Call") -> list[str]:
    return [one.value for one in Section if one in call.open]


async def _ask_to_switch(call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    section, on = arguments["section"], arguments["on"]
    if str(section) not in {*Section} or not isinstance(on, bool):
        wrong = "section" if isinstance(on, bool) else "on"
        return Result(422, {"error": {"code": "validation_error"}, "wrong": wrong})
    now = _sections(call)
    if (section in now) == on:
        return Result(200, {"changed": False, "section": section, "on": on})
    return {
        "changed": False,
        "section": section,
        "switch": "on" if on else "off",
        "on_now": now,
        "means": (
            "It comes to the menu of the member, and you can work in it."
            if on
            else "It leaves the menu, the plan and the reminders, and is closed to you. What the "
            "member keeps in it stays."
        )
        + " If they have just agreed to exactly this, that is their yes: do not ask again.",
    }


async def _switch(call: "Call", arguments: Arguments) -> Result:
    section, on = str(arguments["section"]), bool(arguments["on"])
    wanted = [one.value for one in Section if (on if one == section else one in call.open)]
    done = await call.request(
        "update_current_user",
        {"enabled_sections": wanted},
        "switch_section_on" if on else "switch_section_off",
    )
    # The answer of the API is the whole profile, which is not for an assistant.
    return done if done.is_error else Result(200, {"changed": True, "on_now": wanted})


async def _ask_to_send(_call: "Call", arguments: Arguments) -> dict[str, Any] | Result | None:
    return {
        "sent": False,
        "kind": arguments.get("kind"),
        "text": arguments.get("text"),
        "means": "It goes to the people who run this LifeBase, with the member's name. It cannot "
        "be taken back.",
    }


async def _may_change_reminder(call: "Call", arguments: Arguments) -> None:
    try:
        call.check_open(find_kind(str(arguments.get("kind"))).section)
    except ReminderNotFoundError:
        return  # The API says so.


ABOUT_KINDS = "By `kind`, as `reminders` names it."

MEMBER: tuple[Tool, ...] = (
    Tool(
        "switch_section",
        "Switch a section of LifeBase on or off for the member. Call it before you ask them: the "
        "first call changes nothing.",
        schema=takes(
            ("section", "on"),
            section={"type": "string", "enum": [one.value for one in Section]},
            on={"type": "boolean"},
        ),
        asks=_ask_to_switch,
        run=_switch,
    ),
    over("reminders", "list_reminders", "Every kind of reminder with its settings."),
    either(
        "reminders_change",
        {"change": "update_reminder", "reset": "reset_reminder"},
        "Switch a kind of reminder on or off, or change when it comes and how important it is; "
        f"`reset` brings its usual settings back. {ABOUT_KINDS}",
        before=_may_change_reminder,
    ),
    over(
        "send_feedback",
        "send_feedback",
        "Tell the people who run this LifeBase about a problem or an idea, in the member's words. "
        "Only when the member wants to write to them.",
        hides=frozenset({"photos", "app_version", "device"}),
        asks=_ask_to_send,
    ),
)
