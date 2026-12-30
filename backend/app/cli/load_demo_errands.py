"""Fill the section Personal of a local account with made-up errands.

Run from the repository root (see scripts/load_demo_errands.py):
    python scripts/load_demo_errands.py you@example.test [another@example.test]
With a second account the two become friends and have something to do for each other.
Refuses to run with APP_ENV=production and in an account that already has errands.
"""

import argparse
import json
import sys
from collections.abc import Callable, Sequence
from datetime import timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings, get_settings
from app.core.db import get_session_factory
from app.models import Errand, ErrandLabelIcon, ErrandStatus, User
from app.models.user import normalize_email
from app.schemas.errands import ErrandCreate, ErrandTemplateContent, ErrandTemplateSave
from app.services.errands.errands import close, create
from app.services.errands.labels import create_label
from app.services.errands.templates import create_template
from app.services.friends import ask
from app.services.local_dates import user_today
from app.services.users import get_user_by_email

SEED_FILE = REPO_ROOT / "seed" / "errands" / "demo.json"
# Far above what the file has.
ROOM = 1000


def fill(session: Session, user: User, data: dict[str, Any], other: User | None = None) -> int:
    """Everything goes the way of a real request. Returns how many errands were added."""
    if other is not None:
        for one, two in ((user, other), (other, user)):
            ask(session, one, two.id, max_friends=ROOM, max_repeats=ROOM)
    today = user_today(user)
    labels = {
        one["key"]: create_label(
            session,
            user,
            one["name"],
            ErrandLabelIcon(one["icon"]),
            max_labels=ROOM,
        ).id
        for one in data["labels"]
    }

    def add(raw: dict[str, Any]) -> Errand:
        fields = {key: value for key, value in raw.items() if key not in ("in_days", "friend")}
        fields["label_ids"] = [labels[key] for key in fields.pop("labels", [])]
        if raw.get("friend") and other is not None:
            fields["person_id"] = other.id
        if "in_days" in raw:
            fields["date"] = today + timedelta(days=raw["in_days"])
        return create(session, user, ErrandCreate(**fields), max_open=ROOM)

    added = 0
    for one in data["history"]:
        errand = add({"title": one["title"], "labels": one["labels"]})
        close(session, user, errand.id, ErrandStatus.DONE)
        assert errand.closed_at is not None
        errand.closed_at -= timedelta(days=one["days_ago"])
        added += 1
    for one in data["errands"]:
        add(one)
        added += 1
    for one in data["from_friend"] if other is not None else ():
        assert other is not None
        create(
            session,
            other,
            ErrandCreate(title=one["title"], person_id=user.id),
            max_open=ROOM,
        )
        added += 1
    for one in data["templates"]:
        content = {**one["content"], "label_ids": [labels[key] for key in one["labels"]]}
        create_template(
            session,
            user,
            ErrandTemplateSave(
                name=one["name"],
                content=ErrandTemplateContent(**content),
            ),
            max_templates=ROOM,
        )
    return added


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
    settings: Settings | None = None,
    seed_file: Path = SEED_FILE,
) -> int:
    parser = argparse.ArgumentParser(
        prog="load_demo_errands", description="Made-up errands (local only)."
    )
    parser.add_argument("email", help="your own local account")
    parser.add_argument("other", nargs="?", help="a second local account, to be friends with")
    args = parser.parse_args(argv)
    if (settings or get_settings()).app_env == "production":
        print("Error: demo data is never loaded with APP_ENV=production.", file=sys.stderr)
        return 1
    data = json.loads(seed_file.read_text(encoding="utf-8"))
    make_session = session_factory or get_session_factory()
    with make_session() as session:
        people = [
            get_user_by_email(session, normalize_email(email))
            for email in (args.email, args.other)
            if email is not None
        ]
        user, other = people[0], people[1] if len(people) > 1 else None
        if user is None or (args.other is not None and other is None):
            print("Error: no local user with this email; sign in first.", file=sys.stderr)
            return 1
        mine = select(Errand.id).where(Errand.owner_user_id == user.id).limit(1)
        if session.scalar(mine) is not None:
            print("Error: this account already has errands.", file=sys.stderr)
            return 1
        added = fill(session, user, data, other)
        session.commit()
    print(f"Added {added} errands.")
    return 0
