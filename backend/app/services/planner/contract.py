"""What the plan and the other sections say to each other.

A section publishes a record (`publish`), takes it back (`withdraw`), says that it is done
(`finish`) or offers one (`suggest`). The plan answers through the section's `SectionLink`:
the item was done, skipped or moved, and the section decides what that means for its own
record. Neither side touches the other's tables.

A section names its record with `ref`, unique in the section for the member: publishing the
same name again updates the item. Functions do not commit; every query filters by the
member.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import User
from app.models.common import utc_now
from app.models.planner import (
    PLAN_NOTE_MAX_LENGTH,
    PLAN_TITLE_MAX_LENGTH,
    PlanAuthor,
    PlanCompletion,
    PlanImportance,
    PlanItem,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanStatus,
    PlanSuggestion,
    PlanWindow,
    SuggestionStatus,
)
from app.services.planner.clock import local


@dataclass(frozen=True)
class Entry:
    """A section's record as the plan shows it."""

    title: str
    kind: PlanKind = PlanKind.TASK
    # The member's local date; None for "some day".
    day: date | None = None
    # With an hour: `day` then follows from it.
    start_at: datetime | None = None
    duration_min: int = 30
    note: str = ""
    window: PlanWindow = PlanWindow.ANY
    importance: PlanImportance = PlanImportance.NORMAL
    place: PlanPlace = PlanPlace.ANY
    due_day: date | None = None
    # The section plans its days itself: the plan may only choose the hour.
    fixed_day: bool = False
    completion: PlanCompletion = PlanCompletion.PLAN
    link: str | None = None
    parent_id: uuid.UUID | None = None
    created_by: PlanAuthor = PlanAuthor.SECTION


class SectionLink:
    """How a section hears about its items. The base does nothing: enough for a section
    whose records are only a line in the plan."""

    def sync(self, session: Session, user: User, first: date, last: date) -> None:
        """Bring the items of these days in line with the section. Called before the plan
        is read, so a section needs no job of its own."""

    # `user` is whoever did it: the owner, `item.owner`, or the friend it was handed to. What
    # changed is in `item` already.

    def on_done(self, session: Session, user: User, item: PlanItem) -> None:
        """Marked done."""

    def on_undone(self, session: Session, user: User, item: PlanItem) -> None:
        """The mark was a mistake."""

    def on_skip(self, session: Session, user: User, item: PlanItem) -> None:
        """Not this time. The series, if there is one, is the section's business."""

    def on_unskipped(self, session: Session, user: User, item: PlanItem) -> None:
        """This time after all."""

    def on_move(self, session: Session, user: User, item: PlanItem) -> None:
        """A new day or hour."""

    def on_change(
        self, session: Session, user: User, item: PlanItem, changes: dict[str, Any]
    ) -> None:
        """New values of these fields."""

    def on_give(self, session: Session, user: User, item: PlanItem) -> None:
        """Handed to a friend, or taken back."""

    def on_answer(self, session: Session, user: User, item: PlanItem, take: bool) -> None:
        """The friend takes it, or gives it back."""

    def on_remove(self, session: Session, user: User, item: PlanItem) -> bool:
        """Taken off the plan. True: the record is deleted with it."""
        return False


def find(session: Session, user: User, section: PlanSource, ref: str) -> PlanItem | None:
    return session.scalars(
        select(PlanItem).where(
            PlanItem.user_id == user.id,
            PlanItem.source_section == section,
            PlanItem.source_ref == ref,
        )
    ).one_or_none()


def publish(session: Session, user: User, section: PlanSource, ref: str, entry: Entry) -> PlanItem:
    """Put a record into the plan or update its item. The time the member chose stays, and
    an item that is done, skipped or taken off does not come back."""
    item = find(session, user, section, ref)
    if item is None:
        item = PlanItem(
            user_id=user.id, source_section=section, source_ref=ref, created_by=entry.created_by
        )
        item.steps = []
        session.add(item)
    elif item.status is not PlanStatus.PLANNED:
        return item
    values = {
        "title": entry.title[:PLAN_TITLE_MAX_LENGTH],
        "kind": entry.kind,
        "note": entry.note[:PLAN_NOTE_MAX_LENGTH],
        "duration_min": entry.duration_min,
        "window": entry.window,
        "importance": entry.importance,
        "place": entry.place,
        "due_day": entry.due_day,
        "fixed_day": entry.fixed_day,
        "completion": entry.completion,
        "link": entry.link,
        "parent_id": entry.parent_id,
    }
    if not item.placed:
        values["start_at"] = entry.start_at
        values["day"] = local(user, entry.start_at)[0] if entry.start_at else entry.day
    for name, value in values.items():
        # Only real changes: `updated_at` is what clients sync by.
        if getattr(item, name) != value:
            setattr(item, name, value)
    session.flush()
    return item


def withdraw(session: Session, user: User, section: PlanSource, ref: str) -> None:
    """The record is gone from its section. What was done stays in the plan's past."""
    item = find(session, user, section, ref)
    if item is not None and item.status is not PlanStatus.DONE:
        session.delete(item)
        session.flush()


def finish(
    session: Session, user: User, section: PlanSource, ref: str, at: datetime | None = None
) -> None:
    """The section saw it done by itself: the receipt is there, the workout is logged."""
    item = find(session, user, section, ref)
    if item is not None and item.status is PlanStatus.PLANNED:
        item.status = PlanStatus.DONE
        item.done_at = at or utc_now()
        session.flush()


def suggest(
    session: Session,
    user: User,
    section: PlanSource,
    ref: str,
    entry: Entry,
    expires_at: datetime | None = None,
) -> PlanSuggestion:
    """Offer a record without putting it into the plan. The member's answer stands: the
    same offer does not come twice."""
    row = session.scalars(
        select(PlanSuggestion).where(
            PlanSuggestion.user_id == user.id,
            PlanSuggestion.source_section == section,
            PlanSuggestion.source_ref == ref,
        )
    ).one_or_none()
    if row is None:
        row = PlanSuggestion(user_id=user.id, source_section=section, source_ref=ref)
        session.add(row)
    elif row.status is not SuggestionStatus.WAITING:
        return row
    row.kind = entry.kind
    row.title = entry.title[:PLAN_TITLE_MAX_LENGTH]
    row.note = entry.note[:PLAN_NOTE_MAX_LENGTH]
    row.start_at = entry.start_at
    row.day = local(user, entry.start_at)[0] if entry.start_at else entry.day
    row.duration_min = entry.duration_min
    row.place = entry.place
    row.link = entry.link
    row.expires_at = expires_at
    session.flush()
    return row
