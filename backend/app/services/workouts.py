"""Logged workouts and the plan pointer. Functions do not commit.

The program decides which workout comes next: workouts follow one another in order, a
program week is `workouts_per_week` workouts whatever days they fall on, phases cover
weeks in order (the last one repeats after the last week), day types take turns workout
by workout and their variants week by week (docs/program-format.md).

The plan pointer is the number of counted workouts of a program (status `done`) plus
its plan shifts: a `partial` workout is repeated, so it does not move the pointer. It is
computed from the log and the shifts, never stored, so editing the log can never leave
it wrong.

A missed day is a row of its own with a reason (`skipped_*`, `rest`) and no sets; a
scheduled day in the past with no row is missed without a reason. Missed days never move
the plan: after a break the member is offered to go back (8-14 days since the last
counted workout: a week of workouts, 15-28: two, longer: four) and answers once.

A practice runs as a one-day program (`PracticeDefinition.as_program`): every day is the
same checklist in the version the member picks, so it has no plan pointer, no shifts and
no break offer, and any past day can be logged. Streaks count the scheduled days in a
row that counted, for both kinds.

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
from collections.abc import Iterable, Iterator, Sequence
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from app.models import (
    SKIP_STATUSES,
    PlanShift,
    PlanShiftKind,
    Program,
    ProgramKind,
    ProgramStatus,
    User,
    WorkoutSession,
    WorkoutSet,
    WorkoutStatus,
)
from app.models.common import utc_now
from app.schemas.programs import (
    PlanPosition,
    PlanShiftAction,
    PracticeDefinition,
    ProgramDefinition,
    Streak,
    UpcomingWorkout,
)
from app.schemas.workouts import (
    BreakOffer,
    CalendarEntry,
    CalendarStatus,
    MissedReason,
    PlannedExercise,
    PlannedWorkout,
    PracticeVersion,
)
from app.services.local_dates import local_date

# A workout counts when at least this share of its sets is done.
COUNTED_SHARE = 0.7
# How many coming workouts a program's page shows.
UPCOMING = 6
# Break lengths in days (from the last counted workout) and the weeks to go back.
BREAK_STEPS = ((8, 1), (15, 2), (29, 4))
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


class WorkoutExistsError(Exception):
    """The program already has a workout today, or the id belongs to another workout."""


class WorkoutFinishedError(Exception):
    """The workout is finished; reopen it first."""


class WorkoutNotLatestError(Exception):
    """A later workout of the program exists, so this one can no longer change the plan."""


class WorkoutOpenError(Exception):
    """A workout of the program is open."""


class WorkoutSkippedError(Exception):
    """The day is marked as missed: there is no workout to reopen."""


class InvalidDateError(Exception):
    """The day is in the future or before the program's start."""


class InvalidPeriodError(Exception):
    """The period ends before it starts, ends after today or is too long."""


class PlanAtStartError(Exception):
    """The plan is at the first workout and cannot go back."""


class NoBreakOfferError(Exception):
    """There is no break offer to answer."""


class ShiftNotLatestError(Exception):
    """Only the latest shift, with no workout after it, can be undone."""


class SetNotFoundError(Exception):
    """No such exercise, set or warmup item in the planned workout."""


class ProgramNotActiveError(Exception):
    """The program is in the archive."""


class PracticeHasNoPlanError(Exception):
    """A practice has no plan to shift."""


class DeviceTimeError(Exception):
    """The moment a change was made on the device is in the future or too old."""


class NoShortVersionError(Exception):
    """The practice has no short version."""


# ---- The plan ----


def _phase_of_week(definition: ProgramDefinition, week: int) -> int:
    """The phase of a program week (from 0); the last phase repeats after the last week."""
    end = 0
    for index, phase in enumerate(definition.phases):
        end += phase.weeks
        if week < end:
            return index
    return len(definition.phases) - 1


def _place(definition: ProgramDefinition, sequence: int) -> dict[str, Any]:
    week, in_week = divmod(sequence, definition.workouts_per_week)
    phase_index = _phase_of_week(definition, week)
    day_type_index = sequence % len(definition.day_types)
    day_type = definition.day_types[day_type_index]
    variant_index = week % len(day_type.variants)
    return {
        "sequence": sequence,
        "week": week + 1,
        "workout_in_week": in_week + 1,
        "phase_index": phase_index,
        "phase_name": definition.phases[phase_index].name,
        "day_type_index": day_type_index,
        "day_type_name": day_type.name,
        "variant_index": variant_index,
        "variant_name": day_type.variants[variant_index].name,
    }


