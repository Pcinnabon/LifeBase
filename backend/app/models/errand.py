"""The section Personal: errands, chores and anything no other section owns.

An errand is the member's own or given to one of their friends. What a member sees is
decided in one place, services/errands/access.py.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum

ERRAND_TITLE_MAX_LENGTH = 200
ERRAND_NOTES_MAX_LENGTH = 2000
ERRAND_STEP_MAX_LENGTH = 200
ERRAND_LABEL_MAX_LENGTH = 40


class ErrandImportance(StrEnum):
    """How often to remind of it, from once to until it is done."""

    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"


class ErrandStatus(StrEnum):
    OPEN = "open"
    DONE = "done"
    # The member said "not this time".
    SKIPPED = "skipped"
    # The next one of the series came before this one was closed.
    MISSED = "missed"


class ErrandOrigin(StrEnum):
    USER = "user"
    ASSISTANT = "assistant"


class ErrandLabelIcon(StrEnum):
    """The sign of a label. A client that does not know one shows `tag`."""

    TAG = "tag"
    HOME = "home"
    FAMILY = "family"
    KIDS = "kids"
    PET = "pet"
    GARDEN = "garden"
    CAR = "car"
    REPAIR = "repair"
    TECH = "tech"
    CLOTHES = "clothes"
    SHOPPING = "shopping"
    GIFTS = "gifts"
    WORK = "work"
    STUDY = "study"
    PAPERS = "papers"
    OFFICES = "offices"
    MONEY = "money"
    CALLS = "calls"
    HEALTH = "health"
    SPORT = "sport"
    BEAUTY = "beauty"
    LEISURE = "leisure"
    HOBBY = "hobby"
    TRIP = "trip"


class ErrandSeries(UUIDPrimaryKey, Timestamps, Base):
    """What repeats: a rule and what every new errand is made of. A series has one open
    errand at most."""

    __tablename__ = "errand_series"

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # RFC 5545, the part services/errands/recurrence.py knows. Null: after it was done.
    rrule: Mapped[str | None] = mapped_column(String(120))
    # The next one comes so many days after the last was done.
    after_days: Mapped[int | None] = mapped_column(Integer)
    # The rule counts its intervals from here.
    starts_on: Mapped[date] = mapped_column(Date)
    until: Mapped[date | None] = mapped_column(Date)
    # ErrandContent (schemas/errands.py).
    content: Mapped[dict[str, Any]] = mapped_column(JSON)


class Errand(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "errands"
    __table_args__ = (
        Index("ix_errands_owner_user_id_status_on_date", "owner_user_id", "status", "on_date"),
        Index("ix_errands_assignee_user_id_status", "assignee_user_id", "status"),
        CheckConstraint("duration_min BETWEEN 1 AND 1440", name="errand_duration_range"),
    )

    owner_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # The friend it was given to; null: the owner does it.
    assignee_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    # That friend has said "I will".
    accepted: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    # Who said no last, for the owner to see.
    declined_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    title: Mapped[str] = mapped_column(String(ERRAND_TITLE_MAX_LENGTH))
    notes: Mapped[str] = mapped_column(String(ERRAND_NOTES_MAX_LENGTH), default="")
    importance: Mapped[ErrandImportance] = mapped_column(
        str_enum(ErrandImportance, "errand_importance")
    )
    status: Mapped[ErrandStatus] = mapped_column(str_enum(ErrandStatus, "errand_status"))
    # The day on the owner's calendar; null: some day.
    on_date: Mapped[date | None] = mapped_column(Date)
    # The moment, when it has a time of day.
    at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # How long it takes, when the member has said until what time. Moving it keeps this.
    duration_min: Mapped[int | None] = mapped_column(Integer)
    # It only takes up its hours, as work does: nobody marks it, it ends by itself.
    busy: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    # The day is the last one, not the day itself.
    deadline: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    series_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("errand_series.id", ondelete="SET NULL"), index=True
    )
    # The day by the rule of the series; moving the errand leaves it.
    occurs_on: Mapped[date | None] = mapped_column(Date)
    origin: Mapped[ErrandOrigin] = mapped_column(
        str_enum(ErrandOrigin, "errand_origin"), default=ErrandOrigin.USER
    )
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    closed_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )


class ErrandStep(UUIDPrimaryKey, Timestamps, Base):
    """A line of the checklist."""

    __tablename__ = "errand_steps"

    errand_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("errands.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(String(ERRAND_STEP_MAX_LENGTH))
    done: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())


class ErrandLabel(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "errand_labels"

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(ERRAND_LABEL_MAX_LENGTH))
    # A code of ErrandLabelIcon.
    icon: Mapped[str] = mapped_column(String(20))


class ErrandLabelLink(Base):
    __tablename__ = "errand_label_links"

    errand_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("errands.id", ondelete="CASCADE"), primary_key=True
    )
    label_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("errand_labels.id", ondelete="CASCADE"), primary_key=True, index=True
    )


class ErrandTemplate(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "errand_templates"

    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(ERRAND_TITLE_MAX_LENGTH))
    # ErrandContent with an optional `repeat` (schemas/errands.py).
    content: Mapped[dict[str, Any]] = mapped_column(JSON)
