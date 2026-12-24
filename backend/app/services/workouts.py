"""Logged workouts: starting, ticking sets off, finishing, missed days and the calendar.
Functions do not commit.

A workout is planned by the version of the program that was in force on its day, and
keeps its own copy of the plan. Which workout comes next follows from the log
(`services/program_log.py`); the member may choose another one, and the program goes on
from it. It counts (`done`) when at least 70% of the sets of its required stages are
done, otherwise (`partial`) it is repeated.

A missed day is a row of its own with a reason and no sets; a scheduled day in the past
with no row is missed without a reason. Missed days never move the program.

"Today" always comes from the caller as the member's local date (`user_today`); the
backend never trusts a date sent by a client for this. The one exception is a change
queued on a device without a network and sent later: it carries the moment it was made
there (`made_at`), accepted within bounds (`check_made_at`: not in the future, at most
`OFFLINE_MAX_AGE` old) and turned into the member's local date. A workout started that
way can land on an earlier day, and a change made while the workout was open still
counts after the workout was finished on its own at midnight (`was_open_at`).
"""

import math
import uuid
from collections.abc import Sequence
from datetime import date, datetime, timedelta

from sqlalchemy import ColumnElement, Integer, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    SKIP_STATUSES,
    Program,
    ProgramStatus,
    ProgramVersion,
    User,
    WorkoutSession,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.common import utc_now
from app.schemas.old_pages import ProgramKind
from app.schemas.workouts import (
    CalendarEntry,
    CalendarStatus,
    MissedReason,
    WorkoutPlan,
)
from app.services.local_dates import local_date
from app.services.old_pages import kind_of, old_variant_name
from app.services.program_log import (
    LogRow,
    Place,
    coming_days,
    load_logs,
    next_training_day,
    place_in,
    scheduled_days,
    version_on,
)
from app.services.program_plan import (
    NoSuchWorkoutError,
    letter,
    next_turn,
    plan_workout,
    short_variant,
    slot,
    takes_turns,
    turns,
)
from app.services.programs import document_of, load_documents

# A workout counts when at least this share of its sets is done.
COUNTED_SHARE = 0.7
# The longest period one request marks or a calendar shows, in days.
MAX_PERIOD_DAYS = 366
# How old a change queued on a device without a network may be when it arrives.
OFFLINE_MAX_AGE = timedelta(hours=48)
# How far a device's clock may run ahead of the server's; such a moment counts as now.
CLOCK_SKEW = timedelta(minutes=5)

# A workout that took place (or is taking place), not a missed day.
REAL_WORKOUT: ColumnElement[bool] = or_(
    WorkoutSession.status.is_(None),
    WorkoutSession.status.in_((WorkoutStatus.DONE, WorkoutStatus.PARTIAL)),
)

# A set to tick off: the stage, the exercise in it, the set, done or not. Without a
# stage (old pages) the exercise counts those of the required stages.
Mark = tuple[int | None, int, int, bool]


class WorkoutExistsError(Exception):
    """The program already has a workout today, or the id belongs to another workout."""


class WorkoutFinishedError(Exception):
    """The workout is finished; reopen it first."""


class WorkoutNotLatestError(Exception):
    """A later workout of the program exists, so this one can no longer change its place."""


class WorkoutOpenError(Exception):
    """A workout of the program is open."""


class WorkoutSkippedError(Exception):
    """The day is marked as missed: there is no workout to reopen."""


class InvalidDateError(Exception):
    """The day is in the future or before the program's start."""


class InvalidPeriodError(Exception):
    """The period ends before it starts, ends after today or is too long."""


class SetNotFoundError(Exception):
    """No such stage, exercise or set in the planned workout."""


class ProgramNotActiveError(Exception):
    """The program is in the archive."""


class DeviceTimeError(Exception):
    """The moment a change was made on the device is in the future or too old."""


def plan_of(workout: WorkoutSession) -> WorkoutPlan:
    return WorkoutPlan.model_validate(workout.planned)


