"""Fill a local member's plan of the day with made-up items from seed/planner/demo.json.

Run from the repository root (see scripts/load_demo_planner.py):
    python scripts/load_demo_planner.py tester@example.test
They are errands, written down in the plan. Storage, Expenses, Health and Workouts bring
their own items from what is in them. Local only: it refuses to
run with APP_ENV=production.
"""

import argparse
import json
import sys
import uuid
from collections.abc import Callable, Sequence
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings, get_settings
from app.core.db import get_session_factory
from app.models import Errand, PlanItem, User
from app.models.planner import (
    PlanImportance,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanWindow,
)
from app.models.user import normalize_email
from app.services.friends import befriend
from app.services.local_dates import user_today
from app.services.planner.clock import minutes_of, moment
from app.services.planner.contract import Entry, suggest
from app.services.planner.errands import ERRANDS
from app.services.planner.preferences import get_settings_of
from app.services.users import get_user_by_email

SEED_FILE = REPO_ROOT / "seed" / "planner" / "demo.json"


class DemoDataError(Exception):
    """A reason the command refuses to run, shown without a traceback."""


def _offer(user: User, today: date, spec: dict[str, Any]) -> Entry:
    day = today + timedelta(days=spec["day"])
    return Entry(
        title=spec["title"],
        note=spec["note"],
        kind=PlanKind(spec["kind"]),
        day=day,
        start_at=moment(user, day, minutes_of(spec["start"])),
        duration_min=spec["minutes"],
        place=PlanPlace(spec["place"]),
    )


def _errand(
    session: Session,
    user: User,
    spec: dict[str, Any],
    errand_id: uuid.UUID,
    parent: PlanItem | None,
    person: User,
) -> PlanItem:
    today = user_today(user)
    due = spec.get("due")
    item = ERRANDS.add(
        session,
        user,
        {
            "title": spec["title"],
            "note": spec.get("note", ""),
            "kind": PlanKind(spec.get("kind", "task")),
            "duration_min": spec.get("minutes", 30),
            "window": PlanWindow(spec.get("window", "any")),
            "importance": PlanImportance(spec.get("importance", "normal")),
            "place": PlanPlace(spec.get("place", "any")),
            "due_day": None if due is None else today + timedelta(days=due),
        },
        day=None if spec.get("day") is None else today + timedelta(days=spec["day"]),
        start=minutes_of(spec["start"]) if "start" in spec else None,
        person_id=person.id if spec.get("handed") else None,
        errand_id=errand_id,
    )
    item.parent_id = None if parent is None else parent.id
    item.due_before_min = spec.get("due_before")
    if spec.get("done"):
        ERRANDS.on_done(session, user, item)
    return item


def _person(session: Session, user: User, spec: dict[str, Any]) -> User:
    """A made-up friend."""
    email = normalize_email(spec["email"])
    person = get_user_by_email(session, email)
    if person is None:
        person = User(
            email=email,
            display_name=spec["display_name"],
            username=spec["username"],
            locale=user.locale,
        )
        session.add(person)
        session.flush()
        befriend(session, user.id, person)
    return person


def fill(session: Session, user: User, data: dict[str, Any]) -> int:
    """Write down the errands around the member's today. Returns how many there are."""
    ids = [uuid.uuid5(user.id, f"demo:{index}") for index in range(len(data["items"]))]
    if session.get(Errand, ids[0]) is not None:
        raise DemoDataError("The demo plan is already loaded.")
    get_settings_of(session, user)
    person = _person(session, user, data["person"])
    by_name: dict[str, PlanItem] = {}
    for index, spec in enumerate(data["items"]):
        parent = by_name.get(spec.get("step_of", ""))
        item = _errand(session, user, spec, ids[index], parent, person)
        by_name[spec.get("name", str(index))] = item
    for index, spec in enumerate(data["suggestions"]):
        suggest(
            session,
            user,
            PlanSource(spec["section"]),
            f"demo:{index}",
            _offer(user, user_today(user), spec),
        )
    session.flush()
    return len(data["items"])


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
    settings: Settings | None = None,
) -> int:
    parser = argparse.ArgumentParser(
        prog="load_demo_planner", description="Fill a local member's plan with made-up items."
    )
    parser.add_argument("email", help="the email of a member of the local database")
    args = parser.parse_args(argv)
    settings = settings or get_settings()
    if settings.app_env == "production":
        print("Error: demo data never goes to the server.", file=sys.stderr)
        return 1
    data = json.loads(Path(SEED_FILE).read_text(encoding="utf-8"))
    with (session_factory or get_session_factory())() as session:
        user = get_user_by_email(session, normalize_email(args.email))
        if user is None:
            print(f"Error: no local user with the email {args.email}.", file=sys.stderr)
            return 1
        try:
            count = fill(session, user, data)
        except DemoDataError as error:
            print(f"Error: {error}", file=sys.stderr)
            return 1
        session.commit()
    print(f"Added {count} items to the plan.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
