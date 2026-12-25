"""What members report: a problem or an idea, with photos."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum

APP_VERSION_MAX_LENGTH = 64
DEVICE_MAX_LENGTH = 500


class FeedbackKind(StrEnum):
    PROBLEM = "problem"
    IDEA = "idea"


class FeedbackMessage(UUIDPrimaryKey, Timestamps, Base):
    """A message to the people who run the server; its author does not see it again.

    A copy of the letter: closing the message, FEEDBACK_KEEP_DAYS or deleting the account
    removes it with its photos (services/feedback.py).
    """

    __tablename__ = "feedback_messages"
    __table_args__ = (Index("ix_feedback_messages_user_id_created_at", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[FeedbackKind] = mapped_column(str_enum(FeedbackKind, "feedback_kind"))
    text: Mapped[str] = mapped_column(Text)
    # The photos are files named after the message.
    photo_count: Mapped[int] = mapped_column(default=0)
    # Told by the client, so only good for reading: its version, the browser, system, screen.
    app_version: Mapped[str | None] = mapped_column(String(APP_VERSION_MAX_LENGTH))
    device: Mapped[str | None] = mapped_column(String(DEVICE_MAX_LENGTH))
    # When the letter went out; null while it waits (the daily job tries again).
    emailed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
