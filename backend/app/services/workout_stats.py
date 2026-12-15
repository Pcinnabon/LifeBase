"""Workout statistics per program and practice over a period ending on the member's
today. Read-only; every query filters by the member."""

import uuid
from collections.abc import Iterator, Sequence
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import Integer, func, select
from sqlalchemy.orm import Session

from app.models import Program, ProgramStatus, User, WorkoutSession, WorkoutSet, WorkoutStatus
from app.schemas.programs import Streak
from app.schemas.stats import (
    MissedCounts,
    ProgramStats,
    StatsBucket,
    StatsPeriod,
    StatsPeriodPart,
    WorkoutStats,
)
from app.services.local_dates import local_date
from app.services.workouts import is_scheduled, streaks

PERIOD_DAYS = {StatsPeriod.MONTH: 30, StatsPeriod.QUARTER: 91, StatsPeriod.YEAR: 365}
BUCKETS = {
    StatsPeriod.MONTH: StatsBucket.WEEK,
    StatsPeriod.QUARTER: StatsBucket.WEEK,
    StatsPeriod.YEAR: StatsBucket.MONTH,
    StatsPeriod.ALL: StatsBucket.MONTH,
}
# A warmup counts, like a workout, when at least 70% of its items are done.
WARMUP_SHARE = 0.7
FINISHED = (WorkoutStatus.DONE, WorkoutStatus.PARTIAL)
MISSED_FIELDS = {
    WorkoutStatus.SKIPPED_LAZY: "skipped_lazy",
    WorkoutStatus.SKIPPED_SICK: "skipped_sick",
    WorkoutStatus.SKIPPED_BUSY: "skipped_busy",
    WorkoutStatus.REST: "rest",
}


def period_first(session: Session, user: User, period: StatsPeriod, today: date) -> date:
    """The first day of a period ending today; for all time, the earliest program start
    or logged day."""
    if period is not StatsPeriod.ALL:
        return today - timedelta(days=PERIOD_DAYS[period] - 1)
    starts = session.scalar(select(func.min(Program.start_date)).where(Program.user_id == user.id))
    logged = session.scalar(
        select(func.min(WorkoutSession.date)).where(WorkoutSession.user_id == user.id)
    )
    earliest = [day for day in (starts, logged) if day is not None]
    return min([today, *earliest])


def period_parts(first: date, last: date, bucket: StatsBucket) -> Iterator[tuple[date, date]]:
    """The period split into ISO weeks or calendar months, cut to its days."""
    if bucket is StatsBucket.WEEK:
        start = first - timedelta(days=first.weekday())
    else:
        start = first.replace(day=1)
    while start <= last:
        if bucket is StatsBucket.WEEK:
            following = start + timedelta(days=7)
        else:
            following = (start.replace(day=28) + timedelta(days=4)).replace(day=1)
        yield max(start, first), min(following - timedelta(days=1), last)
        start = following


@dataclass
class _Tally:
    scheduled: int = 0
    done: int = 0
    partial: int = 0
    missed: int = 0
    reasons: dict[str, int] = field(default_factory=dict)


def _active_until(user: User, program: Program, today: date) -> date:
    """The last day the program was active: today, or the day it was archived."""
    if program.status is ProgramStatus.ARCHIVED and program.archived_at is not None:
        return min(today, local_date(user, program.archived_at))
    return today


def _warmup_done(row: WorkoutSession) -> tuple[bool, bool]:
    """Whether a finished workout had a warmup, and whether 70% of it was done."""
    items = len(row.planned.get("warmup") or [])
    if items == 0 or row.status not in FINISHED:
        return False, False
    return True, len(row.warmup_done) >= WARMUP_SHARE * items


