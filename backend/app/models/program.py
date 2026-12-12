"""Workout programs. Personal: every query filters by `user_id`.

A member has at most one active program; replacing or stopping it moves it to the
archive, where it stays with its statistics (logged workouts will point to it). The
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
    # The program the member trains by; at most one per member.
    ACTIVE = "active"
    # Replaced or stopped; kept with its statistics.
    ARCHIVED = "archived"


class Program(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "programs"
    __table_args__ = (
        # "My programs", newest first, and the archive.
        Index("ix_programs_user_id_created_at", "user_id", "created_at"),
        # At most one active program per member, enforced by the database.
        Index(
            "uq_programs_one_active_per_user",
            "user_id",
            unique=True,
            sqlite_where=text("status = 'active'"),
            postgresql_where=text("status = 'active'"),
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[ProgramStatus] = mapped_column(str_enum(ProgramStatus, "program_status"))
    # The program document (schemas/programs.py ProgramDefinition), as the member
    # uploaded or edited it.
    definition: Mapped[dict[str, Any]] = mapped_column(JSON)
    # The member's own schedule, not part of the shareable document: ISO weekdays
    # (1 = Monday ... 7 = Sunday), as many as the program has workouts per week.
    weekdays: Mapped[list[int]] = mapped_column(JSON)
    # The member's local date the program starts on.
    start_date: Mapped[date] = mapped_column(Date)
    # When the program went to the archive; null while active.
    archived_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