def current_workout(session: Session, program: Program, today: date) -> WorkoutSession | None:
    """The program's workout for today: an open one (also one reopened from an earlier
    day), otherwise the one logged today. A day marked as missed is no workout."""
    return session.scalars(
        select(WorkoutSession)
        .where(
            WorkoutSession.program_id == program.id,
            (WorkoutSession.open_on.is_not(None)) | ((WorkoutSession.date == today) & REAL_WORKOUT),
        )
        .order_by(WorkoutSession.open_on.is_(None))
        .limit(1)
    ).one_or_none()


# ---- The log ----


def _status_for(workout: WorkoutSession) -> WorkoutStatus:
    counted = [row.done for row in workout.sets if row.counts]
    enough = math.ceil(len(counted) * COUNTED_SHARE - 1e-9)
    return WorkoutStatus.DONE if counted and sum(counted) >= enough else WorkoutStatus.PARTIAL


def _finish(workout: WorkoutSession, at: datetime | None = None) -> None:
    workout.status = _status_for(workout)
    workout.open_on = None
    workout.finished_at = at or utc_now()


def check_made_at(made_at: datetime, now: datetime | None = None) -> datetime:
    """The moment a queued change was made on the device, checked: not in the future
    (a clock running a little ahead counts as now) and at most `OFFLINE_MAX_AGE` old."""
    now = now or utc_now()
    if made_at > now + CLOCK_SKEW or made_at < now - OFFLINE_MAX_AGE:
        raise DeviceTimeError
    return min(made_at, now)


def was_open_at(user: User, workout: WorkoutSession, made_at: datetime | None) -> bool:
    """Whether a change made on the device at `made_at` still belongs to a finished
    workout: it was made on the workout's day, before the workout was finished (on its
    own at midnight, or on another device). Such a change counts, so a workout logged
    without a network is not lost when it reaches the server after its day."""
    return (
        made_at is not None
        and workout.open_on is None
        and workout.status in (WorkoutStatus.DONE, WorkoutStatus.PARTIAL)
        and workout.finished_at is not None
        and made_at <= workout.finished_at
        and local_date(user, made_at) == workout.date
    )


def close_due_workouts(session: Session, user: User, today: date) -> None:
    """Finishes the member's open workouts whose day is over, with what was ticked off."""
    due = session.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.open_on.is_not(None),
            WorkoutSession.open_on < today,
        )
    ).all()
    for workout in due:
        _finish(workout)
    if due:
        session.flush()


def get_workout(session: Session, user: User, workout_id: uuid.UUID) -> WorkoutSession | None:
    """One of the member's workouts; None for another member's or a missing one."""
    return session.scalars(
        select(WorkoutSession).where(
            WorkoutSession.id == workout_id, WorkoutSession.user_id == user.id
        )
    ).one_or_none()


def is_latest(session: Session, workout: WorkoutSession) -> bool:
    """No later workout of the same program exists."""
    return not _workouts_after(session, workout.program_id, workout.date)


def _workouts_after(session: Session, program_id: uuid.UUID, day: date) -> int:
    return _count(session, program_id, WorkoutSession.date > day, REAL_WORKOUT)


def _workouts_on(session: Session, program: Program, day: date) -> int:
    return _count(session, program.id, WorkoutSession.date == day, REAL_WORKOUT)


def _count(session: Session, program_id: uuid.UUID, *where: ColumnElement[bool]) -> int:
    query = (
        select(func.count())
        .select_from(WorkoutSession)
        .where(WorkoutSession.program_id == program_id, *where)
    )
    return session.scalar(query) or 0


def _replace_skip(session: Session, program: Program, day: date) -> None:
    """A workout on a day marked as missed replaces the mark."""
    skip = session.scalars(
        select(WorkoutSession).where(
            WorkoutSession.program_id == program.id,
            WorkoutSession.date == day,
            WorkoutSession.status.in_(SKIP_STATUSES),
        )
    ).one_or_none()
    if skip is not None:
        session.delete(skip)
        session.flush()


