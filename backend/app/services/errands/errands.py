"""Errands: making, changing, closing and giving them to somebody."""

import uuid
from collections.abc import Sequence
from datetime import date, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Errand,
    ErrandOrigin,
    ErrandSeries,
    ErrandStatus,
    ErrandStep,
    Section,
    User,
)
from app.models.common import utc_now
from app.schemas.errands import (
    ErrandCreate,
    ErrandRepeat,
    ErrandStepUpdate,
    ErrandUpdate,
    SeriesContent,
)
from app.schemas.errors import ErrorCode
from app.services.errands import repeats
from app.services.errands.access import (
    can_be_given_to,
    get_errand,
    require_closer,
    require_editor,
    sees,
)
from app.services.errands.errors import ErrandError
from app.services.errands.labels import labels_by_errand, set_labels
from app.services.friends import friend_ids, on_leaving, on_parting
from app.services.local_dates import user_today
from app.services.profile import open_section


def _give(session: Session, user: User, errand: Errand, person_id: uuid.UUID | None) -> None:
    """Give it to a friend, or take it back with null. The same friend again changes
    nothing: their answer stays."""
    if person_id is not None and person_id == errand.assignee_user_id:
        return
    if person_id is not None and not can_be_given_to(session, user.id, person_id):
        raise ErrandError(ErrorCode.ERRAND_PERSON_INVALID)
    errand.assignee_user_id = person_id
    errand.accepted = False
    errand.declined_by = None


def create(
    session: Session,
    user: User,
    data: ErrandCreate,
    *,
    max_open: int,
    origin: ErrandOrigin = ErrandOrigin.USER,
) -> Errand:
    """Add an errand and, with `repeat`, its series. The section turns on by itself."""
    if data.id is not None and (known := session.get(Errand, data.id)) is not None:
        if known.owner_user_id != user.id:
            raise ErrandError(ErrorCode.ERRAND_NOT_FOUND)
        return known
    count = session.scalar(
        select(func.count())
        .select_from(Errand)
        .where(Errand.owner_user_id == user.id, Errand.status == ErrandStatus.OPEN)
    )
    if (count or 0) >= max_open:
        raise ErrandError(ErrorCode.ERRAND_LIMIT_REACHED)
    day = data.date
    if data.repeat is not None:
        day = repeats.first_day(data.repeat, day or user_today(user))
    errand = Errand(
        id=data.id or uuid.uuid4(),
        owner_user_id=user.id,
        title=data.title,
        notes=data.notes,
        importance=data.importance,
        status=ErrandStatus.OPEN,
        on_date=day,
        at=repeats.moment(user, day, data.time),
        duration_min=repeats.minutes_of(data.time, data.end),
        busy=data.busy,
        deadline=data.deadline,
        origin=origin,
    )
    _give(session, user, errand, data.person_id)
    session.add(errand)
    session.flush()
    repeats.add_steps(session, errand, data.steps)
    set_labels(session, user, errand, data.label_ids)
    if data.repeat is not None:
        _start_series(session, user, errand, data.repeat)
    open_section(session, user, Section.PERSONAL)
    session.flush()
    return errand


def _content(session: Session, user: User, errand: Errand) -> SeriesContent:
    labels = labels_by_errand(session, user, [errand.id]).get(errand.id, [])
    return repeats.content_of(session, user, errand, [label.id for label in labels])


def _start_series(session: Session, user: User, errand: Errand, repeat: ErrandRepeat) -> None:
    assert errand.on_date is not None
    series = ErrandSeries(id=uuid.uuid4(), owner_user_id=user.id, content={})
    repeats.set_rule(series, repeat, errand.on_date)
    session.flush()
    repeats.keep_content(series, _content(session, user, errand))
    session.add(series)
    session.flush()
    errand.series_id = series.id
    errand.occurs_on = errand.on_date


def _require_open(errand: Errand) -> None:
    if errand.status is not ErrandStatus.OPEN:
        raise ErrandError(ErrorCode.ERRAND_CLOSED)


def _place(errand: Errand, day: date | None, at: datetime | None) -> None:
    if day is None and errand.series_id is not None:
        # A series lives by its days.
        raise ErrandError(ErrorCode.ERRAND_REPEAT_INVALID)
    errand.on_date = day
    errand.at = at
    if day is None:
        errand.deadline = False
    if at is None:
        # Without its hours it is an ordinary errand.
        errand.busy = False


def _set_hours(errand: Errand, clock: str | None, data: ErrandUpdate) -> None:
    """Until what time it lasts, and whether it only takes up these hours."""
    if "end" in data.model_fields_set:
        errand.duration_min = repeats.minutes_of(clock, data.end)
        if data.end is not None and (errand.duration_min or 0) <= 0:
            raise ErrandError(ErrorCode.ERRAND_HOURS_INVALID)
    if errand.deadline:
        # "By six" is not "until six".
        errand.duration_min = None
    has_hours = errand.at is not None and errand.duration_min is not None
    if data.busy and not has_hours:
        raise ErrandError(ErrorCode.ERRAND_HOURS_INVALID)
    errand.busy = has_hours and (errand.busy if data.busy is None else data.busy)