def planned_workout(definition: ProgramDefinition, sequence: int) -> PlannedWorkout:
    """The program's workout number `sequence` (from 0), with the load of its phase."""
    place = _place(definition, sequence)
    phase_index = place["phase_index"]
    day_type = definition.day_types[place["day_type_index"]]
    variant = day_type.variants[place["variant_index"]]
    return PlannedWorkout(
        **place,
        phase_note=definition.phases[phase_index].note,
        focus=day_type.focus,
        warmup=[*day_type.warmup, *variant.warmup],
        exercises=[
            PlannedExercise(name=exercise.name, tip=exercise.tip, load=exercise.loads[phase_index])
            for exercise in variant.exercises
        ],
    )


def is_practice(program: Program) -> bool:
    return program.kind == ProgramKind.PRACTICE


def definition_of(program: Program) -> ProgramDefinition:
    """The program document; a practice as the one-day program it runs as."""
    if is_practice(program):
        practice = PracticeDefinition.model_validate(program.definition)
        return practice.as_program(len(program.weekdays))
    return ProgramDefinition.model_validate(program.definition)


def planned_practice(definition: ProgramDefinition, version: PracticeVersion) -> PlannedWorkout:
    """A practice's day: the full version (the first variant) or the short one."""
    variants = definition.day_types[0].variants
    index = 1 if version == PracticeVersion.SHORT else 0
    if index >= len(variants):
        raise NoShortVersionError
    planned = planned_workout(definition, 0)
    variant = variants[index]
    return planned.model_copy(
        update={
            "variant_index": index,
            "variant_name": variant.name,
            "exercises": [
                PlannedExercise(name=exercise.name, tip=exercise.tip, load=exercise.loads[0])
                for exercise in variant.exercises
            ],
        }
    )