def start_workout(
    session: Session,
    user: User,
    workout_id: uuid.UUID,
    program: Program,
    today: date,
    day: date | None = None,
    *,
    workout_index: int | None = None,
    variant_index: int | None = None,
    short: bool = False,
    started_at: datetime | None = None,
) -> tuple[WorkoutSession, bool]:
    """Starts today's workout of an active program, on any day (also outside the
    program's days): the one whose turn it is, or the chosen workout and variant. With a
    past `day`, logs that workout there as done with every set instead (it took place
    but was not recorded), if the program has no workout after that day; a program
    without turns, whatever came after it. With `started_at` (checked by
    `check_made_at`), a workout started on a device without a network: it is open on the
    member's local date of that moment, which may be an earlier day, on the same terms.
    Returns the workout and whether it is new; the same request sent again returns the
    existing workout."""
    existing = session.get(WorkoutSession, workout_id)
    if existing is not None:
        if existing.user_id == user.id and existing.program_id == program.id:
            return existing, False
        raise WorkoutExistsError
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramNotActiveError
    logged_later = started_at is None and day is not None and day != today
    workday = day or today
    if started_at is not None:
        workday = min(local_date(user, started_at), today)
    if workday == today:
        if current_workout(session, program, today) is not None:
            raise WorkoutExistsError
    else:
        _check_past_day(session, program, workday, today, alone=logged_later)
    version = program.current if workday == today else _version_for(program, workday)
    document = document_of(version)
    place = place_in(program, load_logs(session, [program])[program.id], version)
    sequence, variant = place.sequence, variant_index
    if short:
        variant = short_variant(document.workouts[slot(document, sequence)[0]])
        if variant is None:
            raise NoSuchWorkoutError
    if workout_index is not None or variant is not None:
        index = slot(document, sequence)[0] if workout_index is None else workout_index
        sequence, variant = next_turn(document, sequence, index, variant)
    planned = plan_workout(document, sequence, place.done, variant)

    _replace_skip(session, program, workday)
    workout = WorkoutSession(
        id=workout_id,
        user_id=user.id,
        program_id=program.id,
        version_id=version.id,
        date=workday,
        sequence=sequence,
        planned=planned.model_dump(mode="json", exclude_defaults=True),
        open_on=None if logged_later else workday,
        sets=_sets_of(planned, done=logged_later),
    )
    if logged_later:
        workout.status = WorkoutStatus.DONE
        workout.finished_at = utc_now()
    session.add(workout)
    session.flush()
    return workout, True


def _check_past_day(
    session: Session, program: Program, day: date, today: date, *, alone: bool
) -> None:
    """A past day takes a workout if it has none yet and, where workouts take turns, no
    later one exists. `alone`: nor may a workout of the program be open."""
    if day > today or day < program.start_date:
        raise InvalidDateError
    if takes_turns(document_of(program.current)):
        if alone and _count(session, program.id, WorkoutSession.open_on.is_not(None)):
            raise WorkoutOpenError
        if _workouts_after(session, program.id, day):
            raise WorkoutNotLatestError
    if _workouts_on(session, program, day):
        raise WorkoutExistsError


def _version_for(program: Program, day: date) -> ProgramVersion:
    """The version a past day is planned by. In a pause: the one before it."""
    begun = [item for item in program.versions if item.first_day <= day]
    return version_on(program, day) or (begun[-1] if begun else program.current)


def _sets_of(planned: WorkoutPlan, *, done: bool) -> list[WorkoutSet]:
    return [
        WorkoutSet(exercise_index=exercise, set_index=index, counts=counts, done=done)
        for exercise, index, counts in _positions(planned)
    ]


def places_of(planned: WorkoutPlan) -> list[tuple[int, int]]:
    """Every exercise of the workout in order: its stage and its place there."""
    return [
        (stage_index, index)
        for stage_index, stage in enumerate(planned.stages)
        for index in range(len(stage.exercises))
    ]


def _positions(planned: WorkoutPlan) -> list[tuple[int, int, bool]]:
    """Every set of the workout: the exercise (counted through all stages), the set, and
    whether it counts."""
    exercises = [(stage, exercise) for stage in planned.stages for exercise in stage.exercises]
    return [
        (position, index, stage.required)
        for position, (stage, exercise) in enumerate(exercises)
        for index in range(len(exercise.sets))
    ]


