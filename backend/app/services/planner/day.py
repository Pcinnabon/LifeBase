"""A day of the plan as the member sees it: what stands at its hour, what has none, the
free time between, and what needs an answer. Functions do not commit."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta
from enum import StrEnum

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.models import User
from app.models.common import utc_now
from app.models.planner import (
    MINUTES_IN_DAY,
    PlanHandover,
    PlanImportance,
    PlanItem,
    PlanKind,
    PlanSettings,
    PlanStatus,
    PlanWindow,
)
from app.services.planner.ahead import items_ahead
from app.services.planner.arrange import (
    MIN_GAP,
    Candidate,
    Placement,
    Span,
    arrange,
    free_spans,
    slot_for,
)
from app.services.planner.clock import day_bounds, local
from app.services.planner.items import (
    DayFixedError,
    done_by,
    list_someday,
    place_item,
)
from app.services.planner.preferences import get_settings_of
from app.services.planner.sections import sync_sections

# How far the calendar may be read at once: a month with the days around it.
MAX_CALENDAR_DAYS = 42
MAX_CALENDAR_ITEMS = 1000
# Questions about past items shown at once.
MAX_QUESTIONS = 20
# How many items without a day are tried for a free hour.
SOMEDAY_TRIED = 50
# From "some day" only what is due soon or important is put into a day by itself.
SOON_DAYS = 2


class NoFreeTimeError(Exception):
    """Nothing is left today for an item of this length."""


class PastDayError(Exception):
    """A day that is over cannot be arranged."""


class LongPeriodError(Exception):
    """The calendar is read for at most MAX_CALENDAR_DAYS days."""


class PostponeTo(StrEnum):
    LATER = "later"
    TOMORROW = "tomorrow"
    SOMEDAY = "someday"


@dataclass(frozen=True)
class Gap:
    """Free time, and what fits into it."""

    start: int
    end: int
    fits: PlanItem | None
    fits_at: int | None


@dataclass(frozen=True)
class DayPlan:
    day: date
    today: date
    # Minutes from midnight now; None on another day.
    now: int | None
    settings: PlanSettings
    timed: list[PlanItem]
    untimed: list[PlanItem]
    # The next times of what repeats; no items of the plan yet.
    ahead: list[PlanItem]
    gaps: list[Gap]
    questions: list[PlanItem]
    handed: list[PlanItem]


def items_between(session: Session, user: User, first: date, last: date) -> list[PlanItem]:
    """What the member does on these days, by the hour, then what has none."""
    opens, closes = day_bounds(user, first, last)
    return list(
        session.scalars(
            select(PlanItem)
            .where(
                done_by(user),
                PlanItem.status != PlanStatus.REMOVED,
                or_(
                    and_(PlanItem.start_at >= opens, PlanItem.start_at < closes),
                    and_(PlanItem.start_at.is_(None), PlanItem.day >= first, PlanItem.day <= last),
                ),
            )
            .order_by(PlanItem.start_at.asc().nulls_last(), PlanItem.created_at, PlanItem.id)
            .limit(MAX_CALENDAR_ITEMS)
        ).all()
    )


def _length(item: PlanItem) -> int:
    return 0 if item.kind is PlanKind.REMINDER else item.duration_min


def _span(user: User, item: PlanItem) -> Span:
    assert item.start_at is not None
    start = local(user, item.start_at)[1]
    return Span(start, min(start + _length(item), MINUTES_IN_DAY), item.place)


def _busy(user: User, items: Sequence[PlanItem], skip: uuid.UUID | None = None) -> list[Span]:
    return [
        _span(user, item)
        for item in items
        if item.start_at is not None
        and item.status is PlanStatus.PLANNED
        and item.id != skip
        and item.kind is not PlanKind.REMINDER
    ]


def _candidate(item: PlanItem, day: date, today: bool = True) -> Candidate:
    return Candidate(
        id=item.id,
        duration=item.duration_min,
        window=item.window,
        importance=item.importance,
        place=item.place,
        due_in=None if item.due_day is None else max((item.due_day - day).days, 0),
        today=today,
    )


def _hours(settings: PlanSettings, day: date, today: date, now: int) -> tuple[int, int] | None:
    """The part of the usual hours of a day that can still be planned."""
    if day < today:
        return None
    first = max(settings.day_start, now) if day == today else settings.day_start
    return (first, settings.day_end) if first < settings.day_end else None


def _ranges(settings: PlanSettings, day: date, today: date, now: int) -> list[tuple[int, int]]:
    """Where to look for room, one after another: the usual hours, the late evening, and
    any hour at all. The usual hours are a wish, not a border."""
    if day < today:
        return []
    first = now if day == today else 0
    late = max(settings.day_start, first)
    usual = _hours(settings, day, today, now)
    return [
        *([usual] if usual else []),
        *([(late, MINUTES_IN_DAY)] if late < MINUTES_IN_DAY else []),
        *([(first, MINUTES_IN_DAY)] if first < late else []),
    ]


def _questions(session: Session, user: User, today: date, now: datetime) -> list[PlanItem]:
    """What should be over and is not marked. A past day of a section that plans its days
    itself (workouts) is asked about there."""
    rows = session.scalars(
        select(PlanItem)
        .where(
            done_by(user),
            PlanItem.status == PlanStatus.PLANNED,
            PlanItem.kind != PlanKind.WORK,
            or_(
                PlanItem.start_at < now,
                and_(PlanItem.start_at.is_(None), PlanItem.day < today),
            ),
            or_(PlanItem.fixed_day.is_(False), PlanItem.day >= today),
        )
        .order_by(func.coalesce(PlanItem.start_at, PlanItem.created_at).desc(), PlanItem.id)
        .limit(MAX_QUESTIONS)
    )
    return [
        item
        for item in rows
        if item.start_at is None or item.start_at + timedelta(minutes=_length(item)) <= now
    ]


def read_day(session: Session, user: User, day: date | None) -> DayPlan:
    now = utc_now()
    today, minute = local(user, now)
    day = day or today
    settings = get_settings_of(session, user)
    sync_sections(session, user, day, day)
    items = items_between(session, user, day, day)
    ahead = items_ahead(session, user, day, day)
    timed = [item for item in items if item.start_at is not None]
    untimed = [item for item in items if item.start_at is None]
    return DayPlan(
        day=day,
        today=today,
        now=minute if day == today else None,
        settings=settings,
        timed=timed,
        untimed=untimed,
        ahead=ahead,
        gaps=_gaps(session, user, settings, day, today, minute, items, _busy(user, ahead)),
        questions=_questions(session, user, today, now) if day == today else [],
        handed=_handed(session, user, day),
    )


def _handed(session: Session, user: User, day: date) -> list[PlanItem]:
    """The member's items another person does that day."""
    return list(
        session.scalars(
            select(PlanItem)
            .where(
                PlanItem.user_id == user.id,
                PlanItem.assignee_id.is_not(None),
                PlanItem.handover != PlanHandover.DECLINED,
                PlanItem.status != PlanStatus.REMOVED,
                PlanItem.day == day,
            )
            .order_by(PlanItem.created_at, PlanItem.id)
            .limit(MAX_QUESTIONS)
        ).all()
    )