def set_length(
    session: Session, user: User, errand_id: uuid.UUID, minutes: int, *, busy: bool | None = None
) -> None:
    """Another length from the plan of the day, where it is a number of minutes."""
    errand = get_errand(session, user, errand_id)
    require_editor(user, errand)
    _require_open(errand)
    if errand.deadline:
        # "By six" is not "until six": how long it takes is a matter of the plan alone.
        return
    errand.duration_min = minutes
    if busy is not None:
        errand.busy = busy and errand.at is not None
    session.flush()


def update(session: Session, user: User, errand_id: uuid.UUID, data: ErrandUpdate) -> Errand:
    errand = get_errand(session, user, errand_id)
    require_editor(user, errand)
    _require_open(errand)
    sent = data.model_fields_set
    # The time on this member's clock, before the day changes under it.
    clock = repeats.clock_of(user, errand.at)
    if data.title is not None:
        errand.title = data.title
    if data.notes is not None:
        errand.notes = data.notes
    if data.importance is not None:
        errand.importance = data.importance
    if data.deadline is not None:
        errand.deadline = data.deadline
    if sent & {"date", "time"}:
        day = data.date if "date" in sent else errand.on_date
        clock = data.time if "time" in sent else clock
        _place(errand, day, repeats.moment(user, day, clock))
    _set_hours(errand, clock, data)
    if "person_id" in sent:
        _give(session, user, errand, data.person_id)
    session.flush()
    if data.steps is not None:
        _set_steps(session, errand, data.steps)
    if data.label_ids is not None:
        set_labels(session, user, errand, data.label_ids)
    if "repeat" in sent:
        _set_repeat(session, user, errand, data.repeat)
    if errand.series_id is not None and data.for_series:
        series = session.get_one(ErrandSeries, errand.series_id)
        repeats.keep_content(series, _content(session, user, errand))
    session.flush()
    return errand


def _set_repeat(session: Session, user: User, errand: Errand, repeat: ErrandRepeat | None) -> None:
    if repeat is None:
        if errand.series_id is not None:
            repeats.end_series(session, errand.series_id)
        return
    series = None if errand.series_id is None else session.get(ErrandSeries, errand.series_id)
    clock = repeats.clock_of(user, errand.at)
    wanted = errand.on_date or user_today(user)
    if series is not None and repeats.repeat_of(series) == repeat:
        return
    day = repeats.first_day(repeat, wanted)
    errand.on_date = day
    errand.at = repeats.moment(user, day, clock)
    if series is None:
        _start_series(session, user, errand, repeat)
    else:
        repeats.set_rule(series, repeat, day)
        errand.occurs_on = day


def _set_steps(session: Session, errand: Errand, steps: Sequence[ErrandStepUpdate]) -> None:
    """Exactly these lines in this order; one that stays keeps its tick."""
    current = {step.id: step for step in steps_of(session, errand)}
    kept: set[uuid.UUID] = set()
    for position, one in enumerate(steps):
        step = current.get(one.id) if one.id is not None else None
        if step is None or step.id in kept:
            session.add(ErrandStep(errand_id=errand.id, position=position, text=one.text))
            continue
        kept.add(step.id)
        step.position = position
        step.text = one.text
    for step_id, step in current.items():
        if step_id not in kept:
            session.delete(step)
    session.flush()


def steps_of(session: Session, errand: Errand) -> list[ErrandStep]:
    return list(
        session.scalars(
            select(ErrandStep)
            .where(ErrandStep.errand_id == errand.id)
            .order_by(ErrandStep.position, ErrandStep.id)
        )
    )


def tick_step(
    session: Session, user: User, errand_id: uuid.UUID, step_id: uuid.UUID, *, done: bool
) -> Errand:
    """The owner and whoever does the errand tick its lines."""
    errand = get_errand(session, user, errand_id)
    _require_open(errand)
    step = session.get(ErrandStep, step_id)
    if step is None or step.errand_id != errand.id:
        raise ErrandError(ErrorCode.ERRAND_NOT_FOUND)
    step.done = done
    session.flush()
    return errand


def move(
    session: Session, user: User, errand_id: uuid.UUID, day: date | None, clock: str | None
) -> Errand:
    """Another day for this errand alone; the rule of its series stays."""
    errand = get_errand(session, user, errand_id)
    require_editor(user, errand)
    _require_open(errand)
    _place(errand, day, repeats.moment(user, day, clock))
    session.flush()
    return errand


def close(
    session: Session, user: User, errand_id: uuid.UUID, status: ErrandStatus
) -> tuple[Errand, Errand | None]:
    """Done or skipped; also returns the next errand of the series, if the member sees it:
    the one just closed may have been given to them alone."""
    errand = get_errand(session, user, errand_id)
    require_closer(user, errand)
    _require_open(errand)
    errand.status = status
    errand.closed_at = utc_now()
    errand.closed_by = user.id
    session.flush()
    following = repeats.advance(session, errand)
    return errand, following if following is not None and sees(user, following) else None