def mark_sets(workout: WorkoutSession, marks: Sequence[Mark], *, late: bool = False) -> None:
    """Ticks sets off or unticks them in an open workout. Checks every mark first, so
    a wrong one changes nothing. `late`: marks made while the now finished workout was
    open (`was_open_at`); its status follows them."""
    if workout.open_on is None and not late:
        raise WorkoutFinishedError
    planned = plan_of(workout)
    rows = {(row.exercise_index, row.set_index): row for row in workout.sets}
    found: list[tuple[WorkoutSet, bool]] = []
    for stage, exercise, index, done in marks:
        row = rows.get((_position(planned, stage, exercise), index))
        if row is None:
            raise SetNotFoundError
        found.append((row, done))
    for row, done in found:
        row.done = done
    if workout.open_on is None:
        workout.status = _status_for(workout)
    workout.updated_at = utc_now()


def _position(planned: WorkoutPlan, stage: int | None, exercise: int) -> int:
    """An exercise's place among those of all stages."""
    position = 0
    for index, item in enumerate(planned.stages):
        count = len(item.exercises)
        if stage is None and item.required:
            if exercise < count:
                return position + exercise
            exercise -= count
        elif stage == index and exercise < count:
            return position + exercise
        position += count
    raise SetNotFoundError


def mark_warmup(workout: WorkoutSession, done: Sequence[int], *, late: bool = False) -> None:
    """Old pages: the exercises of the stages that do not count, as a checklist."""
    if workout.open_on is None and not late:
        raise WorkoutFinishedError
    positions = sorted({row.exercise_index for row in workout.sets if not row.counts})
    if any(index >= len(positions) for index in done):
        raise SetNotFoundError
    ticked = {positions[index] for index in done}
    for row in workout.sets:
        if not row.counts:
            row.done = row.exercise_index in ticked
    workout.updated_at = utc_now()


def plan_again(
    session: Session, workout: WorkoutSession, variant_index: int, *, late: bool = False
) -> None:
    """Plans an open workout again by the program as it is now: the short version instead
    of the full one, or after an exercise was edited. An exercise that stays in the same
    stage, by its name, keeps its ticks. `late`: it was done while the now finished
    workout was open (`was_open_at`)."""
    if workout.open_on is None and not late:
        raise WorkoutFinishedError
    version = session.get_one(Program, workout.program_id).current
    document = document_of(version)
    before = plan_of(workout)
    sequence, variant = next_turn(document, before.sequence, before.workout_index, variant_index)
    planned = plan_workout(document, sequence, before.number - 1, variant)
    ticked = {
        (*key, row.set_index)
        for key, row in zip(_names(before, workout.sets), workout.sets, strict=True)
        if row.done
    }
    rows = _sets_of(planned, done=False)
    for key, row in zip(_names(planned, rows), rows, strict=True):
        row.done = (*key, row.set_index) in ticked
    workout.sets = []
    session.flush()
    workout.sets = rows
    workout.version_id = version.id
    workout.sequence = sequence
    workout.planned = planned.model_dump(mode="json", exclude_defaults=True)
    if workout.open_on is None:
        workout.status = _status_for(workout)
    session.flush()


def _names(planned: WorkoutPlan, rows: Sequence[WorkoutSet]) -> list[tuple[int, str]]:
    """Per set: its stage and the name of its exercise."""
    names = [
        (stage, planned.stages[stage].exercises[index].name) for stage, index in places_of(planned)
    ]
    return [names[row.exercise_index] for row in rows]


def update_workout(
    session: Session,
    workout: WorkoutSession,
    today: date,
    *,
    note: str | None,
    finished: bool | None,
    variant_index: int | None = None,
    warmup_done: Sequence[int] | None = None,
    late: bool = False,
    made_at: datetime | None = None,
) -> None:
    """Changes the note or the variant of an open workout, finishes it, or reopens the
    program's latest finished workout for today. `made_at`: when the member did it on
    the device; `late`: it was done while the now finished workout was open
    (`was_open_at`), so finishing keeps the earlier moment."""
    if finished is False and workout.open_on is None:
        if workout.status in SKIP_STATUSES:
            raise WorkoutSkippedError
        if not is_latest(session, workout):
            raise WorkoutNotLatestError
        workout.status = None
        workout.finished_at = None
        workout.open_on = today
    if variant_index is not None:
        plan_again(session, workout, variant_index, late=late)
    if warmup_done is not None:
        mark_warmup(workout, warmup_done, late=late)
    if note is not None:
        workout.note = note.strip()
    if finished and workout.open_on is not None:
        _finish(workout, made_at)
    elif finished and late and made_at is not None and workout.finished_at is not None:
        workout.finished_at = min(workout.finished_at, made_at)
    workout.updated_at = utc_now()