def _program_stats(
    user: User,
    program: Program,
    rows: Sequence[WorkoutSession],
    sets: dict[uuid.UUID, tuple[int, int]],
    parts: Sequence[tuple[date, date]],
    today: date,
    streak: Streak,
) -> ProgramStats:
    by_day = {row.date: row for row in rows}
    until = _active_until(user, program, today)
    total = _Tally()
    part_stats: list[StatsPeriodPart] = []
    for part_first, part_last in parts:
        tally = _Tally()
        day = part_first
        while day <= part_last:
            row = by_day.get(day)
            scheduled = is_scheduled(program, day) and day <= until
            if scheduled:
                tally.scheduled += 1
            if row is not None and row.status is WorkoutStatus.DONE:
                tally.done += 1
            elif row is not None and row.status is WorkoutStatus.PARTIAL:
                tally.partial += 1
            elif row is not None and row.status in MISSED_FIELDS:
                tally.missed += 1
                reason = MISSED_FIELDS[row.status]
                tally.reasons[reason] = tally.reasons.get(reason, 0) + 1
            elif row is None and scheduled and day < until:
                # A past scheduled day with no workout and no reason. Today, and the day
                # a program was archived, are not missed yet.
                tally.missed += 1
                tally.reasons["none"] = tally.reasons.get("none", 0) + 1
            day += timedelta(days=1)
        part_stats.append(
            StatsPeriodPart(
                first=part_first,
                last=part_last,
                scheduled=tally.scheduled,
                done=tally.done,
                partial=tally.partial,
                missed=tally.missed,
            )
        )
        total.scheduled += tally.scheduled
        total.done += tally.done
        total.partial += tally.partial
        total.missed += tally.missed
        for reason, count in tally.reasons.items():
            total.reasons[reason] = total.reasons.get(reason, 0) + count

    missed = MissedCounts(**total.reasons)
    counted_against = total.done + total.partial + total.missed - missed.rest
    sets_done = sets_total = warmups_planned = warmups_done = 0
    for row in rows:
        done, planned = sets.get(row.id, (0, 0))
        sets_done += done
        sets_total += planned
        had, warmed = _warmup_done(row)
        warmups_planned += had
        warmups_done += warmed
    return ProgramStats(
        program_id=program.id,
        kind=program.kind,
        status=program.status,
        name=str(program.definition.get("name", "")),
        target_per_week=len(program.weekdays),
        parts=part_stats,
        scheduled=total.scheduled,
        done=total.done,
        partial=total.partial,
        missed=missed,
        completion=round(total.done / counted_against, 4) if counted_against > 0 else None,
        sets_done=sets_done,
        sets_total=sets_total,
        warmups_planned=warmups_planned,
        warmups_done=warmups_done,
        streak=streak,
    )


def workout_stats(
    session: Session,
    user: User,
    period: StatsPeriod,
    today: date,
    program: Program | None = None,
) -> WorkoutStats:
    """The member's programs and practices over a period ending today: per week or
    month the scheduled, counted, partial and missed days, the missed days by reason,
    the completion, sets and warmups, and the streak. Without `program`: the active
    ones and the archived ones with workouts in the period."""
    first = period_first(session, user, period, today)
    bucket = BUCKETS[period]
    parts = list(period_parts(first, today, bucket))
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
    ids = [item.id for item in programs]
    rows: dict[uuid.UUID, list[WorkoutSession]] = {program_id: [] for program_id in ids}
    sets: dict[uuid.UUID, tuple[int, int]] = {}
    if ids:
        for row in session.scalars(
            select(WorkoutSession).where(*in_period, WorkoutSession.program_id.in_(ids))
        ):
            rows[row.program_id].append(row)
        done_sets = func.sum(func.cast(WorkoutSet.done, Integer))
        for session_id, done, planned in session.execute(
            select(WorkoutSet.session_id, done_sets, func.count())
            .join(WorkoutSession, WorkoutSession.id == WorkoutSet.session_id)
            .where(*in_period, WorkoutSession.program_id.in_(ids))
            .group_by(WorkoutSet.session_id)
        ):
            sets[session_id] = (int(done or 0), int(planned))
    streak = streaks(session, programs, today)
    return WorkoutStats(
        period=period,
        bucket=bucket,
        first=first,
        last=today,
        programs=[
            _program_stats(user, item, rows[item.id], sets, parts, today, streak[item.id])
            for item in programs
        ],
    )
