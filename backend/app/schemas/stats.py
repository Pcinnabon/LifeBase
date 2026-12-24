"""Workout statistics: per program, over a period ending on the member's today."""

import uuid
from datetime import date
from enum import StrEnum

from pydantic import BaseModel, Field

from app.models import ProgramStatus
from app.schemas.programs import Streak


class StatsPeriod(StrEnum):
    """A period ending on the member's today: 30, 91 or 365 days, or since the first
    program started."""

    MONTH = "month"
    QUARTER = "quarter"
    YEAR = "year"
    ALL = "all"


class StatsBucket(StrEnum):
    """How a period is split for a chart: days for a month or a quarter, calendar months
    for a year or all time."""

    DAY = "day"
    MONTH = "month"


class MissedCounts(BaseModel):
    """Missed scheduled days by reason."""

    skipped_unable: int = Field(default=0, description='"I can\'t": left out of the completion.')
    skipped_unwilling: int = Field(default=0, description='"I don\'t feel like it".')
    none: int = Field(default=0, description="A past day with no workout and no reason.")


class ProgramStats(BaseModel):
    """A program's statistics in the period."""

    program_id: uuid.UUID
    status: ProgramStatus
    name: str
    target_per_week: int = Field(description="The program's days per week.")
    scheduled: int = Field(description="Scheduled days in the period while the program was active.")
    done: int = Field(description="Workouts that counted (at least 70% of the sets).")
    partial: int = Field(description="Finished workouts that did not count.")
    missed: MissedCounts
    completion: float | None = Field(
        description="Counted workouts divided by the finished, partial and missed ones "
        '(without the days marked "I can\'t"), from 0 to 1; null when there is nothing to '
        "divide."
    )
    sets_done: int = Field(description="Sets ticked off in the period's workouts.")
    sets_total: int = Field(description="Sets planned in the period's workouts.")
    streak: Streak = Field(
        description="The streak up to today and the best one, not cut to the period."
    )


class StatsTotalPart(BaseModel):
    """One day or month of the period, cut to the period's days."""

    first: date
    last: date
    done: int = Field(description="Workouts that counted.")


class StatsTotal(BaseModel):
    """The programs of the answer taken together."""

    bucket: StatsBucket
    parts: list[StatsTotalPart] = Field(description="Days or months, oldest first.")
    done: int
    partial: int
    missed: MissedCounts
    completion: float | None = Field(description="Counted as for one program.")
    sets_done: int
    sets_total: int


class WorkoutStats(BaseModel):
    """The member's workout statistics over a period."""

    period: StatsPeriod
    first: date = Field(description="The first day of the period.")
    last: date = Field(description="The last day of the period: the member's today.")
    total: StatsTotal
    programs: list[ProgramStats] = Field(
        description="Active programs, and archived ones with workouts in the "
        "period (or just the one asked for), in the order they were created."
    )
