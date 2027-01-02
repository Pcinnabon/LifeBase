"""What of an answer of the API an assistant may see. Every answer to a tool goes through
here, by the section of its operation, so no tool can forget it.

- The terms of TMDB forbid its data to AI applications. An entry of a watchlist that came from
  TMDB keeps only what members wrote themselves: its status, dates, note, labels, their mark.
- The plan of the day holds things of every section. One of a section the member has switched
  off is only taken time; a title of a watchlist is there without its name.
- A bar code at home may be named by a receipt, and receipts belong to Expenses.
- Addresses of pictures are of no use to an assistant, and an email is never told to one.
"""

from collections.abc import Callable
from typing import Any

from app.models import Section
from app.services.assistants.access import PLAN
from app.services.planner.contract import CHAIN

NEVER = frozenset({"avatar_url", "default_avatar", "photo_url", "recent_posters", "email"})

# Of an item whose section is off: that the time is taken, and how to speak of it.
_TAKEN = ("id", "kind", "status", "day", "start", "start_at", "duration_min")
CLOSED = "section_off"
FROM_TMDB = "title_from_tmdb"
WATCHLIST, STORAGE = Section.WATCHLIST.value, Section.STORAGE.value

# What members have written or chosen in an entry, whatever it is linked to.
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
    "average_rating",
    "ratings",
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


def without(names: frozenset[str], data: Any) -> Any:
    """The data without these fields, at any depth."""
    if isinstance(data, list):
        return [without(names, one) for one in data]
    if not isinstance(data, dict):
        return data
    return {name: without(names, value) for name, value in data.items() if name not in names}


def _plan(data: Any, opened: frozenset[str]) -> Any:
    def shown(one: dict[str, Any]) -> dict[str, Any] | None:
        if "fits_title" in one:
            # Free time: what fits there may be anything, `get_plan_item` tells what.
            return {name: value for name, value in one.items() if name != "fits_title"}
        if "after_section" in one and not {one["after_section"], one["section"]} <= opened:
            # A pair one after another, with a side in a section that is off.
            return {"id": one["id"], "hidden": CLOSED}
        source = one.get("source_section")
        if source is None:
            return None
        if source not in opened:
            return {**{name: one[name] for name in _TAKEN if name in one}, "hidden": CLOSED}
        # A thing a chain of the member has added under the section has a name of their own.
        if source == WATCHLIST and not str(one.get("source_ref") or "").startswith(CHAIN):
            kept = {name: value for name, value in one.items() if name not in ("title", "link")}
            return {**kept, "steps": _each(one.get("steps", []), shown), "hidden": FROM_TMDB}
        return {
            name: _each(value, shown) if name == "steps" else value for name, value in one.items()
        }

    return _each(data, shown)


def _watchlist(data: Any, _opened: frozenset[str]) -> Any:
    def shown(one: dict[str, Any]) -> dict[str, Any] | None:
        if "tmdb_id" not in one:
            return None
        own = {name: one[name] for name in _OWN}
        is_linked = one["tmdb_id"] is not None
        # An entry TMDB has dropped is linked no more, but keeps the name it had there; by its
        # original name it can be told from one written by hand.
        is_named_there = is_linked or one["original_title"] is not None
        if one["title_edited"] or not is_named_there:
            own["title"] = one["title"]
        else:
            own["hidden"] = FROM_TMDB
        if not is_linked:
            own["kind"] = one["kind"]
        return own

    return _each(data, shown)


def _storage(data: Any, opened: frozenset[str]) -> Any:
    def shown(one: dict[str, Any]) -> dict[str, Any] | None:
        is_scanned = "received_on" in one and "name" in one
        return {**one, "name": None} if is_scanned and Section.EXPENSES not in opened else None

    return _each(data, shown)


_BY_AREA: dict[str, Callable[[Any, frozenset[str]], Any]] = {
    PLAN: _plan,
    WATCHLIST: _watchlist,
    STORAGE: _storage,
}


def for_assistant(area: str, data: Any, opened: frozenset[str]) -> Any:
    def bare(one: dict[str, Any]) -> dict[str, Any] | None:
        if not NEVER & one.keys():
            return None
        return {name: _each(value, bare) for name, value in one.items() if name not in NEVER}

    change = _BY_AREA.get(area)
    return _each(data if change is None else change(data, opened), bare)
