"""Logged workouts and the plan pointer. Functions do not commit.

The program decides which workout comes next: workouts follow one another in order, a
program week is `workouts_per_week` workouts whatever days they fall on, phases cover
weeks in order (the last one repeats after the last week), day types take turns workout
by workout and their variants week by week (docs/program-format.md).

The plan pointer is the number of counted workouts of a program (status `done`): a
`partial` workout is repeated, so it does not move the pointer. It is computed from the
log, never stored, so editing the log can never leave it wrong.

"Today" always comes from the caller as the member's local date (`user_today`); the
backend never trusts a date sent by a client for this.
"""

import math
import uuid
from collections.abc import Iterable, Iterator, Sequence
from datetime import date, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Program, ProgramStatus, User, WorkoutSession, WorkoutSet, WorkoutStatus
from app.models.common import utc_now
from app.schemas.programs import PlanPosition, ProgramDefinition, UpcomingWorkout
from app.schemas.workouts import PlannedExercise, PlannedWorkout

# A workout counts when at least this share of its sets is done.
COUNTED_SHARE = 0.7
# How many coming workouts a program's page shows.
UPCOMING = 6


class WorkoutExistsError(Exception):
    """The program already has a workout today, or the id belongs to another workout."""


class WorkoutFinishedError(Exception):
    """The workout is finished; reopen it first."""


class WorkoutNotLatestError(Exception):
    """A later workout of the program exists, so this one can no longer change the plan."""


class WorkoutOpenError(Exception):
    """The workout is still open."""


class SetNotFoundError(Exception):
    """No such exercise, set or warmup item in the planned workout."""


class ProgramNotActiveError(Exception):
    """The program is in the archive."""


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


def definition_of(program: Program) -> ProgramDefinition:
    return ProgramDefinition.model_validate(program.definition)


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


def position(program: Program, completed: int) -> PlanPosition:
    place = _place(definition_of(program), completed)
    return PlanPosition(
        completed_workouts=completed,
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
    day), otherwise the one logged today."""
    return session.scalars(
        select(WorkoutSession)
        .where(
            WorkoutSession.program_id == program.id,
            (WorkoutSession.open_on.is_not(None)) | (WorkoutSession.date == today),
        )
        .order_by(WorkoutSession.open_on.is_(None))
        .limit(1)
    ).one_or_none()


def upcoming(
    session: Session, program: Program, completed: int, today: date
) -> list[UpcomingWorkout]:
    """The next workouts on their days: from today if today's workout is still to do."""
    if program.status != ProgramStatus.ACTIVE:
        return []
    todays = current_workout(session, program, today)
    first = today if todays is None or todays.open_on is not None else today + timedelta(days=1)
    definition = definition_of(program)
    days = scheduled_days(program, first)
    return [
        UpcomingWorkout(**_place(definition, completed + offset), date=next(days))
        for offset in range(UPCOMING)
    ]


# ---- The log ----


def _status_for(workout: WorkoutSession) -> WorkoutStatus:
    done = sum(1 for row in workout.sets if row.done)
    total = len(workout.sets)
    counted = total > 0 and done >= math.ceil(total * COUNTED_SHARE - 1e-9)
    return WorkoutStatus.DONE if counted else WorkoutStatus.PARTIAL


def _finish(workout: WorkoutSession) -> None:
    workout.status = _status_for(workout)
    workout.open_on = None
    workout.finished_at = utc_now()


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
        )
    )
    return not later


def start_workout(
    session: Session, user: User, workout_id: uuid.UUID, program: Program, today: date
) -> tuple[WorkoutSession, bool]:
    """Starts today's workout of an active program: the one the plan waits for, on any
    day (also outside the program's days). Returns the workout and whether it is new;
    the same start sent again returns the existing workout."""
    existing = session.get(WorkoutSession, workout_id)
    if existing is not None:
        if existing.user_id == user.id and existing.program_id == program.id:
            return existing, False
        raise WorkoutExistsError
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramNotActiveError
    if current_workout(session, program, today) is not None:
        raise WorkoutExistsError
    sequence = completed_counts(session, [program.id])[program.id]
    planned = planned_workout(definition_of(program), sequence)
    workout = WorkoutSession(
        id=workout_id,
        user_id=user.id,
        program_id=program.id,
        date=today,
        sequence=sequence,
        planned=planned.model_dump(mode="json"),
        warmup_done=[],
        open_on=today,
        sets=[
            WorkoutSet(exercise_index=exercise_index, set_index=set_index)
            for exercise_index, exercise in enumerate(planned.exercises)
            for set_index in range(exercise.load.sets)
        ],
    )
    session.add(workout)
    session.flush()
    return workout, True


def mark_sets(workout: WorkoutSession, marks: Sequence[tuple[int, int, bool]]) -> None:
    """Ticks sets off or unticks them in an open workout. Checks every mark first, so
    a wrong one changes nothing."""
    if workout.open_on is None:
        raise WorkoutFinishedError
    rows = {(row.exercise_index, row.set_index): row for row in workout.sets}
    if any((exercise, set_index) not in rows for exercise, set_index, _ in marks):
        raise SetNotFoundError
    for exercise, set_index, done in marks:
        rows[(exercise, set_index)].done = done
    workout.updated_at = utc_now()


def update_workout(
    session: Session,
    workout: WorkoutSession,
    today: date,
    *,
    warmup_done: Sequence[int] | None,
    note: str | None,
    finished: bool | None,
) -> None:
    """Changes the warmup or the note of an open workout, finishes it, or reopens the
    program's latest finished workout for today."""
    if finished is False and workout.open_on is None:
        if not is_latest(session, workout):
            raise WorkoutNotLatestError
        workout.status = None
        workout.finished_at = None
        workout.open_on = today
    if warmup_done is not None:
        if workout.open_on is None:
            raise WorkoutFinishedError
        count = len(PlannedWorkout.model_validate(workout.planned).warmup)
        if any(index >= count for index in warmup_done):
            raise SetNotFoundError
        workout.warmup_done = sorted(set(warmup_done))
    if note is not None:
        workout.note = note.strip()
    if finished and workout.open_on is not None:
        _finish(workout)
    workout.updated_at = utc_now()


def delete_workout(session: Session, workout: WorkoutSession) -> None:
    """Deletes the program's latest workout (started by mistake); older ones stay, so the
    plan never moves under later workouts."""
    if not is_latest(session, workout):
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
