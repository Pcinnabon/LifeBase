"""Friends: members of LifeBase who know each other in every section."""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import CreatedAt, UTCDateTime, utc_now


class Friendship(CreatedAt, Base):
    """Two members and one row, whoever asked: the smaller id stands first.

    A request waits until it is accepted. One that was declined or taken back is closed and
    seen by neither of them; its row stays for a few days only to count how often the same
    person was asked.
    """

    __tablename__ = "friendships"
    __table_args__ = (CheckConstraint("first_id < second_id", name="in_order"),)

    first_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    second_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    asked_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    asked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
    # Requests of `asked_by` since `counted_from`, this one included.
    times: Mapped[int] = mapped_column(default=1)
    counted_from: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now)
    accepted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
