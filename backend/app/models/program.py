"""Training programs. Personal: every query filters by `user_id`.

One kind for everything: a morning routine, a strength plan with variants and stages. A
member trains by any number of active programs at once, each on its own days of the
week. Archiving a program keeps it with its statistics (logged workouts point to it).

What a program holds and its days of the week live in its versions, each with the days
it was in force. A change makes a new version from that day on, so past days stay
planned as they were: neither the streak nor the completion rate changes backwards.
The document itself (workouts, variants, stages, exercises, sets) is one JSON value,
checked by `schemas/program_document.py` before it is stored: it is always read and
written whole, and logged workouts keep their own copy of what was planned, so no query
needs a single exercise.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import JSON, Boolean, Date, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum


class ProgramStatus(StrEnum):
    # The member trains by it.
    ACTIVE = "active"
    # Finished or set aside; kept with its statistics.
    ARCHIVED = "archived"


class Program(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "programs"
    __table_args__ = (
        # "My programs", newest first, and the archive.
        Index("ix_programs_user_id_created_at", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[ProgramStatus] = mapped_column(str_enum(ProgramStatus, "program_status"))
    # When the program went to the archive; null while active.
    archived_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # The member's local date of the answer "keep it as it is" to the offer to make the
    # program easier after a break; the offer comes back only after a later break.
    break_kept_on: Mapped[date | None] = mapped_column(Date)
    # The document of format 1 the program was converted from, as it was: its phases can
    # still be downloaded. Null for a program that began in format 2.
    former_definition: Mapped[dict[str, Any] | None] = mapped_column(JSON, deferred=True)

    # Oldest first; there is always at least one.
    versions: Mapped[list["ProgramVersion"]] = relationship(
        order_by="[ProgramVersion.first_day, ProgramVersion.created_at]",
        cascade="all, delete-orphan",
        passive_deletes=True,
        lazy="selectin",
    )

    @property
    def current(self) -> "ProgramVersion":
        """The version in force (for an archived program, the last one)."""
        return self.versions[-1]

    @property
    def weekdays(self) -> list[int]:
        return self.current.weekdays

    @property
    def start_date(self) -> date:
        """The member's local date the program started on."""
        return self.versions[0].first_day

    @property
    def name(self) -> str:
        return str(self.current.document.get("name", ""))


class ProgramVersion(UUIDPrimaryKey, Timestamps, Base):
    """The program's document and days of the week in a period. Reached only through the
    member's own program."""

    __tablename__ = "program_versions"
    __table_args__ = (Index("ix_program_versions_program_id_first_day", "program_id", "first_day"),)

    program_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"))
    # A ProgramDocument. Loaded when read: the schedule of past days needs only the dates.
    document: Mapped[dict[str, Any]] = mapped_column(JSON, deferred=True)
    # The member's own schedule, not part of the document: ISO weekdays (1 = Monday ...
    # 7 = Sunday).
    weekdays: Mapped[list[int]] = mapped_column(JSON)
    # The member's local dates it is in force: from the first day to the last one, or
    # open-ended while the last day is null. Days between two versions, for example in
    # the archive, are planned by none. A version replaced on the day it began has no
    # days (the last one is before the first).
    first_day: Mapped[date] = mapped_column(Date)
    last_day: Mapped[date | None] = mapped_column(Date)
    # The count of workouts ("8 of 12") and the turns start over with this version. False
    # for an edit, which goes on from the same place.
    starts_over: Mapped[bool] = mapped_column(Boolean)