def completed_counts(session: Session, program_ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Counted workouts per program: the plan pointers, in one query."""
    ids = list(program_ids)
    if not ids:
        return {}
    rows = session.execute(
        select(WorkoutSession.program_id, func.count())
        .where(
            WorkoutSession.program_id.in_(ids),
            WorkoutSession.status == WorkoutStatus.DONE,
        )
        .group_by(WorkoutSession.program_id)
    ).all()
    counts = {program_id: 0 for program_id in ids}
    counts.update({program_id: count for program_id, count in rows})
    return counts


def shift_sums(session: Session, program_ids: Iterable[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Workouts the plan shifts moved per program, in one query."""
    ids = list(program_ids)
    if not ids:
        return {}
    rows = session.execute(
        select(PlanShift.program_id, func.sum(PlanShift.workouts))
        .where(PlanShift.program_id.in_(ids))
        .group_by(PlanShift.program_id)
    ).all()
    sums = {program_id: 0 for program_id in ids}
    sums.update({program_id: int(total or 0) for program_id, total in rows})
    return sums


def plan_pointers(
    session: Session, program_ids: Iterable[uuid.UUID]
) -> dict[uuid.UUID, tuple[int, int]]:
    """Per program: its counted workouts and its plan pointer (the next workout)."""
    ids = list(program_ids)
    counts = completed_counts(session, ids)
    shifts = shift_sums(session, ids)
    return {
        program_id: (counts[program_id], max(0, counts[program_id] + shifts[program_id]))
        for program_id in ids
    }


def position(program: Program, completed: int, pointer: int) -> PlanPosition:
    place = _place(definition_of(program), pointer)
    return PlanPosition(
        completed_workouts=completed,
        sequence=pointer,
        week=place["week"],
        workout_in_week=place["workout_in_week"],
        phase_index=place["phase_index"],
        phase_name=place["phase_name"],
    )


def is_scheduled(program: Program, day: date) -> bool:
    return day >= program.start_date and day.isoweekday() in program.weekdays


def scheduled_days(program: Program, first: date) -> Iterator[date]:
    """The program's days of the week from `first` on (never before its start)."""
    day = max(first, program.start_date)
    while True:
        if day.isoweekday() in program.weekdays:
            yield day
        day += timedelta(days=1)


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


def upcoming(
    session: Session, program: Program, pointer: int, today: date
) -> list[UpcomingWorkout]:
    """The next workouts on their days: from today if today's workout is still to do."""
    if program.status != ProgramStatus.ACTIVE:
        return []
    todays = current_workout(session, program, today)
    first = today if todays is None or todays.open_on is not None else today + timedelta(days=1)
    definition = definition_of(program)
    days = scheduled_days(program, first)
    # A practice's days are all the same checklist.
    step = 0 if is_practice(program) else 1
    return [
        UpcomingWorkout(**_place(definition, pointer + offset * step), date=next(days))
        for offset in range(UPCOMING)
    ]


# ---- The log ----


def _status_for(workout: WorkoutSession) -> WorkoutStatus:
    done = sum(1 for row in workout.sets if row.done)
    total = len(workout.sets)
    counted = total > 0 and done >= math.ceil(total * COUNTED_SHARE - 1e-9)
    return WorkoutStatus.DONE if counted else WorkoutStatus.PARTIAL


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
    later = session.scalar(
        select(func.count())
        .select_from(WorkoutSession)
        .where(
            WorkoutSession.program_id == workout.program_id,
            WorkoutSession.date > workout.date,
            REAL_WORKOUT,
        )
    )
    return not later


def _skip_on(session: Session, program: Program, day: date) -> WorkoutSession | None:
    """The program's missed-day row of a day, if any."""
    return session.scalars(
        select(WorkoutSession).where(
            WorkoutSession.program_id == program.id,
            WorkoutSession.date == day,
            WorkoutSession.status.in_(SKIP_STATUSES),
        )
    ).one_or_none()


def _replace_skip(session: Session, program: Program, day: date) -> None:
    """A workout on a day marked as missed replaces the mark."""
    skip = _skip_on(session, program, day)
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
    version: PracticeVersion = PracticeVersion.FULL,
    started_at: datetime | None = None,
) -> tuple[WorkoutSession, bool]:
    """Starts today's workout of an active program: the one the plan waits for, on any
    day (also outside the program's days). With a past `day`, logs that workout there
    as done with every set instead (it took place but was not recorded), if the program
    has no workout after that day; a practice's past day whatever came after it.
    With `started_at` (checked by `check_made_at`), a workout started on a device
    without a network: it is open on the member's local date of that moment, which may
    be an earlier day, if nothing was logged for the program from that day on.
    Returns the workout and whether it is new; the same request sent again returns the
    existing workout."""
    existing = session.get(WorkoutSession, workout_id)
    if existing is not None:
        if existing.user_id == user.id and existing.program_id == program.id:
            return existing, False
        raise WorkoutExistsError
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramNotActiveError
    practice = is_practice(program)
    if started_at is not None:
        return _start_offline(session, user, workout_id, program, today, version, started_at)
    past = day is not None and day != today
    if past and day is not None and (day > today or day < program.start_date):
        raise InvalidDateError
    if past and practice:
        assert day is not None
        if _real_workouts_on(session, program, day):
            raise WorkoutExistsError
    elif past:
        assert day is not None
        if _has_open_workout(session, program):
            raise WorkoutOpenError
        if _real_workouts_from(session, program, day, inclusive=True):
            later = _real_workouts_from(session, program, day, inclusive=False)
            raise WorkoutNotLatestError if later else WorkoutExistsError
    elif current_workout(session, program, today) is not None:
        raise WorkoutExistsError
    workday = day if past and day is not None else today
    return _create(session, user, workout_id, program, workday, version, past=past), True


def _start_offline(
    session: Session,
    user: User,
    workout_id: uuid.UUID,
    program: Program,
    today: date,
    version: PracticeVersion,
    started_at: datetime,
) -> tuple[WorkoutSession, bool]:
    """A workout started without a network: open on the day it was started there."""
    workday = min(local_date(user, started_at), today)
    if workday == today:
        if current_workout(session, program, today) is not None:
            raise WorkoutExistsError
    elif workday < program.start_date:
        raise InvalidDateError
    elif is_practice(program):
        if _real_workouts_on(session, program, workday):
            raise WorkoutExistsError
    elif _real_workouts_from(session, program, workday, inclusive=True):
        later = _real_workouts_from(session, program, workday, inclusive=False)
        raise WorkoutNotLatestError if later else WorkoutExistsError
    return _create(session, user, workout_id, program, workday, version, past=False), True


