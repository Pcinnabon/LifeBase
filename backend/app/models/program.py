"""Workout programs and practices. Personal: every query filters by `user_id`.

A practice (morning exercises, stretching) is a program of its own kind: a checklist on
its own days, with no plan (no phases, no plan pointer, no shifts); the member picks its
full or short version each day. Both kinds share the log, the 70% rule, the timers, the
calendar, missed days and the archive.

A member trains by any number of active programs at once, each on its own days of the
week (for example strength on Monday, Wednesday and Friday, and sport-specific drills
on Tuesday and Thursday); each has its own plan position and statistics. Archiving a
program keeps it with its statistics (logged workouts will point to it). The
program itself (phases, day types, variants, exercises, loads, warmups) is one JSON
document, checked by `schemas/programs.py` before it is stored: it is always read and
written whole (an uploaded file, the editor), and logged workouts keep their own copy
of what was planned, so no query needs a single exercise.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import JSON, Date, ForeignKey, Index, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum


class ProgramStatus(StrEnum):
    # The member trains by it.
    ACTIVE = "active"
    # Finished or set aside; kept with its statistics.
    ARCHIVED = "archived"


class ProgramKind(StrEnum):
    # A plan of workouts: phases, day types, variants, the plan pointer.
    PROGRAM = "program"
    # A checklist on its own days, with a full and an optional short version.
    PRACTICE = "practice"


class Program(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "programs"
    __table_args__ = (
        # "My programs", newest first, and the archive.
        Index("ix_programs_user_id_created_at", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[ProgramKind] = mapped_column(
        str_enum(ProgramKind, "program_kind"),
        default=ProgramKind.PROGRAM,
        server_default=text("'program'"),
    )
    status: Mapped[ProgramStatus] = mapped_column(str_enum(ProgramStatus, "program_status"))
    # The document as the member uploaded or edited it: a ProgramDefinition or, for a
    # practice, a PracticeDefinition (schemas/programs.py).
    definition: Mapped[dict[str, Any]] = mapped_column(JSON)
    # The member's own schedule, not part of the shareable document: ISO weekdays
    # (1 = Monday ... 7 = Sunday), as many as the program has workouts per week; any
    # days for a practice.
    weekdays: Mapped[list[int]] = mapped_column(JSON)
    # The member's local date the program starts on.
    start_date: Mapped[date] = mapped_column(Date)
    # When the program went to the archive; null while active.
    archived_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
