"""Items of the plan: reading, adding, changing, marking. An item is reached by its owner
and by the person it was handed to, who may only mark it. Functions do not commit."""

import uuid
from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.models import User
from app.models.common import utc_now
from app.models.planner import (
    PlanAuthor,
    PlanCompletion,
    PlanHandover,
    PlanImportance,
    PlanItem,
    PlanSource,
    PlanStatus,
    PlanSuggestion,
    SuggestionStatus,
)
from app.services.planner.clock import local, moment
from app.services.planner.contract import Entry, publish
from app.services.planner.people import give
from app.services.planner.preferences import start_chains, undo_chains
from app.services.planner.sections import link_of

# What the plan may change in an item of any section; the rest belongs to the section.
PLAN_FIELDS = frozenset(
    {"window", "importance", "place", "duration_min", "due_day", "due_before_min"}
)
OWN_FIELDS = frozenset({"title", "note", "kind"})


class ItemLimitError(Exception):
    """The member has as many open items as the settings allow."""


class FieldNotEditableError(Exception):
    """The title, the note or the kind of another section's item."""


class DayFixedError(Exception):
    """The section plans the day of this item itself."""


class DoneInSectionError(Exception):
    """This item is marked done in its section."""


class NotOwnerError(Exception):
    """The person an item was handed to may only mark it."""


class StepOfStepError(Exception):
    """A step cannot have steps of its own."""


def done_by(user: User) -> ColumnElement[bool]:
    """A condition: this member does it (their own, or handed to them)."""
    return or_(
        and_(
            PlanItem.user_id == user.id,
            or_(PlanItem.assignee_id.is_(None), PlanItem.handover == PlanHandover.DECLINED),
        ),
        and_(PlanItem.assignee_id == user.id, PlanItem.handover != PlanHandover.DECLINED),
    )


def get_item(session: Session, user: User, item_id: uuid.UUID) -> PlanItem | None:
    return session.scalars(
        select(PlanItem).where(
            PlanItem.id == item_id,
            PlanItem.status != PlanStatus.REMOVED,
            or_(PlanItem.user_id == user.id, done_by(user)),
        )
    ).one_or_none()


def _check_owner(user: User, item: PlanItem) -> None:
    if item.user_id != user.id:
        raise NotOwnerError


def add_item(
    session: Session,
    user: User,
    values: dict[str, Any],
    *,
    day: date | None,
    start: int | None,
    parent: PlanItem | None,
    assignee_id: uuid.UUID | None,
    max_items: int,
) -> PlanItem:
    """An errand the member wrote down in the plan. It belongs to Errands, like every item
    without another section."""
    open_items = session.scalar(
        select(func.count())
        .select_from(PlanItem)
        .where(PlanItem.user_id == user.id, PlanItem.status == PlanStatus.PLANNED)
    )
    if (open_items or 0) >= max_items:
        raise ItemLimitError
    due_before = values.pop("due_before_min", None)
    if parent is not None:
        _check_owner(user, parent)
        if parent.parent_id is not None:
            raise StepOfStepError
        # A step belongs to the day of what it is for.
        day = day or parent.day
    item = publish(
        session,
        user,
        PlanSource.ERRANDS,
        str(uuid.uuid4()),
        Entry(
            **values,
            day=day,
            start_at=None if day is None or start is None else moment(user, day, start),
            parent_id=parent.id if parent else None,
            created_by=PlanAuthor.MEMBER,
        ),
    )
    item.placed = True
    item.due_before_min = due_before if parent else None
    if assignee_id is not None:
        give(session, user, item, assignee_id)
    session.flush()
    if parent is not None:
        session.refresh(parent)
    session.refresh(item)
    return item


def change_item(session: Session, user: User, item: PlanItem, changes: dict[str, Any]) -> None:
    """Change the fields given; `day` and `start` go through `place_item`."""
    _check_owner(user, item)
    if OWN_FIELDS & changes.keys() and item.source_section is not PlanSource.ERRANDS:
        raise FieldNotEditableError
    for name, value in changes.items():
        setattr(item, name, value)
    session.flush()


def place_item(
    session: Session, user: User, item: PlanItem, day: date | None, start: int | None
) -> None:
    """Give an item a day and an hour (or neither). The section hears about it."""
    _check_owner(user, item)
    if item.fixed_day and day != item.day:
        raise DayFixedError
    start_at = None if day is None or start is None else moment(user, day, start)
    if (item.day, item.start_at) == (day, start_at):
        return
    # The steps go to the day of what they are for; those with an hour of their own stay.
    for step in item.steps:
        if step.status is PlanStatus.PLANNED and step.start_at is None and step.day == item.day:
            step.day = day
    item.day = day
    item.start_at = start_at
    item.placed = True
    link_of(item).on_move(session, item.owner, item)
    session.flush()