def _create(
    session: Session,
    user: User,
    workout_id: uuid.UUID,
    program: Program,
    workday: date,
    version: PracticeVersion,
    *,
    past: bool,
) -> WorkoutSession:
    """A new workout of the program on a day: open, or logged as done (`past`)."""
    practice = is_practice(program)
    _replace_skip(session, program, workday)
    if practice:
        sequence = 0
        planned = planned_practice(definition_of(program), version)
    else:
        sequence = plan_pointers(session, [program.id])[program.id][1]
        planned = planned_workout(definition_of(program), sequence)
    workout = WorkoutSession(
        id=workout_id,
        user_id=user.id,
        program_id=program.id,
        date=workday,
        sequence=sequence,
        planned=planned.model_dump(mode="json"),
        warmup_done=list(range(len(planned.warmup))) if past else [],
        open_on=None if past else workday,
        sets=[
            WorkoutSet(exercise_index=exercise_index, set_index=set_index, done=past)
            for exercise_index, exercise in enumerate(planned.exercises)
            for set_index in range(exercise.load.sets)
        ],
    )
    if past:
        workout.status = WorkoutStatus.DONE
        workout.finished_at = utc_now()
    session.add(workout)
    session.flush()
    return workout


def _has_open_workout(session: Session, program: Program) -> bool:
    return bool(
        session.scalar(
            select(func.count())
            .select_from(WorkoutSession)
            .where(WorkoutSession.program_id == program.id, WorkoutSession.open_on.is_not(None))
        )
    )


def _real_workouts_on(session: Session, program: Program, day: date) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(WorkoutSession)
            .where(
                WorkoutSession.program_id == program.id, WorkoutSession.date == day, REAL_WORKOUT
            )
        )
        or 0
    )


def _real_workouts_from(session: Session, program: Program, day: date, *, inclusive: bool) -> int:
    after = WorkoutSession.date >= day if inclusive else WorkoutSession.date > day
    return (
        session.scalar(
            select(func.count())
            .select_from(WorkoutSession)
            .where(WorkoutSession.program_id == program.id, after, REAL_WORKOUT)
        )
        or 0
    )


def mark_sets(
    workout: WorkoutSession, marks: Sequence[tuple[int, int, bool]], *, late: bool = False
) -> None:
    """Ticks sets off or unticks them in an open workout. Checks every mark first, so
    a wrong one changes nothing. `late`: marks made while the now finished workout was
    open (`was_open_at`); its status follows them."""
    if workout.open_on is None and not late:
        raise WorkoutFinishedError
    rows = {(row.exercise_index, row.set_index): row for row in workout.sets}
    if any((exercise, set_index) not in rows for exercise, set_index, _ in marks):
        raise SetNotFoundError
    for exercise, set_index, done in marks:
        rows[(exercise, set_index)].done = done
    if workout.open_on is None:
        workout.status = _status_for(workout)
    workout.updated_at = utc_now()


def update_workout(
    session: Session,
    workout: WorkoutSession,
    today: date,
    *,
    warmup_done: Sequence[int] | None,
    note: str | None,
    finished: bool | None,
    late: bool = False,
    made_at: datetime | None = None,
) -> None:
    """Changes the warmup or the note of an open workout, finishes it, or reopens the
    program's latest finished workout for today. `made_at`: when the member did it on
    the device; `late`: it was done while the now finished workout was open
    (`was_open_at`), so the warmup still changes and finishing keeps the earlier moment."""
    if finished is False and workout.open_on is None:
        if workout.status in SKIP_STATUSES:
            raise WorkoutSkippedError
        if not is_latest(session, workout):
            raise WorkoutNotLatestError
        workout.status = None
        workout.finished_at = None
        workout.open_on = today
    if warmup_done is not None:
        if workout.open_on is None and not late:
            raise WorkoutFinishedError
        count = len(PlannedWorkout.model_validate(workout.planned).warmup)
        if any(index >= count for index in warmup_done):
            raise SetNotFoundError
        workout.warmup_done = sorted(set(warmup_done))
    if note is not None:
        workout.note = note.strip()
    if finished and workout.open_on is not None:
        _finish(workout, made_at)
    elif finished and late and made_at is not None and workout.finished_at is not None:
        workout.finished_at = min(workout.finished_at, made_at)
    workout.updated_at = utc_now()


