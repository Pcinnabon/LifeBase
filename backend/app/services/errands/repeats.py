"""What repeats: a series and the one open errand it keeps.

The next errand of a series appears when the open one is closed, and by a schedule also when
its own day comes: the one left undone is closed as missed then. So a cleaning missed five
times is one errand, not five, and the meters of a new month are asked for anyway.

What only takes up its hours (work, a lesson) is never left undone: it ends by itself.
"""

import uuid
from collections.abc import Iterator, Sequence
from datetime import date, datetime, time, timedelta
from itertools import islice, takewhile

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import (
    Errand,
    ErrandLabel,
    ErrandLabelLink,
    ErrandOrigin,
    ErrandSeries,
    ErrandStatus,
    ErrandStep,
    User,
)
from app.models.common import utc_now
from app.schemas.errands import (
    ErrandRepeat,
    RepeatUnit,
    SeriesContent,
    length_of,
    stored,
)
from app.schemas.errors import ErrorCode
from app.services.errands.access import can_be_given_to, visible
from app.services.errands.errors import ErrandError
from app.services.errands.recurrence import (
    Rule,
    Unit,
    first_on,
    from_text,
    next_after,
    to_text,
)
from app.services.local_dates import user_today, zone_of

_UNITS = {
    RepeatUnit.DAY: Unit.DAY,
    RepeatUnit.WEEK: Unit.WEEK,
    RepeatUnit.MONTH: Unit.MONTH,
    RepeatUnit.YEAR: Unit.YEAR,
}


# ---- The rule ----


def rule_of(repeat: ErrandRepeat, day: date) -> Rule | None:
    """The rule in full: what was left out follows the day. Null for "after it was done"."""
    if repeat.unit is RepeatUnit.AFTER_DONE:
        return None
    unit = _UNITS[repeat.unit]
    if unit is Unit.WEEK:
        weekdays = tuple(sorted(set(repeat.weekdays))) or (day.isoweekday(),)
        return Rule(unit, repeat.every, weekdays=weekdays)
    if unit is Unit.MONTH and repeat.week is not None:
        return Rule(unit, repeat.every, weekdays=tuple(repeat.weekdays), week=repeat.week)
    if unit is Unit.MONTH:
        return Rule(unit, repeat.every, month_day=repeat.month_day or day.day)
    if unit is Unit.YEAR:
        return Rule(
            unit,
            repeat.every,
            month_day=repeat.month_day or day.day,
            month=repeat.month or day.month,
        )
    return Rule(unit, repeat.every)


def repeat_of(series: ErrandSeries) -> ErrandRepeat:
    if series.rrule is None:
        return ErrandRepeat(
            unit=RepeatUnit.AFTER_DONE, every=series.after_days or 1, until=series.until
        )
    rule = from_text(series.rrule)
    unit = next(code for code, value in _UNITS.items() if value is rule.unit)
    return ErrandRepeat(
        unit=unit,
        every=rule.every,
        weekdays=list(rule.weekdays),
        month_day=rule.month_day,
        week=rule.week,
        month=rule.month,
        until=series.until,
    )


def first_day(repeat: ErrandRepeat, wanted: date) -> date:
    """The first errand comes on the first day of the rule from the wanted one on."""
    rule = rule_of(repeat, wanted)
    day = wanted if rule is None else first_on(rule, wanted, wanted)
    if day is None or (repeat.until is not None and day > repeat.until):
        raise ErrandError(ErrorCode.ERRAND_REPEAT_INVALID)
    return day


def set_rule(series: ErrandSeries, repeat: ErrandRepeat, day: date) -> None:
    rule = rule_of(repeat, day)
    series.rrule = None if rule is None else to_text(rule)
    series.after_days = repeat.every if rule is None else None
    series.starts_on = day
    series.until = repeat.until