def _gaps(
    session: Session,
    user: User,
    settings: PlanSettings,
    day: date,
    today: date,
    now: int,
    items: Sequence[PlanItem],
    taken: Sequence[Span],
) -> list[Gap]:
    hours = _hours(settings, day, today, now)
    if hours is None:
        return []
    busy = [*_busy(user, items), *taken]
    waiting = [
        item for item in items if item.start_at is None and item.status is PlanStatus.PLANNED
    ]
    waiting += list_someday(session, user, limit=SOMEDAY_TRIED, offset=0)[0]
    # Only the owner may place an item.
    waiting = [item for item in waiting if item.user_id == user.id]
    gaps = []
    for span in free_spans(busy, *hours):
        if span.end - span.start < MIN_GAP:
            continue
        found: tuple[PlanItem, int] | None = None
        for item in waiting:
            at = slot_for(_candidate(item, day), busy, span.start, span.end)
            if at is not None:
                found = (item, at)
                waiting.remove(item)
                break
        gaps.append(Gap(span.start, span.end, *(found or (None, None))))
    return gaps


@dataclass(frozen=True)
class CalendarDay:
    items: list[PlanItem]
    ahead: list[PlanItem]


@dataclass(frozen=True)
class Draft:
    placed: list[tuple[PlanItem, int]]
    left: list[PlanItem]


