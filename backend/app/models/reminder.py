"""Reminders: what a member changed about them and how they answered. The reminders
themselves are not stored: they follow from the facts of the sections
(services/reminders/)."""

import uuid
from datetime import date
from enum import StrEnum

from sqlalchemy import Date, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UUIDPrimaryKey, str_enum

REMINDER_KIND_MAX_LENGTH = 60
REMINDER_REF_MAX_LENGTH = 100


class ReminderRepeat(StrEnum):
    DAILY = "daily"
    WEEKLY = "weekly"
    BIWEEKLY = "biweekly"
    MONTHLY = "monthly"


class ReminderImportance(StrEnum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"


class ReminderSetting(UUIDPrimaryKey, Timestamps, Base):
    """A kind of reminder the member has changed. No row, or null in it: the kind's own
    defaults."""

    __tablename__ = "reminder_settings"
    __table_args__ = (UniqueConstraint("user_id", "kind"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # A code of the registry (services/reminders/registry.py), "<section>.<name>". Plain
    # text, not a CHECK constraint: sections add kinds without migrations.
    kind: Mapped[str] = mapped_column(String(REMINDER_KIND_MAX_LENGTH))
    # The member's local date it was switched off on; null while it is on.
    off_since: Mapped[date | None] = mapped_column(Date)
    days: Mapped[int | None] = mapped_column(Integer)
    repeat: Mapped[ReminderRepeat | None] = mapped_column(
        str_enum(ReminderRepeat, "reminder_repeat")
    )
    # The first date of a repeating one: the day of the week and of the month follow from it.
    starts_on: Mapped[date | None] = mapped_column(Date)
    # Its place among the others. Never set for records: each has its own.
    importance: Mapped[ReminderImportance | None] = mapped_column(
        str_enum(ReminderImportance, "reminder_importance")
    )
    # Dates before this one are not asked about: it was off, or repeated otherwise.
    counted_from: Mapped[date | None] = mapped_column(Date)


class ReminderAnswer(UUIDPrimaryKey, Timestamps, Base):
    """ "Later", "not this time" or "never about this record"."""

    __tablename__ = "reminder_answers"
    __table_args__ = (UniqueConstraint("user_id", "kind", "ref"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(REMINDER_KIND_MAX_LENGTH))
    # The record of the section, as in the day plan; empty for a kind without records.
    ref: Mapped[str] = mapped_column(String(REMINDER_REF_MAX_LENGTH), default="")
    # The local date it may come back on; null: never.
    hidden_until: Mapped[date | None] = mapped_column(Date)