def _dates(series: ErrandSeries, after: date) -> Iterator[date]:
    """The days to come by the schedule; there are none to name after "it was done"."""
    if series.rrule is None:
        return
    rule = from_text(series.rrule)
    day = next_after(rule, series.starts_on, after)
    while day is not None and (series.until is None or day <= series.until):
        yield day
        day = next_after(rule, series.starts_on, day)


def next_dates(series: ErrandSeries, after: date, count: int) -> list[date]:
    return list(islice(_dates(series, after), count))


def dates_between(series: ErrandSeries, after: date, last: date) -> list[date]:
    """The days after one and up to another, that one included."""
    return list(takewhile(lambda day: day <= last, _dates(series, after)))


# ---- The errands of a series ----


def moment(user: User, day: date | None, clock: str | None) -> datetime | None:
    """A time on the member's clock as a moment."""
    if day is None or clock is None:
        return None
    hours, minutes = clock.split(":")
    return datetime.combine(day, time(int(hours), int(minutes)), tzinfo=zone_of(user))


def minutes_of(clock: str | None, end: str | None) -> int | None:
    """How long it takes; None when nobody has said until what time."""
    return None if clock is None or end is None else length_of(clock, end)


def end_of(user: User, errand: Errand) -> str | None:
    """Until what time, on the member's clock. Moved late, it ends with the day."""
    if errand.at is None or errand.duration_min is None:
        return None
    here = errand.at.astimezone(zone_of(user))
    minutes = here.hour * 60 + here.minute + errand.duration_min
    return "00:00" if minutes >= 24 * 60 else f"{minutes // 60:02}:{minutes % 60:02}"


def add_steps(session: Session, errand: Errand, texts: Sequence[str]) -> None:
    session.add_all(
        ErrandStep(errand_id=errand.id, position=position, text=text)
        for position, text in enumerate(texts)
    )


def _create_errand(session: Session, series: ErrandSeries, day: date, before: Errand) -> Errand:
    """The next errand by what the series keeps. People and labels that are gone since are
    left out."""
    content = SeriesContent.model_validate(series.content)
    owner = session.get_one(User, series.owner_user_id)
    person_id = content.person_id
    if person_id is not None and not can_be_given_to(session, owner.id, person_id):
        person_id = None
    errand = Errand(
        id=uuid.uuid4(),
        owner_user_id=owner.id,
        assignee_user_id=person_id,
        # Whoever said "I will" to the series does not have to say it every week.
        accepted=person_id is not None and person_id == before.assignee_user_id and before.accepted,
        title=content.title,
        notes=content.notes,
        importance=content.importance,
        status=ErrandStatus.OPEN,
        on_date=day,
        at=moment(owner, day, content.time),
        duration_min=minutes_of(content.time, content.end),
        busy=content.busy,
        deadline=content.deadline,
        series_id=series.id,
        occurs_on=day,
        origin=ErrandOrigin.USER,
    )
    session.add(errand)
    session.flush()
    add_steps(session, errand, content.steps)
    labels = session.scalars(
        select(ErrandLabel.id).where(
            ErrandLabel.owner_user_id == owner.id, ErrandLabel.id.in_(content.label_ids)
        )
    )
    session.add_all(ErrandLabelLink(errand_id=errand.id, label_id=one) for one in labels)
    session.flush()
    return errand


def open_errand(session: Session, series_id: uuid.UUID) -> Errand | None:
    return session.scalars(
        select(Errand).where(Errand.series_id == series_id, Errand.status == ErrandStatus.OPEN)
    ).first()


def advance(session: Session, errand: Errand) -> Errand | None:
    """The errand of a series is closed: the next one, unless the series is over. The days
    are those of its owner, whoever has closed it."""
    if errand.series_id is None or errand.occurs_on is None:
        return None
    series = session.get_one(ErrandSeries, errand.series_id)
    today = user_today(session.get_one(User, series.owner_user_id))
    day: date | None
    if series.rrule is None:
        day = today + timedelta(days=series.after_days or 1)
    else:
        # Done late: a day that has passed meanwhile is not asked for again.
        latest = max(errand.occurs_on, today - timedelta(days=1))
        day = next_after(from_text(series.rrule), series.starts_on, latest)
    if day is None or (series.until is not None and day > series.until):
        return None
    return _create_errand(session, series, day, errand)


