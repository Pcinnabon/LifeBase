"""Friends: members of LifeBase who know each other in every section."""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import CreatedAt, UTCDateTime


class Friendship(CreatedAt, Base):
    """Two members and one row, whoever asked: the smaller id stands first.

    A request waits until it is accepted. A declined one keeps `declined_by`, also after it
    was taken back: the member who asked is never told, and asking again stays quiet. The one
    who declined may change their mind by asking themselves.
    """

    __tablename__ = "friendships"
    __table_args__ = (CheckConstraint("first_id < second_id", name="in_order"),)

    first_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    second_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    # Empty when a declined request was taken back.
    asked_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    accepted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    declined_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
