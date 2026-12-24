"""Workout statistics per program over a period ending on the member's today. Read-only;
every query filters by the member."""

import uuid
from collections import Counter
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.models import (
    Program,
    ProgramStatus,
    ProgramVersion,
    User,
    WorkoutSession,
    WorkoutStatus,
)
from app.schemas.stats import (
    MissedCounts,
    ProgramStats,
    StatsBucket,
    StatsPeriod,
    StatsTotal,
    StatsTotalPart,
    WorkoutStats,
)
from app.services.program_log import LogRow, Logs, is_scheduled, load_logs, streak
from app.services.programs import load_documents
from app.services.workouts import counted_sets

PERIOD_DAYS = {StatsPeriod.MONTH: 30, StatsPeriod.QUARTER: 91, StatsPeriod.YEAR: 365}
# The chart: a bar for every day while they fit on a phone's screen.
BUCKETS = {
    StatsPeriod.MONTH: StatsBucket.DAY,
    StatsPeriod.QUARTER: StatsBucket.DAY,
    StatsPeriod.YEAR: StatsBucket.MONTH,
    StatsPeriod.ALL: StatsBucket.MONTH,
}


def period_first(session: Session, user: User, period: StatsPeriod, today: date) -> date:
    """The first day of a period ending today; for all time, the earliest program start
    or logged day."""
    if period is not StatsPeriod.ALL:
        return today - timedelta(days=PERIOD_DAYS[period] - 1)
    starts = session.scalar(
        select(func.min(ProgramVersion.first_day))
        .join(Program, Program.id == ProgramVersion.program_id)
        .where(Program.user_id == user.id)
    )
    logged = session.scalar(
        select(func.min(WorkoutSession.date)).where(WorkoutSession.user_id == user.id)
    )
    earliest = [day for day in (starts, logged) if day is not None]
    return min([today, *earliest])


def period_parts(first: date, last: date, bucket: StatsBucket) -> Iterator[tuple[date, date]]:
    """The period split into days or calendar months, cut to its days."""
    start = first if bucket is StatsBucket.DAY else first.replace(day=1)
    while start <= last:
        if bucket is StatsBucket.DAY:
            following = start + timedelta(days=1)
        else:
            following = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
        yield max(start, first), min(following - timedelta(days=1), last)
        start = following


@dataclass
class _Tally:
    scheduled: int = 0
    done: int = 0
    partial: int = 0
    unable: int = 0
    unwilling: int = 0
    none: int = 0


def _tally(
    program: Program, statuses: dict[date, WorkoutStatus | None], first: date, today: date
) -> _Tally:
    """The days of the period. Every day is judged by the version of the program that was
    in force on it, so a change of days never rewrites the past."""
    tally = _Tally()
    day = first
    while day <= today:
        scheduled = is_scheduled(program, day)
        tally.scheduled += scheduled
        match statuses.get(day, "none"):
            case WorkoutStatus.DONE:
                tally.done += 1
            case WorkoutStatus.PARTIAL:
                tally.partial += 1
            case WorkoutStatus.SKIPPED_UNABLE:
                tally.unable += 1
            case WorkoutStatus.SKIPPED_UNWILLING:
                tally.unwilling += 1
            case "none":
                # No workout and no reason; today is not missed until it is over.
                tally.none += scheduled and day < today
        day += timedelta(days=1)
    return tally


def _program_stats(
    program: Program, log: Sequence[LogRow], first: date, today: date, sets: tuple[int, int]
) -> ProgramStats:
    total = _tally(program, {row.date: row.status for row in log}, first, today)
    return ProgramStats(
        program_id=program.id,
        status=program.status,
        name=program.name,
        target_per_week=len(program.weekdays),
        scheduled=total.scheduled,
        done=total.done,
        partial=total.partial,
        missed=MissedCounts(
            skipped_unable=total.unable, skipped_unwilling=total.unwilling, none=total.none
        ),
        completion=_completion(total.done, total.partial + total.unwilling + total.none),
        sets_done=sets[0],
        sets_total=sets[1],
        streak=streak(program, log, today),
    )


def _completion(done: int, not_done: int) -> float | None:
    """The share that counted. "I can't" is not a part of it: only what the member could
    have done is compared."""
    return round(done / (done + not_done), 4) if done + not_done else None


def _total(
    programs: Sequence[ProgramStats], logs: Logs, period: StatsPeriod, first: date, last: date
) -> StatsTotal:
    counted = Counter(
        row.date
        for item in programs
        for row in logs[item.program_id]
        if row.status is WorkoutStatus.DONE
    )
    missed = MissedCounts(
        skipped_unable=sum(item.missed.skipped_unable for item in programs),
        skipped_unwilling=sum(item.missed.skipped_unwilling for item in programs),
        none=sum(item.missed.none for item in programs),
    )
    done = sum(item.done for item in programs)
    partial = sum(item.partial for item in programs)
    bucket = BUCKETS[period]
    return StatsTotal(
        bucket=bucket,
        parts=[
            StatsTotalPart(
                first=start,
                last=end,
                done=sum(count for day, count in counted.items() if start <= day <= end),
            )
            for start, end in period_parts(first, last, bucket)
        ],
        done=done,
        partial=partial,
        missed=missed,
        completion=_completion(done, partial + missed.skipped_unwilling + missed.none),
        sets_done=sum(item.sets_done for item in programs),
        sets_total=sum(item.sets_total for item in programs),
    )


def workout_stats(
    session: Session,
    user: User,
    period: StatsPeriod,
    today: date,
    program: Program | None = None,
) -> WorkoutStats:
    """The member's programs over a period ending today: the scheduled, counted and
    partial days, the missed days by reason, the completion, the sets and the streak, and
    all of them together by day or month. Without `program`: the active ones and the
    archived ones with workouts in the period."""
    first = period_first(session, user, period, today)
    in_period = (
        WorkoutSession.user_id == user.id,
        WorkoutSession.date >= first,
        WorkoutSession.date <= today,
    )
    if program is not None:
        programs = [program]
    else:
        logged = select(WorkoutSession.program_id).where(*in_period)
        programs = list(
            session.scalars(
                select(Program)
                .where(
                    Program.user_id == user.id,
                    (Program.status == ProgramStatus.ACTIVE) | Program.id.in_(logged),
                )
                .order_by(Program.created_at)
            ).all()
        )
    load_documents(session, programs)
    logs = load_logs(session, programs)
    sets = _sets_by_program(session, *in_period)
    per_program = [
        _program_stats(item, logs[item.id], first, today, sets.get(item.id, (0, 0)))
        for item in programs
    ]
    return WorkoutStats(
        period=period,
        first=first,
        last=today,
        total=_total(per_program, logs, period, first, today),
        programs=per_program,
    )


def _sets_by_program(
    session: Session, *in_period: ColumnElement[bool]
) -> dict[uuid.UUID, tuple[int, int]]:
    """The sets of the required stages in the period: done and planned."""
    result: dict[uuid.UUID, tuple[int, int]] = {}
    sets = counted_sets(session, *in_period)
    for workout_id, program_id in session.execute(
        select(WorkoutSession.id, WorkoutSession.program_id).where(*in_period)
    ):
        done, total = result.get(program_id, (0, 0))
        more_done, more = sets.get(workout_id, (0, 0))
        result[program_id] = (done + more_done, total + more)
    return result
