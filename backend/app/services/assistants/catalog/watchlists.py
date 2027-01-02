"""The tools of Watchlists.

Most titles come from TMDB, whose terms forbid its data to AI applications. So an assistant
never reads a name, a year, a genre or a poster that came from there, and never asks TMDB. It
sends the member's own words; the server looks for them in the member's watchlists and says only
how many entries it has found and what members wrote in them (`answers.py`).
"""

from typing import TYPE_CHECKING, Any

from app.models import Section, TitleKind, TitleStatus
from app.services.assistants.tool import Arguments, Result, Tool, either, over, takes, text

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

# One letter would find everything and say nothing.
MIN_WORDS = 2

_STATUS = {"type": "string", "enum": list(TitleStatus)}
_SHARED: dict[str, dict[str, Any]] = {
    "status": {**_STATUS, "description": "`want`, `now` (watching), `pause`, `done` (watched)."},
    "note": text("For everybody in the watchlist."),
    "watched_on": text("The day it was watched; today when it becomes `done` without one."),
    "season": {"type": "integer", "minimum": 1},
    "episode": {"type": "integer", "minimum": 1},
    "label_ids": {"type": "array", "items": {"type": "string"}},
}
_RATING = {
    "anyOf": [{"type": "integer", "minimum": 1, "maximum": 10}, {"type": "null"}],
    "description": "The member's own mark, 1 to 10; null takes it back.",
}


async def _find(call: "Call", arguments: Arguments) -> Result:
    words = arguments.get("words")
    if words is not None and len(str(words).strip()) < MIN_WORDS:
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "words"})
    sent = {name: one for name, one in arguments.items() if name != "words"}
    if words is not None:
        sent["q"] = str(words)
    return await call.request("list_titles", sent)


async def _rated(call: "Call", title_id: str, arguments: Arguments) -> Result | None:
    """Set or take back the mark, when one was sent."""
    if "my_rating" not in arguments:
        return None
    if arguments["my_rating"] is None:
        done = await call.request("remove_title_rating", {"title_id": title_id})
        return done if done.is_error else None
    return await call.request(
        "rate_title", {"title_id": title_id, "rating": arguments["my_rating"]}
    )


async def _add(call: "Call", arguments: Arguments) -> Result:
    watchlist_id = arguments["watchlist_id"]
    if not arguments.get("even_so"):
        found = await call.request(
            "list_titles",
            {"watchlist_id": watchlist_id, "q": arguments["title"], "limit": 5},
        )
        if found.is_error:
            return found
        if found.data["total"]:
            return Result(
                200,
                {
                    "added": False,
                    "here_already": found.data["total"],
                    "entries": found.data["items"],
                    "next": "The words fit what is in the watchlist. Ask the member whether it is "
                    "the same one; if not, call again with `even_so: true`.",
                },
            )
    apart = ("my_rating", "even_so")
    sent = {name: one for name, one in arguments.items() if name not in apart}
    made = await call.request("create_title", sent)
    if made.is_error:
        return made
    rated = await _rated(call, made.data["id"], arguments)
    if rated is not None and rated.is_error:
        return Result(200, {"added": True, "entry": made.data, "mark_not_saved": rated.data})
    return Result(200, {"added": True, "entry": made.data if rated is None else rated.data})


async def _change(call: "Call", arguments: Arguments) -> Result:
    title_id = str(arguments["title_id"])
    sent = {name: one for name, one in arguments.items() if name != "my_rating"}
    if len(sent) > 1:
        changed = await call.request("update_title", sent)
        if changed.is_error:
            return changed
    rated = await _rated(call, title_id, arguments)
    if rated is not None and rated.is_error:
        return rated
    return await call.request("get_title", {"title_id": title_id})


WATCHLISTS: tuple[Tool, ...] = (
    over(
        "watchlists",
        "list_watchlists",
        "The member's watchlists: how many people are in each and how many entries by status.",
    ),
    over(
        "watchlists_people",
        "list_watchlist_members",
        "Who is in a watchlist.",
    ),
    over("watchlists_labels", "list_watchlist_labels", "Labels of one watchlist."),
    Tool(
        "watchlists_find",
        "Entries of one watchlist by the member's own `words` or by `status`, with what members "
        "wrote in them: notes, and the mark of everybody (`ratings`, by the ids of "
        "`watchlists_people`). An entry with `hidden` has a name that may not be told to you: "
        "speak of it by the member's words, and of several by their dates and notes.",
        reads=True,
        schema=takes(
            ("watchlist_id",),
            watchlist_id={"type": "string"},
            words=text("A part of the name, as the member says it."),
            status={"type": "array", "items": _STATUS, "description": "Any of these."},
            label_id={"type": "string"},
            not_rated_by_me={"type": "boolean"},
            limit={"type": "integer", "minimum": 1, "maximum": 100},
            offset={"type": "integer", "minimum": 0},
        ),
        run=_find,
    ),
    Tool(
        "watchlists_add_entry",
        "Add a movie or a series by the member's words, without a poster. Nothing is added when "
        "the words fit an entry that is there: the answer says so. Take the name from the member "
        "and never add a year or a description of your own.",
        schema=takes(
            ("watchlist_id", "title", "kind"),
            watchlist_id={"type": "string"},
            title=text("As the member says it."),
            kind={"type": "string", "enum": list(TitleKind)},
            **_SHARED,
            my_rating=_RATING,
            even_so={"type": "boolean", "description": "Add it though the words fit another."},
        ),
        run=_add,
    ),
    Tool(
        "watchlists_change_entry",
        "Mark an entry watched, put it on pause, write a note, set the season and episode, the "
        "labels or the member's own mark. Find it with `watchlists_find` first.",
        schema=takes(("title_id",), title_id={"type": "string"}, **_SHARED, my_rating=_RATING),
        run=_change,
    ),
    over(
        "watchlists_plan_entry",
        "plan_title",
        "Put an entry into the plan of a day, at an hour or without one.",
        needs=(Section.WATCHLIST,),
    ),
    either(
        "watchlists_save",
        {"create": "create_watchlist", "rename": "update_watchlist"},
        "Make a new watchlist of the member's own, or rename one (by `watchlist_id`) for everybody "
        "who is in it.",
    ),
    either(
        "watchlists_save_label",
        {"add": "create_watchlist_label", "change": "update_label"},
        "Add a label to a watchlist, or rename one or change its colour (by `label_id`).",
    ),
)