def delete_workout(session: Session, workout: WorkoutSession) -> None:
    """Deletes the program's latest workout (started by mistake); older ones stay, so the
    plan never moves under later workouts. A missed day's mark and a practice's day can
    always go."""
    program = session.get(Program, workout.program_id)
    practice = program is not None and is_practice(program)
    if not practice and workout.status not in SKIP_STATUSES and not is_latest(session, workout):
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
    pointers = plan_pointers(session, [program.id for program in programs])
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
        pointer = pointers[program.id][1]
        definition = definition_of(program)
        for day in scheduled_days(program, first):
            if day > last:
                break
            row = rows.get(day)
            if row is None:
                if reason is not None:
                    session.add(_missed_day(user, program, definition, pointer, day, reason))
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
    definition: ProgramDefinition,
    pointer: int,
    day: date,
    reason: MissedReason,
) -> WorkoutSession:
    """A missed day keeps the workout the plan waited for, with no sets."""
    planned = (
        planned_practice(definition, PracticeVersion.FULL)
        if is_practice(program)
        else planned_workout(definition, pointer)
    )
    return WorkoutSession(
        user_id=user.id,
        program_id=program.id,
        date=day,
        sequence=0 if is_practice(program) else pointer,
        planned=planned.model_dump(mode="json"),
        warmup_done=[],
        status=WorkoutStatus(reason.value),
        open_on=None,
        finished_at=utc_now(),
    )


def calendar(
    session: Session, user: User, first: date, last: date, today: date
) -> list[CalendarEntry]:
    """The member's days in a period: logged days of every program, and the active
    programs' scheduled days with no workout (missed before today, planned from today)."""
    check_period(first, last, today, future=True)
    programs = session.scalars(
        select(Program).where(Program.user_id == user.id).order_by(Program.created_at)
    ).all()
    order = {program.id: index for index, program in enumerate(programs)}
    kinds = {program.id: program.kind for program in programs}
    entries: list[CalendarEntry] = []
    logged: set[tuple[uuid.UUID, date]] = set()
    for row in session.scalars(
        select(WorkoutSession).where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.date >= first,
            WorkoutSession.date <= last,
        )
    ):
        logged.add((row.program_id, row.date))
        status = CalendarStatus.OPEN if row.status is None else CalendarStatus(row.status.value)
        entries.append(
            CalendarEntry(
                day=row.date,
                program_id=row.program_id,
                kind=kinds[row.program_id],
                status=status,
                session_id=row.id,
                day_type_name=row.planned.get("day_type_name"),
                variant_name=row.planned.get("variant_name"),
                variant_index=row.planned.get("variant_index"),
            )
        )
    for program in programs:
        if program.status != ProgramStatus.ACTIVE:
            continue
        for day in scheduled_days(program, first):
            if day > last:
                break
            if (program.id, day) in logged:
                continue
            entries.append(
                CalendarEntry(
                    day=day,
                    program_id=program.id,
                    kind=program.kind,
                    status=CalendarStatus.MISSED if day < today else CalendarStatus.PLANNED,
                    session_id=None,
                    day_type_name=None,
                    variant_name=None,
                    variant_index=None,
                )
            )
    entries.sort(key=lambda entry: (entry.day, order.get(entry.program_id, 0)))
    return entries


# ---- Plan shifts ----


def _break_weeks(days: int) -> int:
    weeks = 0
    for start, step in BREAK_STEPS:
        if days >= start:
            weeks = step
    return weeks


def break_offer(session: Session, program: Program, pointer: int, today: date) -> BreakOffer | None:
    """The offer to go back after a break, while it is unanswered and no workout of the
    program is open or logged today. A practice has no plan to go back in."""
    if program.status != ProgramStatus.ACTIVE or pointer == 0 or is_practice(program):
        return None
    last_done = session.scalar(
        select(func.max(WorkoutSession.date)).where(
            WorkoutSession.program_id == program.id,
            WorkoutSession.status == WorkoutStatus.DONE,
        )
    )
    if last_done is None:
        return None
    days = (today - last_done).days
    weeks = _break_weeks(days)
    if not weeks:
        return None
    answered = session.scalar(
        select(func.count())
        .select_from(PlanShift)
        .where(
            PlanShift.program_id == program.id,
            PlanShift.kind == PlanShiftKind.BREAK,
            PlanShift.date > last_done,
        )
    )
    if answered or current_workout(session, program, today) is not None:
        return None
    per_week = definition_of(program).workouts_per_week
    return BreakOffer(days=days, weeks=weeks, workouts=min(weeks * per_week, pointer))


