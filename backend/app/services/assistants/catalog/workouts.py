"""The tools of Workouts."""

import hashlib
import json
from typing import TYPE_CHECKING, Any

from app.models import AssistantPermission
from app.services.assistants.tool import CONFIRM, Arguments, Result, Tool, either, over, takes

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

# The moment a change was made on a device without a network: an assistant has no such thing.
ON_DEVICE = frozenset({"made_at"})
WHOLE = "The whole program, in the format of `workouts_program_rules`."


def _in_short(document: Any) -> dict[str, Any]:
    """A program as a member recognizes it: its workouts and their exercises by name."""
    return {
        "name": document.get("name"),
        "total_workouts": document.get("total_workouts"),
        "workouts": [
            {
                "name": workout.get("name"),
                "exercises": [
                    exercise.get("name")
                    for stage in (workout.get("variants") or [{}])[0].get("stages", [])
                    for exercise in stage.get("exercises", [])
                ],
                "variants": len(workout.get("variants") or []),
            }
            for workout in document.get("workouts", [])
        ],
    }


async def _replace(call: "Call", arguments: Arguments) -> Result:
    program_id, given = str(arguments["program_id"]), arguments["document"]
    checked = await call.request("check_program", {"text": given})
    if checked.is_error or checked.data.get("document") is None:
        return Result(422, checked.data)
    program = await call.request("get_program", {"program_id": program_id})
    if program.is_error:
        return program
    sent = {name: one for name, one in arguments.items() if name != "confirm"}
    sent["document"] = checked.data["document"]
    shown = {
        "changed": False,
        "now": _in_short(program.data["document"]),
        "new": _in_short(sent["document"]),
        "starts_over": bool(sent.get("starts_over")),
    }
    # The code is for the whole new program, and only its names are shown.
    whole = hashlib.sha256(json.dumps(sent, sort_keys=True).encode()).hexdigest()
    if question := call.question(f"program:{whole}", arguments.get("confirm"), shown):
        return question
    return await call.request("update_program", sent)


WORKOUTS: tuple[Tool, ...] = (
    over(
        "workouts_today",
        "get_workouts_today",
        "Today of every active program: the workout whose turn it is with its exercises, whether "
        "today is one of its days, the next day, the streak.",
    ),
    over("workouts_programs", "list_programs", "The member's programs, active and archived."),
    over(
        "workouts_program",
        "get_program",
        "One program whole: its exercises (`document`), days of the week and what comes next.",
    ),
    over(
        "workouts_log",
        "list_workout_sessions",
        "Logged workouts with every set, the newest first. Filter by program and days.",
    ),
    over("workouts_session", "get_workout_session", "One logged workout."),
    over(
        "workouts_calendar",
        "get_workout_calendar",
        "The days of a period: done, missed with the reason, planned.",
    ),
    over(
        "workouts_stats",
        "get_workout_stats",
        "Statistics of a period: workouts, completion, sets, missed days, the streak.",
    ),
    over(
        "workouts_program_rules",
        "get_program_request",
        "How to talk a new program over with the member, and the format of a program. Read it "
        "before you make one. Send the program to `workouts_start_program`, not to the member.",
    ),
    over(
        "workouts_program_results",
        "get_program_update_request",
        "A program with the member's results in it, and how to change it by them. Read it before "
        "you change one. Send the program to `workouts_replace_program`, not to the member.",
    ),
    over(
        "workouts_check_program",
        "check_program",
        "Look through a program you have made, without storing it: every mistake at once, each "
        "with its place, or `document`, ready to start.",
    ),
    over(
        "workouts_start_program",
        "start_program",
        "Start training by a new program, next to the active ones, on the `weekdays` the member "
        "chose. Only after they have agreed to the program.",
        in_words={"document": WHOLE},
    ),
    Tool(
        "workouts_replace_program",
        "Put a changed program in place of an active one, from today or `start_date`. The past "
        "stays as it was. The first call changes nothing: it shows both in short and gives "
        "`confirm`. Call again with `confirm` only after the member says yes.",
        permissions=(AssistantPermission.WORKOUTS_WRITE,),
        schema=takes(
            ("program_id", "document"),
            program_id={"type": "string"},
            document={"type": "object", "description": WHOLE},
            start_date={"type": "string", "description": "Today or later; by default today."},
            starts_over={
                "type": "boolean",
                "description": "Count the workouts from the first one again.",
            },
            confirm=CONFIRM,
        ),
        run=_replace,
    ),
    over(
        "workouts_change_days",
        "update_program",
        "Move an active program to other days of the week, or to another first day.",
        hides=frozenset({"document"}),
    ),
    either(
        "workouts_program_status",
        {"archive": "archive_program", "restore": "restore_program", "keep": "keep_program"},
        "`archive`: stop training by a program, its statistics stay. `restore`: back from the "
        "archive, on the same or other days. `keep`: after a break, go on without making it "
        "easier.",
    ),
    over(
        "workouts_log_workout",
        "start_workout",
        "Start the workout whose turn it is, or log one that took place: with a past `day` it is "
        "saved as done with every set.",
        hides=ON_DEVICE,
        new_id=True,
    ),
    over(
        "workouts_tick_sets",
        "mark_workout_sets",
        "Tick sets of an open workout off, or untick them, by their places in `workout`.",
        hides=ON_DEVICE,
    ),
    over(
        "workouts_change_workout",
        "update_workout_session",
        "Finish a workout (`finished: true`), open the latest one again, write a note, or take "
        "another variant.",
        hides=ON_DEVICE,
    ),
    over(
        "workouts_missed_days",
        "mark_missed_days",
        "Say why the days of a period were missed, `skipped_unable` or `skipped_unwilling`, or "
        "clear the reason with null. Ask the member for it, never guess.",
    ),
)