def delete_workout(session: Session, workout: WorkoutSession) -> None:
    """Deletes the program's latest workout (started by mistake); older ones stay, so the
    turns never move under later workouts. A missed day's mark, and any day of a program
    without turns, can always go."""
    program = session.get_one(Program, workout.program_id)
    if (
        workout.status not in SKIP_STATUSES
        and takes_turns(document_of(program.current))
        and not is_latest(session, workout)
    ):
        raise WorkoutNotLatestError
    session.delete(workout)


def list_workouts(
    session: Session,
    user: User,
    *,
    program_id: uuid.UUID | None,
    first: date | None,
    last: date | None,
    limit: int,
    offset: int,
) -> tuple[Sequence[WorkoutSession], int]:
    """The member's workouts, newest first, optionally of one program or in a period."""
    where = [WorkoutSession.user_id == user.id]
    if program_id is not None:
        where.append(WorkoutSession.program_id == program_id)
    if first is not None:
        where.append(WorkoutSession.date >= first)
    if last is not None:
        where.append(WorkoutSession.date <= last)
    total = session.scalar(select(func.count()).select_from(WorkoutSession).where(*where)) or 0
    items = session.scalars(
        select(WorkoutSession)
        .where(*where)
        .options(selectinload(WorkoutSession.sets))
        .order_by(WorkoutSession.date.desc(), WorkoutSession.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return items, total


# ---- Missed days and the calendar ----


def check_period(first: date, last: date, today: date, *, future: bool) -> None:
    """A period of at most MAX_PERIOD_DAYS days; it may reach past today only if `future`."""
    if last < first or (last - first).days >= MAX_PERIOD_DAYS or (not future and last > today):
        raise InvalidPeriodError


def mark_missed(
    session: Session,
    user: User,
    programs: Sequence[Program],
    first: date,
    last: date,
    reason: MissedReason | None,
    today: date,
) -> int:
    """Sets (or with None clears) the reason of the programs' scheduled days in a period
    that have no workout. Returns how many days changed."""
    check_period(first, last, today, future=False)
    changed = 0
    logs = load_logs(session, programs)
    for program in programs:
        rows = {
            row.date: row
            for row in session.scalars(
                select(WorkoutSession).where(
                    WorkoutSession.program_id == program.id,
                    WorkoutSession.date >= first,
                    WorkoutSession.date <= last,
                )
            )
        }
        for day in scheduled_days(program, first, last):
            row = rows.get(day)
            if row is None:
                if reason is not None:
                    version = _version_for(program, day)
                    place = place_in(program, logs[program.id], version)
                    session.add(_missed_day(user, program, version, place, day, reason))
                    changed += 1
            elif row.status in SKIP_STATUSES:
                if reason is None:
                    session.delete(row)
                    changed += 1
                elif row.status != WorkoutStatus(reason.value):
                    row.status = WorkoutStatus(reason.value)
                    row.updated_at = utc_now()
                    changed += 1
    session.flush()
    return changed


def _missed_day(
    user: User,
    program: Program,
    version: ProgramVersion,
    place: Place,
    day: date,
    reason: MissedReason,
) -> WorkoutSession:
    """A missed day keeps the workout whose turn it was, with no sets."""
    planned = plan_workout(document_of(version), place.sequence, place.done)
    return WorkoutSession(
        user_id=user.id,
        program_id=program.id,
        version_id=version.id,
        date=day,
        sequence=place.sequence,
        planned=planned.model_dump(mode="json", exclude_defaults=True),
        status=WorkoutStatus(reason.value),
        open_on=None,
        finished_at=utc_now(),
    )


def calendar(
    session: Session, user: User, first: date, last: date, today: date
) -> list[CalendarEntry]:
    """The member's days in a period: logged days of every program, and scheduled days
    with no workout (missed before today, planned from today for active programs)."""
    check_period(first, last, today, future=True)
    programs = list(
        session.scalars(
            select(Program).where(Program.user_id == user.id).order_by(Program.created_at)
        ).all()
    )
    load_documents(session, programs)
    by_id = {program.id: program for program in programs}
    kinds = {program.id: kind_of(document_of(program.current)) for program in programs}
    order = {program.id: index for index, program in enumerate(programs)}
    in_period = (
        WorkoutSession.user_id == user.id,
        WorkoutSession.date >= first,
        WorkoutSession.date <= last,
    )
    sets = counted_sets(session, *in_period)
    entries: list[CalendarEntry] = []
    logged: set[tuple[uuid.UUID, date]] = set()
    for row in session.scalars(select(WorkoutSession).where(*in_period)):
        logged.add((row.program_id, row.date))
        program = by_id[row.program_id]
        done, total = sets.get(row.id, (0, 0))
        plan = {} if row.status in SKIP_STATUSES else row.planned
        entries.append(
            CalendarEntry(
                day=row.date,
                program_id=row.program_id,
                program_name=program.name,
                status=CalendarStatus.OPEN
                if row.status is None
                else CalendarStatus(row.status.value),
                session_id=row.id,
                workout_name=plan.get("workout_name"),
                letter_index=plan.get("letter_index"),
                short=bool(plan.get("short")),
                done_sets=done,
                total_sets=total,
                kind=kinds[row.program_id],
                day_type_name=row.planned["workout_name"],
                variant_name=old_variant_name(
                    row.planned["workout_name"], row.planned.get("letter_index")
                ),
                variant_index=row.planned["variant_index"],
            )
        )
    logs = load_logs(session, programs)
    for program in programs:
        entries += _days_without_workout(
            program, kinds[program.id], logs[program.id], logged, first, last, today
        )
    entries.sort(key=lambda entry: (entry.day, order[entry.program_id]))
    return entries


def _days_without_workout(
    program: Program,
    kind: ProgramKind,
    log: Sequence[LogRow],
    logged: set[tuple[uuid.UUID, date]],
    first: date,
    last: date,
    today: date,
) -> list[CalendarEntry]:
    document = document_of(program.current)

    def entry(day: date, status: CalendarStatus, sequence: int | None = None) -> CalendarEntry:
        index, variant = (0, 0) if sequence is None else slot(document, sequence)
        workout = document.workouts[index]
        return CalendarEntry(
            day=day,
            program_id=program.id,
            program_name=program.name,
            status=status,
            session_id=None,
            workout_name=None if sequence is None else workout.name,
            letter_index=None if sequence is None else letter(turns(workout), variant),
            short=False,
            done_sets=0,
            total_sets=0,
            kind=kind,
            day_type_name=None,
            variant_name=None,
            variant_index=None,
        )

    yesterday = today - timedelta(days=1)
    result = [
        entry(day, CalendarStatus.MISSED)
        for day in scheduled_days(program, first, min(last, yesterday))
        if (program.id, day) not in logged
    ]
    if program.status != ProgramStatus.ACTIVE or last < today:
        return result
    # Coming workouts take their turns on the coming days, as if each will count.
    sequence = place_in(program, log, program.current).sequence
    for day in coming_days(program, next_training_day(log, today)):
        if day > last:
            break
        if day >= first and (program.id, day) not in logged:
            result.append(entry(day, CalendarStatus.PLANNED, sequence))
        sequence += 1
    return result


def counted_sets(session: Session, *where: ColumnElement[bool]) -> dict[uuid.UUID, tuple[int, int]]:
    """Per workout: the sets of its required stages that were done, and all of them."""
    done = func.sum(func.cast(WorkoutSet.done, Integer))
    return {
        workout_id: (int(ticked or 0), int(total))
        for workout_id, ticked, total in session.execute(
            select(WorkoutSet.session_id, done, func.count())
            .join(WorkoutSession, WorkoutSession.id == WorkoutSet.session_id)
            .where(*where, WorkoutSet.counts)
            .group_by(WorkoutSet.session_id)
        )
    }
