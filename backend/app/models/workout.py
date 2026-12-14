"""Logged workouts and their sets. Personal: every query filters by `user_id`.

A logged workout is one workout of a program on one of the member's local calendar
days. It keeps its own copy of what was planned (the day type, the variant, the
exercises with the load of the phase, the warmup), so editing or replacing the program
never changes history. Its sets are rows of their own, ready for the actual reps,
weight and time of a set (#109) and for statistics.

The member's position in a program (the plan pointer) is not stored: it is the number
of counted workouts of the program plus its plan shifts, so it can never drift from the
log. A day the member missed is a row too, with its reason and no sets; a scheduled day
with no row at all is simply missed.
"""

import datetime as dt
import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum

NOTE_MAX_LENGTH = 1000


class WorkoutStatus(StrEnum):
    # At least 70% of the sets were done: the workout counts and the plan moves on.
    DONE = "done"
    # Fewer sets: the workout is repeated next time.
    PARTIAL = "partial"
    # Missed workouts with their reasons and planned rest days (step 7.5).
    SKIPPED_LAZY = "skipped_lazy"
    SKIPPED_SICK = "skipped_sick"
    SKIPPED_BUSY = "skipped_busy"
    REST = "rest"


# Statuses of a missed day: no workout took place.
SKIP_STATUSES = frozenset(
    {
        WorkoutStatus.SKIPPED_LAZY,
        WorkoutStatus.SKIPPED_SICK,
        WorkoutStatus.SKIPPED_BUSY,
        WorkoutStatus.REST,
    }
)


class PlanShiftKind(StrEnum):
    # The member's answer to the offer to go back after a break (0 workouts: declined).
    BREAK = "break"
    # A week back or forward, chosen by the member.
    MANUAL = "manual"


class WorkoutSession(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "workout_sessions"
    __table_args__ = (
        # One workout of a program per day; also "the program's log by date".
        UniqueConstraint("program_id", "date"),
        # "My workouts in a period", for the day's screen, the calendar and statistics.
        Index("ix_workout_sessions_user_id_date", "user_id", "date"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Deleting a program for good deletes its log.
    program_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"))
    # The member's local calendar date (services/local_dates.py).
    date: Mapped[date] = mapped_column(Date)
    # Which workout of the program it is: 0 for the first one (the plan pointer when
    # it started).
    sequence: Mapped[int] = mapped_column(Integer)
    # What was planned (schemas/workouts.py PlannedWorkout), copied when it started.
    planned: Mapped[dict[str, Any]] = mapped_column(JSON)
    # Indexes of the planned warmup items that were done.
    warmup_done: Mapped[list[int]] = mapped_column(JSON, default=list)
    # Null while the workout is open.
    status: Mapped[WorkoutStatus | None] = mapped_column(str_enum(WorkoutStatus, "workout_status"))
    note: Mapped[str] = mapped_column(String(NOTE_MAX_LENGTH), default="")
    # The local date the workout is open for: the day it started, or the day it was
    # reopened. Null once finished. An open workout is finished on its own once that
    # day is over.
    # (`dt.date`: inside the class, `date` is the column above.)
    open_on: Mapped[dt.date | None] = mapped_column(Date)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    sets: Mapped[list["WorkoutSet"]] = relationship(
        order_by="[WorkoutSet.exercise_index, WorkoutSet.set_index]",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class WorkoutSet(UUIDPrimaryKey, Base):
    __tablename__ = "workout_sets"
    __table_args__ = (UniqueConstraint("session_id", "exercise_index", "set_index"),)

    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workout_sessions.id", ondelete="CASCADE")
    )
    # Positions in the planned exercises and in the exercise's sets, from 0.
    exercise_index: Mapped[int] = mapped_column(Integer)
    set_index: Mapped[int] = mapped_column(Integer)
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    # What was actually done, when the member records it (#109); null otherwise.
    reps: Mapped[int | None] = mapped_column(Integer)
    weight_kg: Mapped[float | None] = mapped_column(Float)
    duration_seconds: Mapped[int | None] = mapped_column(Integer)


class PlanShift(UUIDPrimaryKey, Timestamps, Base):
    """A move of a program's plan pointer by whole weeks of workouts: its history."""

    __tablename__ = "plan_shifts"
    __table_args__ = (Index("ix_plan_shifts_program_id_date", "program_id", "date"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    program_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"))
    # The member's local date of the shift.
    date: Mapped[date] = mapped_column(Date)
    kind: Mapped[PlanShiftKind] = mapped_column(str_enum(PlanShiftKind, "plan_shift_kind"))
    # Workouts added to the pointer: negative back, positive forward, 0 for a declined
    # offer. Never takes the pointer below the first workout.
    workouts: Mapped[int] = mapped_column(Integer)
    # For a break: its length in days, from the last counted workout.
    break_days: Mapped[int | None] = mapped_column(Integer)