def draft_day(session: Session, user: User, day: date) -> Draft:
    """Where the items without an hour would stand. Changes nothing: the member accepts
    the draft with `apply_draft`."""
    today, now = local(user, utc_now())
    settings = get_settings_of(session, user)
    if day < today:
        raise PastDayError
    sync_sections(session, user, day, day)
    items = items_between(session, user, day, day)
    waiting = [
        item for item in items if item.start_at is None and item.status is PlanStatus.PLANNED
    ]
    soon = [
        item
        for item in list_someday(session, user, limit=SOMEDAY_TRIED, offset=0)[0]
        # Only the owner may place an item.
        if item.user_id == user.id
        and (
            item.importance is PlanImportance.HIGH
            or (item.due_day is not None and (item.due_day - day).days <= SOON_DAYS)
        )
    ]
    by_id = {item.id: item for item in [*waiting, *soon] if item.user_id == user.id}
    candidates = [_candidate(item, day) for item in waiting if item.id in by_id]
    candidates += [_candidate(item, day, today=False) for item in soon]
    placed: list[Placement] = []
    left = list(by_id)
    busy = _busy(user, [*items, *items_ahead(session, user, day, day)])
    for hours in _ranges(settings, day, today, now):
        rest = [one for one in candidates if one.id in left]
        found, left = arrange(rest, busy, *hours)
        placed += found
        by_candidate = {one.id: one for one in rest}
        for one in found:
            what = by_candidate[one.id]
            busy.append(Span(one.start, one.start + what.duration, what.place))
    placed.sort(key=lambda one: one.start)
    return Draft(
        placed=[(by_id[one.id], one.start) for one in placed],
        left=[by_id[item_id] for item_id in left],
    )


def postpone(session: Session, user: User, item: PlanItem, to: PostponeTo) -> None:
    today, now = local(user, utc_now())
    if to is PostponeTo.SOMEDAY:
        place_item(session, user, item, None, None)
        return
    if to is PostponeTo.TOMORROW:
        minute = None if item.start_at is None else local(user, item.start_at)[1]
        place_item(session, user, item, today + timedelta(days=1), minute)
        return
    if item.fixed_day and item.day != today:
        raise DayFixedError
    settings = get_settings_of(session, user)
    sync_sections(session, user, today, today)
    items = items_between(session, user, today, today)
    busy = _busy(user, items, skip=item.id)
    # Its part of the day may be over: any hour will do.
    one = _candidate(item, today)
    anytime = replace(one, window=PlanWindow.ANY)
    free = next(
        (
            start
            for hours in _ranges(settings, today, today, now)
            for start in (slot_for(one, busy, *hours), slot_for(anytime, busy, *hours))
            if start is not None
        ),
        None,
    )
    if free is None:
        raise NoFreeTimeError
    place_item(session, user, item, today, free)


def read_calendar(
    session: Session, user: User, first: date, last: date
) -> tuple[date, PlanSettings, dict[date, CalendarDay]]:
    if last < first or (last - first).days >= MAX_CALENDAR_DAYS:
        raise LongPeriodError
    sync_sections(session, user, first, last)
    days = {
        first + timedelta(days=index): CalendarDay([], [])
        for index in range((last - first).days + 1)
    }
    for item in items_between(session, user, first, last):
        day = item.day if item.start_at is None else local(user, item.start_at)[0]
        if day in days:
            days[day].items.append(item)
    for item in items_ahead(session, user, first, last):
        assert item.day is not None
        days[item.day].ahead.append(item)
    return local(user, utc_now())[0], get_settings_of(session, user), days