def reopen(session: Session, user: User, errand_id: uuid.UUID) -> Errand:
    """Take "done" or "skipped" back. In a series only for the latest one: the next errand
    it has brought goes away again. A friend takes back only what is still theirs to do:
    not after they parted, and not when the next errand is no longer with them."""
    errand = get_errand(session, user, errand_id)
    require_closer(user, errand)
    is_over = errand.busy and errand.status is ErrandStatus.DONE and errand.closed_by is None
    # Nobody has marked what was over by itself, so there is no mark to take back.
    if errand.status not in (ErrandStatus.DONE, ErrandStatus.SKIPPED) or is_over:
        raise ErrandError(ErrorCode.ERRAND_NOT_REOPENABLE)
    is_owner = errand.owner_user_id == user.id
    if not is_owner and not can_be_given_to(session, errand.owner_user_id, user.id):
        raise ErrandError(ErrorCode.ERRAND_NOT_REOPENABLE)
    if errand.series_id is not None:
        assert errand.occurs_on is not None
        newer = session.scalar(
            select(Errand.id)
            .where(
                Errand.series_id == errand.series_id,
                Errand.status != ErrandStatus.OPEN,
                Errand.occurs_on > errand.occurs_on,
            )
            .limit(1)
        )
        if newer is not None:
            raise ErrandError(ErrorCode.ERRAND_NOT_REOPENABLE)
        following = repeats.open_errand(session, errand.series_id)
        if following is not None:
            if not is_owner and following.assignee_user_id != user.id:
                raise ErrandError(ErrorCode.ERRAND_NOT_REOPENABLE)
            session.delete(following)
            session.flush()
    errand.status = ErrandStatus.OPEN
    errand.closed_at = None
    errand.closed_by = None
    session.flush()
    return errand


def _given(session: Session, user: User, errand_id: uuid.UUID) -> Errand:
    errand = get_errand(session, user, errand_id)
    _require_open(errand)
    if errand.assignee_user_id != user.id:
        raise ErrandError(ErrorCode.ERRAND_NOT_ALLOWED)
    return errand


def accept(session: Session, user: User, errand_id: uuid.UUID) -> Errand:
    """ "I will", says the friend it was given to."""
    errand = _given(session, user, errand_id)
    errand.accepted = True
    session.flush()
    return errand


def decline(session: Session, user: User, errand_id: uuid.UUID) -> None:
    """ "I cannot": it goes back to its owner, who sees who gave it back; the friend does
    not see it any more."""
    _take_back(session, _given(session, user, errand_id), declined_by=user.id)


def _take_back(session: Session, errand: Errand, declined_by: uuid.UUID | None = None) -> None:
    person_id = errand.assignee_user_id
    errand.assignee_user_id = None
    errand.accepted = False
    errand.declined_by = declined_by
    session.flush()
    if errand.series_id is not None:
        # The next ones stay with the owner as well, unless they are somebody else's.
        series = session.get_one(ErrandSeries, errand.series_id)
        if SeriesContent.model_validate(series.content).person_id == person_id:
            _keep_nobody(series)


def _keep_nobody(series: ErrandSeries) -> None:
    content = SeriesContent.model_validate(series.content)
    repeats.keep_content(series, content.model_copy(update={"person_id": None}))


def _free_series(session: Session, owners: Sequence[uuid.UUID], person_id: uuid.UUID) -> None:
    """No series of these members gives its next errands to this person, also one whose open
    errand is with somebody else."""
    for series in session.scalars(
        select(ErrandSeries).where(
            ErrandSeries.owner_user_id.in_(owners),
            ErrandSeries.content["person_id"].as_string() == str(person_id),
        )
    ).all():
        _keep_nobody(series)
    session.flush()


def part_ways(session: Session, one: uuid.UUID, other: uuid.UUID) -> None:
    """Two members are not friends any more: what they gave each other goes back."""
    for owner, friend in ((one, other), (other, one)):
        given = session.scalars(
            select(Errand).where(
                Errand.owner_user_id == owner,
                Errand.assignee_user_id == friend,
                Errand.status == ErrandStatus.OPEN,
            )
        ).all()
        for errand in given:
            _take_back(session, errand)
        _free_series(session, [owner], friend)


on_parting(part_ways)


def give_back(session: Session, user_id: uuid.UUID) -> None:
    """The member has asked to delete their account: what friends gave them goes back at
    once, without a word why. What the member gave stays with the friends until the account
    is gone."""
    given = session.scalars(
        select(Errand).where(Errand.assignee_user_id == user_id, Errand.status == ErrandStatus.OPEN)
    ).all()
    for errand in given:
        _take_back(session, errand)
    _free_series(session, friend_ids(session, user_id), user_id)


on_leaving(give_back)


def remove(session: Session, user: User, errand_id: uuid.UUID) -> None:
    """Delete an errand. The open errand of a series takes the series along;
    to leave out one time only there is "skip"."""
    errand = get_errand(session, user, errand_id)
    require_editor(user, errand)
    if errand.series_id is not None and errand.status is ErrandStatus.OPEN:
        repeats.end_series(session, errand.series_id)
    session.delete(errand)
    session.flush()