def came_since(series: ErrandSeries, errand: Errand, today: date) -> date | None:
    """The latest day of the schedule that has come after the day of this errand."""
    if series.rrule is None or errand.occurs_on is None:
        return None
    rule = from_text(series.rrule)
    latest: date | None = None
    day = next_after(rule, series.starts_on, errand.occurs_on)
    while day is not None and day <= today:
        latest = day
        day = next_after(rule, series.starts_on, day)
    if latest is not None and series.until is not None and latest > series.until:
        return None
    return latest


def roll(session: Session, user: User) -> bool:
    """Bring the series the member sees up to today, each by the calendar of its owner.
    Called before anything is shown, so no job has to run at midnight. Returns whether
    something changed."""
    changed = _end_busy(session, user)
    late = session.execute(
        select(Errand, ErrandSeries, User)
        .join(ErrandSeries, ErrandSeries.id == Errand.series_id)
        .join(User, User.id == Errand.owner_user_id)
        .where(
            Errand.status == ErrandStatus.OPEN,
            # The day of an owner in another part of the world is up to two days ahead.
            Errand.on_date < user_today(user) + timedelta(days=2),
            ErrandSeries.rrule.is_not(None),
            visible(user),
        )
    ).all()
    for errand, series, owner in late:
        today = user_today(owner)
        if errand.on_date is None or errand.on_date >= today:
            continue
        latest = came_since(series, errand, today)
        if latest is None:
            continue
        errand.status = ErrandStatus.MISSED
        errand.closed_at = utc_now()
        _create_errand(session, series, latest, errand)
        changed = True
    return changed


def _end_busy(session: Session, user: User) -> bool:
    """Close what only takes up its hours once they are over. In a series the next one comes,
    which may be over by now as well."""
    now = utc_now()
    started = session.scalars(
        select(Errand).where(
            Errand.status == ErrandStatus.OPEN,
            Errand.busy.is_(True),
            Errand.at < now,
            visible(user),
        )
    ).all()
    changed = False
    for one in started:
        errand: Errand | None = one
        while errand is not None and errand.busy and errand.at is not None:
            ends = errand.at + timedelta(minutes=errand.duration_min or 0)
            if ends > now:
                break
            errand.status = ErrandStatus.DONE
            errand.closed_at = ends
            if not errand.accepted:
                # A friend who never agreed has nothing of it left.
                errand.assignee_user_id = None
            session.flush()
            errand = advance(session, errand)
            changed = True
    return changed


# ---- Making, changing and ending a series ----


def content_of(
    session: Session, user: User, errand: Errand, label_ids: Sequence[uuid.UUID]
) -> SeriesContent:
    steps = session.scalars(
        select(ErrandStep.text)
        .where(ErrandStep.errand_id == errand.id)
        .order_by(ErrandStep.position)
    )
    return SeriesContent(
        title=errand.title,
        notes=errand.notes,
        importance=errand.importance,
        time=clock_of(user, errand.at),
        end=end_of(user, errand),
        busy=errand.busy,
        deadline=errand.deadline,
        label_ids=list(label_ids),
        steps=list(steps),
        person_id=errand.assignee_user_id,
    )


def clock_of(user: User, at: datetime | None) -> str | None:
    return None if at is None else f"{at.astimezone(zone_of(user)):%H:%M}"


def keep_content(series: ErrandSeries, content: SeriesContent) -> None:
    series.content = stored(content)


def end_series(session: Session, series_id: uuid.UUID) -> None:
    """The errands stay: the open one becomes an ordinary one, the closed are history."""
    for errand in session.scalars(select(Errand).where(Errand.series_id == series_id)):
        errand.series_id = None
        errand.occurs_on = None
    session.flush()
    session.execute(delete(ErrandSeries).where(ErrandSeries.id == series_id))
