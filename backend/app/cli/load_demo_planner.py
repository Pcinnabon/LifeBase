"""Fill a local member's plan of the day with made-up items from seed/planner/demo.json.

Run from the repository root (see scripts/load_demo_planner.py):
    python scripts/load_demo_planner.py tester@example.test
Items of the sections that are not a part of this version yet (expenses, storage, errands)
come through the same contract the real ones will use. Local only: it refuses to run with
APP_ENV=production.
"""

import argparse
import json
import sys
from collections.abc import Callable, Sequence
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings, get_settings
from app.core.db import get_session_factory
from app.models import PlanItem, PlanPerson, Section, User
from app.models.common import utc_now
from app.models.planner import (
    PlanImportance,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanStatus,
    PlanWindow,
)
from app.models.user import normalize_email
from app.services.local_dates import user_today
from app.services.planner.clock import minutes_of, moment
from app.services.planner.contract import Entry, find, publish, suggest
from app.services.planner.people import give
from app.services.planner.preferences import get_settings_of
from app.services.profile import open_section
from app.services.users import get_user_by_email

SEED_FILE = REPO_ROOT / "seed" / "planner" / "demo.json"


class DemoDataError(Exception):
    """A reason the command refuses to run, shown without a traceback."""


def _entry(user: User, today: date, spec: dict[str, Any], parent: PlanItem | None) -> Entry:
    day = None if spec.get("day") is None else today + timedelta(days=spec["day"])
    start = spec.get("start")
    due = spec.get("due")
    return Entry(
        title=spec["title"],
        note=spec.get("note", ""),
        kind=PlanKind(spec.get("kind", "task")),
        day=day,
        start_at=None if day is None or start is None else moment(user, day, minutes_of(start)),
        duration_min=spec.get("minutes", 30),
        window=PlanWindow(spec.get("window", "any")),
        importance=PlanImportance(spec.get("importance", "normal")),
        place=PlanPlace(spec.get("place", "any")),
        due_day=None if due is None else today + timedelta(days=due),
        parent_id=None if parent is None else parent.id,
    )


def _person(session: Session, user: User, spec: dict[str, Any]) -> User:
    """A made-up member of the household who agreed to exchange items."""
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
    session.add(PlanPerson(user_id=user.id, person_id=person.id, accepted_at=utc_now()))
    session.flush()
    return person


def fill(session: Session, user: User, data: dict[str, Any]) -> int:
    """Publish the demo items around the member's today. Returns how many there are."""
    today = user_today(user)
    first = data["items"][0]
    if find(session, user, PlanSource(first["section"]), "demo:0") is not None:
        raise DemoDataError("The demo plan is already loaded.")
    open_section(session, user, Section.PLANNER)
    get_settings_of(session, user)
    person = _person(session, user, data["person"])
    by_ref: dict[str, PlanItem] = {}
    for index, spec in enumerate(data["items"]):
        ref = f"demo:{index}"
        parent = by_ref.get(spec.get("step_of", ""))
        entry = _entry(user, today, spec, parent)
        item = publish(session, user, PlanSource(spec["section"]), ref, entry)
        item.due_before_min = spec.get("due_before")
        if spec.get("handed"):
            give(session, user, item, person.id)
        if spec.get("done"):
            item.status = PlanStatus.DONE
            item.done_at = item.start_at or utc_now()
        by_ref[spec.get("name", ref)] = item
    for index, spec in enumerate(data["suggestions"]):
        suggest(
            session,
            user,
            PlanSource(spec["section"]),
            f"demo:{index}",
            _entry(user, today, spec, None),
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
