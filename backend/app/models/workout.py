"""Logged workouts and their sets. Personal: every query filters by `user_id`.

A logged workout is one workout of a program on one of the member's local calendar
days. It keeps its own copy of what was planned (the workout, the variant, the stages
with their exercises and sets), so editing or replacing the program never changes
history. Its sets are rows of their own, ready for the actual reps, weight and time of a
set (#109) and for statistics.

The member's place in a program is not stored: it follows from the latest workout, so it
can never drift from the log. A day the member missed is a row too, with its reason and
no sets; a scheduled day with no row at all is simply missed.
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
    # At least 70% of the sets of the required stages were done: the workout counts and
    # the next one takes its turn.
    DONE = "done"
    # Fewer sets: the workout is repeated next time.
    PARTIAL = "partial"
    # A missed day. "I can't" (illness, travel, urgent matters): left out of the
    # completion rate, the streak stays.
    SKIPPED_UNABLE = "skipped_unable"
    # "I don't feel like it": a missed day like one without a reason.
    SKIPPED_UNWILLING = "skipped_unwilling"


# Statuses of a missed day: no workout took place.
SKIP_STATUSES = frozenset({WorkoutStatus.SKIPPED_UNABLE, WorkoutStatus.SKIPPED_UNWILLING})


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
    # The version of the program it was planned by.
    version_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("program_versions.id", ondelete="CASCADE")
    )
    # The member's local calendar date (services/local_dates.py).
    date: Mapped[date] = mapped_column(Date)
    # Whose turn it was, from 0 (services/program_plan.py): the workout and its variant
    # follow from it. It grows by more than one when the member chose another workout.
    sequence: Mapped[int] = mapped_column(Integer)
    # What was planned (schemas/workouts.py WorkoutPlan), copied when it started.
    planned: Mapped[dict[str, Any]] = mapped_column(JSON)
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
    # Positions from 0: of the exercise among those of all stages in order, and of the
    # set in the exercise.
    exercise_index: Mapped[int] = mapped_column(Integer)
    set_index: Mapped[int] = mapped_column(Integer)
    # A set of a required stage: it decides whether the workout counts.
    counts: Mapped[bool] = mapped_column(Boolean, default=True)
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    # What was actually done, when the member records it (#109); null otherwise.
    reps: Mapped[int | None] = mapped_column(Integer)
    weight_kg: Mapped[float | None] = mapped_column(Float)
    duration_seconds: Mapped[int | None] = mapped_column(Integer)
