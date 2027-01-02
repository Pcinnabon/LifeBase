"""What of an answer of the API an assistant may see. Every answer to a tool goes through
here, by the section of its operation, so no tool can forget it.

- The terms of TMDB forbid its data to AI applications. An entry of a watchlist that came from
  TMDB keeps only what members wrote themselves: its status, dates, note, labels, their mark.
- The plan of the day holds things of every section. One of a section the member has not opened
  is only taken time; a title of a watchlist is there without its name.
- Addresses of pictures are of no use to an assistant.
"""

from collections.abc import Callable, Collection
from typing import Any

from app.models import AssistantPermission
from app.services.planner.contract import CHAIN

Permissions = Collection[AssistantPermission]

PICTURES = frozenset({"avatar_url", "default_avatar", "photo_url", "recent_posters"})

# Of an item whose section is closed: that the time is taken, and how to speak of it.
_TAKEN = ("id", "kind", "status", "day", "start", "start_at", "duration_min")
CLOSED = "section_not_open"
FROM_TMDB = "title_from_tmdb"
WATCHLIST = "watchlist"

# What a member has written or chosen in an entry, whatever it is linked to.
_OWN = (
    "id",
    "watchlist_id",
    "status",
    "status_changed_at",
    "note",
    "watched_on",
    "season",
    "episode",
    "labels",
    "my_rating",
    "created_at",
)


def _each(data: Any, change: Callable[[dict[str, Any]], dict[str, Any] | None]) -> Any:
    """The data with every record in it changed; null leaves it as it is and looks inside."""
    if isinstance(data, list):
        return [_each(one, change) for one in data]
    if not isinstance(data, dict):
        return data
    changed = change(data)
    if changed is not None:
        return changed
    return {name: _each(value, change) for name, value in data.items()}


def _plan(data: Any, given: Permissions) -> Any:
    def shown(one: dict[str, Any]) -> dict[str, Any] | None:
        if "fits_title" in one:
            # Free time: what fits there may be anything, `get_plan_item` tells what.
            return {name: value for name, value in one.items() if name != "fits_title"}
        source = one.get("source_section")
        if source is None:
            return None
        if AssistantPermission(f"{source}:read") not in given:
            return {**{name: one[name] for name in _TAKEN if name in one}, "hidden": CLOSED}
        # A thing a chain of the member has added under the section has a name of their own.
        if source == WATCHLIST and not str(one.get("source_ref") or "").startswith(CHAIN):
            kept = {name: value for name, value in one.items() if name not in ("title", "link")}
            return {**kept, "steps": _each(one.get("steps", []), shown), "hidden": FROM_TMDB}
        return {
            name: _each(value, shown) if name == "steps" else value for name, value in one.items()
        }

    return _each(data, shown)


def _watchlist(data: Any, _given: Permissions) -> Any:
    def shown(one: dict[str, Any]) -> dict[str, Any] | None:
        if "tmdb_id" not in one:
            return None
        own = {name: one[name] for name in _OWN}
        is_linked = one["tmdb_id"] is not None
        if not is_linked or one["title_edited"]:
            own["title"] = one["title"]
        else:
            own["hidden"] = FROM_TMDB
        if not is_linked:
            own["kind"] = one["kind"]
        return own

    return _each(data, shown)


_BY_SECTION: dict[str, Callable[[Any, Permissions], Any]] = {
    "plan": _plan,
    WATCHLIST: _watchlist,
}


def for_assistant(section: str, data: Any, given: Permissions) -> Any:
    def bare(one: dict[str, Any]) -> dict[str, Any] | None:
        if not PICTURES & one.keys():
            return None
        return {name: _each(value, bare) for name, value in one.items() if name not in PICTURES}

    change = _BY_SECTION.get(section)
    return _each(data if change is None else change(data, given), bare)
