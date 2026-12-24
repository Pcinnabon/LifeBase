"""What follows from a program's log: the schedule of any day, the member's place in the
program, the count of workouts and the streak. Read-only.

`load_logs` reads the light part of the log of several programs in one query; everything
else is a pure function of a program and its log, so an answer about ten programs costs
as many queries as one about a single program.

The place in a program follows from the latest workout since it last started over: after
a counted workout the next one takes its turn, a partial one is repeated. Nothing is
stored, so editing the log can never leave the place wrong.
"""

import uuid
from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    SKIP_STATUSES,
    Program,
    ProgramStatus,
    ProgramVersion,
    WorkoutSession,
    WorkoutStatus,
)
from app.schemas.program_document import ProgramDocument
from app.schemas.programs import ComingWorkout, ProgramProgress, Streak
from app.services.program_plan import letter, number_of, slot, turns

# A longer break (in days since the last counted workout) brings the offer to make the
# program easier to start with.
LONG_BREAK_DAYS = 14


@dataclass(frozen=True)
class LogRow:
    program_id: uuid.UUID
    version_id: uuid.UUID
    date: date
    created_at: datetime
    status: WorkoutStatus | None
    sequence: int

    @property
    def took_place(self) -> bool:
        """A workout, open or finished, not a missed day."""
        return self.status not in SKIP_STATUSES


Logs = dict[uuid.UUID, list[LogRow]]


def load_logs(session: Session, programs: Iterable[Program]) -> Logs:
    """The programs' logs, oldest day first."""
    logs: Logs = {program.id: [] for program in programs}
    if not logs:
        return logs
    for row in session.execute(
        select(
            WorkoutSession.program_id,
            WorkoutSession.version_id,
            WorkoutSession.date,
            WorkoutSession.created_at,
            WorkoutSession.status,
            WorkoutSession.sequence,
        )
        .where(WorkoutSession.program_id.in_(logs))
        .order_by(WorkoutSession.date)
    ):
        logs[row.program_id].append(LogRow(*row))
    return logs


# ---- The schedule ----


def version_on(program: Program, day: date) -> ProgramVersion | None:
    """The version that plans a day; None before the start, in a pause or in the archive."""
    for version in reversed(program.versions):
        if version.first_day <= day and (version.last_day is None or day <= version.last_day):
            return version
    return None


def is_scheduled(program: Program, day: date) -> bool:
    """One of the program's days, by the version in force on that day."""
    version = version_on(program, day)
    return version is not None and day.isoweekday() in version.weekdays


def scheduled_days(program: Program, first: date, last: date) -> Iterator[date]:
    day = max(first, program.start_date)
    while day <= last:
        if is_scheduled(program, day):
            yield day
        day += timedelta(days=1)


def coming_days(program: Program, first: date) -> Iterator[date]:
    """An active program's days from `first` on, without an end."""
    current = program.current
    day = max(first, current.first_day)
    while True:
        if day.isoweekday() in current.weekdays:
            yield day
        day += timedelta(days=1)


def next_scheduled_day(program: Program, first: date) -> date:
    """An active program's next day from `first` on."""
    return next(coming_days(program, first))


# ---- The place in the program ----


def run_of(program: Program, version: ProgramVersion) -> set[uuid.UUID]:
    """The versions that are counted together with this one: since the program last
    started over and until it does again."""
    run: list[ProgramVersion] = []
    found = False
    for item in program.versions:
        if item.starts_over:
            if found:
                break
            run = []
        run.append(item)
        found = found or item.id == version.id
    return {item.id for item in run}


@dataclass(frozen=True)
class Place:
    """The member's place in a program: the workouts that counted since it last started
    over, and whose turn it is."""

    done: int
    sequence: int


def place_in(program: Program, log: Sequence[LogRow], version: ProgramVersion) -> Place:
    run = run_of(program, version)
    workouts = [row for row in log if row.version_id in run and row.took_place]
    done = sum(1 for row in workouts if row.status is WorkoutStatus.DONE)
    if not workouts:
        return Place(done, 0)
    latest = max(workouts, key=lambda row: (row.date, row.created_at))
    return Place(done, latest.sequence + (latest.status is WorkoutStatus.DONE))


def progress(document: ProgramDocument, place: Place) -> ProgramProgress:
    total = document.total_workouts
    return ProgramProgress(
        done=place.done,
        total=total,
        number=number_of(place.done, total),
        over=total is not None and place.done >= total,
    )


def coming_workouts(
    program: Program, document: ProgramDocument, place: Place, log: Sequence[LogRow], today: date
) -> list[ComingWorkout]:
    """The next turn of every workout of the program on its day, from today while
    today's workout is still to do."""
    if program.status != ProgramStatus.ACTIVE:
        return []
    days = coming_days(program, next_training_day(log, today))
    result = []
    for offset in range(len(document.workouts)):
        index, variant = slot(document, place.sequence + offset)
        workout = document.workouts[index]
        result.append(
            ComingWorkout(
                date=next(days),
                workout_index=index,
                workout_name=workout.name,
                variant_index=variant,
                letter_index=letter(turns(workout), variant),
            )
        )
    return result


def next_training_day(log: Sequence[LogRow], today: date) -> date:
    """Today, or tomorrow once today's workout is finished."""
    finished = any(row.date == today and row.took_place and row.status is not None for row in log)
    return today + timedelta(days=1) if finished else today


def break_days(
    program: Program, document: ProgramDocument, log: Sequence[LogRow], today: date
) -> int | None:
    """The length of a long break, while the member has not answered the offer to make
    the program easier. A program without an end (a morning routine) has no such offer."""
    if program.status != ProgramStatus.ACTIVE or document.total_workouts is None:
        return None
    workouts = [row for row in log if row.took_place]
    counted = [row.date for row in workouts if row.status is WorkoutStatus.DONE]
    if not counted or any(row.status is None or row.date == today for row in workouts):
        return None
    last = max(counted)
    days = (today - last).days
    kept = program.break_kept_on is not None and program.break_kept_on > last
    # A program changed after the break began has been answered too.
    changed = program.current.first_day > last
    return days if days > LONG_BREAK_DAYS and not kept and not changed else None


# ---- The streak ----


def streak(program: Program, log: Sequence[LogRow], today: date) -> Streak:
    """The program's scheduled days in a row that counted, now and at best. A counted day
    off the schedule adds to it. A scheduled day before today that did not count breaks
    it, except one marked "I can't"; today breaks nothing until it is over."""
    by_day = {row.date: row.status for row in log}
    run = best = 0
    day = min([program.start_date, *by_day])
    while day <= today:
        status = by_day.get(day)
        if status is WorkoutStatus.DONE:
            run += 1
            best = max(best, run)
        elif (
            day < today
            and status is not WorkoutStatus.SKIPPED_UNABLE
            and is_scheduled(program, day)
        ):
            run = 0
        day += timedelta(days=1)
    return Streak(current=run if program.status == ProgramStatus.ACTIVE else 0, best=best)