def shift_plan(
    session: Session, user: User, program: Program, action: PlanShiftAction, today: date
) -> PlanShift:
    """Moves the plan a week back or forward, or answers the break offer."""
    if is_practice(program):
        raise PracticeHasNoPlanError
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramNotActiveError
    if _has_open_workout(session, program):
        raise WorkoutOpenError
    pointer = plan_pointers(session, [program.id])[program.id][1]
    per_week = definition_of(program).workouts_per_week
    kind = PlanShiftKind.MANUAL
    break_days = None
    if action == PlanShiftAction.BACK:
        workouts = -min(per_week, pointer)
        if workouts == 0:
            raise PlanAtStartError
    elif action == PlanShiftAction.FORWARD:
        workouts = per_week
    else:
        offer = break_offer(session, program, pointer, today)
        if offer is None:
            raise NoBreakOfferError
        kind = PlanShiftKind.BREAK
        break_days = offer.days
        workouts = -offer.workouts if action == PlanShiftAction.ACCEPT_BREAK else 0
    shift = PlanShift(
        user_id=user.id,
        program_id=program.id,
        date=today,
        kind=kind,
        workouts=workouts,
        break_days=break_days,
    )
    session.add(shift)
    session.flush()
    return shift


def latest_undoable_shift(session: Session, program: Program) -> uuid.UUID | None:
    """The program's latest shift, if no workout was logged after it."""
    latest = session.scalars(
        select(PlanShift)
        .where(PlanShift.program_id == program.id)
        .order_by(PlanShift.created_at.desc())
        .limit(1)
    ).one_or_none()
    if latest is None:
        return None
    later = session.scalar(
        select(func.count())
        .select_from(WorkoutSession)
        .where(
            WorkoutSession.program_id == program.id,
            WorkoutSession.created_at > latest.created_at,
            REAL_WORKOUT,
        )
    )
    return None if later else latest.id


def get_shift(session: Session, program: Program, shift_id: uuid.UUID) -> PlanShift | None:
    return session.scalars(
        select(PlanShift).where(PlanShift.id == shift_id, PlanShift.program_id == program.id)
    ).one_or_none()


def undo_shift(session: Session, program: Program, shift: PlanShift) -> None:
    """Undoes the program's latest shift, before any later workout."""
    if latest_undoable_shift(session, program) != shift.id:
        raise ShiftNotLatestError
    session.delete(shift)


def list_shifts(
    session: Session, program: Program, *, limit: int, offset: int
) -> tuple[Sequence[PlanShift], int]:
    """The program's shift history, newest first."""
    where = PlanShift.program_id == program.id
    total = session.scalar(select(func.count()).select_from(PlanShift).where(where)) or 0
    items = session.scalars(
        select(PlanShift)
        .where(where)
        .order_by(PlanShift.created_at.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return items, total


# ---- Streaks ----


def streaks(session: Session, programs: Sequence[Program], today: date) -> dict[uuid.UUID, Streak]:
    """Per program: its scheduled days in a row that counted, now and at best. A counted
    day off the schedule adds to the streak; a scheduled day before today that did not
    count breaks it; today breaks nothing until it is over."""
    ids = [program.id for program in programs]
    counted: dict[uuid.UUID, set[date]] = {program_id: set() for program_id in ids}
    if ids:
        for program_id, day in session.execute(
            select(WorkoutSession.program_id, WorkoutSession.date).where(
                WorkoutSession.program_id.in_(ids), WorkoutSession.status == WorkoutStatus.DONE
            )
        ):
            counted[program_id].add(day)
    result: dict[uuid.UUID, Streak] = {}
    for program in programs:
        days = counted[program.id]
        run = best = 0
        first = min([program.start_date, *days])
        day = first
        while day <= today:
            if day in days:
                run += 1
            elif day < today and is_scheduled(program, day):
                run = 0
            best = max(best, run)
            day += timedelta(days=1)
        current = run if program.status == ProgramStatus.ACTIVE else 0
        result[program.id] = Streak(current=current, best=best)
    return result