def finish_item(session: Session, user: User, item: PlanItem) -> list[PlanItem]:
    """Mark it done. Returns what the member's chains put into the plan after it."""
    if item.status is PlanStatus.DONE:
        return []
    if item.completion is PlanCompletion.SECTION:
        raise DoneInSectionError
    item.status = PlanStatus.DONE
    item.done_at = utc_now()
    if item.assignee_id == user.id and item.handover is PlanHandover.GIVEN:
        item.handover = PlanHandover.TAKEN
    link_of(item).on_done(session, item.owner, item)
    session.flush()
    # Whoever went shopping has the receipts.
    return start_chains(session, user, item)


def reopen_item(session: Session, user: User, item: PlanItem) -> None:
    """Take back a mark: done or skipped."""
    if item.completion is PlanCompletion.SECTION and item.status is PlanStatus.DONE:
        raise DoneInSectionError
    if item.status is PlanStatus.DONE:
        link_of(item).on_undone(session, item.owner, item)
        undo_chains(session, user, item)
    item.status = PlanStatus.PLANNED
    item.done_at = None
    session.flush()


def skip_item(session: Session, user: User, item: PlanItem) -> None:
    _check_owner(user, item)
    if item.status is not PlanStatus.PLANNED:
        return
    item.status = PlanStatus.SKIPPED
    link_of(item).on_skip(session, item.owner, item)
    session.flush()


def remove_item(session: Session, user: User, item: PlanItem) -> None:
    """Take it off the plan. An errand written here is deleted; the record of another
    section stays there and is not published here again."""
    _check_owner(user, item)
    if item.source_section is PlanSource.ERRANDS and item.created_by is PlanAuthor.MEMBER:
        session.delete(item)
    else:
        item.status = PlanStatus.REMOVED
    session.flush()


def answer_item(
    session: Session, user: User, item: PlanItem, *, take: bool, note: str = ""
) -> None:
    """The person an item was handed to takes it or gives it back with a word."""
    if item.assignee_id != user.id:
        raise NotOwnerError
    item.handover = PlanHandover.TAKEN if take else PlanHandover.DECLINED
    item.handover_note = "" if take else note
    session.flush()


def list_someday(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[PlanItem], int]:
    """Items without a day: important first, then those due sooner, then the oldest."""
    condition = and_(done_by(user), PlanItem.status == PlanStatus.PLANNED, PlanItem.day.is_(None))
    rank = case(
        (PlanItem.importance == PlanImportance.HIGH, 0),
        (PlanItem.importance == PlanImportance.NORMAL, 1),
        else_=2,
    )
    rows = session.scalars(
        select(PlanItem)
        .where(condition)
        .order_by(rank, PlanItem.due_day.asc().nulls_last(), PlanItem.created_at, PlanItem.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = session.scalar(select(func.count()).select_from(PlanItem).where(condition)) or 0
    return list(rows), total


# ---- Suggestions ----


def list_suggestions(session: Session, user: User, limit: int = 20) -> list[PlanSuggestion]:
    return list(
        session.scalars(
            select(PlanSuggestion)
            .where(
                PlanSuggestion.user_id == user.id,
                PlanSuggestion.status == SuggestionStatus.WAITING,
                or_(PlanSuggestion.expires_at.is_(None), PlanSuggestion.expires_at > utc_now()),
            )
            .order_by(PlanSuggestion.created_at, PlanSuggestion.id)
            .limit(limit)
        ).all()
    )


def get_suggestion(session: Session, user: User, suggestion_id: uuid.UUID) -> PlanSuggestion | None:
    return session.scalars(
        select(PlanSuggestion).where(
            PlanSuggestion.id == suggestion_id,
            PlanSuggestion.user_id == user.id,
            PlanSuggestion.status == SuggestionStatus.WAITING,
        )
    ).one_or_none()


def accept_suggestion(
    session: Session,
    user: User,
    suggestion: PlanSuggestion,
    day: date | None = None,
    start: int | None = None,
) -> PlanItem:
    """Put it into the plan, at its own time or at the one the member chose."""
    suggestion.status = SuggestionStatus.ACCEPTED
    start_at = suggestion.start_at
    if day is not None:
        start_at = None if start is None else moment(user, day, start)
    item = publish(
        session,
        user,
        suggestion.source_section,
        suggestion.source_ref,
        Entry(
            title=suggestion.title,
            note=suggestion.note,
            kind=suggestion.kind,
            day=day or suggestion.day,
            start_at=start_at,
            duration_min=suggestion.duration_min,
            place=suggestion.place,
            link=suggestion.link,
        ),
    )
    item.placed = True
    session.flush()
    return item


def due_of(item: PlanItem, viewer: User) -> tuple[date | None, int | None]:
    """Until when: the day, and the minute of it for a step due before its parent starts."""
    parent = item.parent
    if item.due_before_min is not None and parent is not None:
        if parent.start_at is None:
            return parent.day, None
        day, minute = local(viewer, parent.start_at)
        minute -= item.due_before_min
        return (day, max(minute, 0))
    return item.due_day, None
