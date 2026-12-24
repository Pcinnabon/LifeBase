"""The section Health: body weight, one value per member and local calendar day, and the
goal. Personal."""

import uuid
from datetime import date

from sqlalchemy import Date, Float, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import Timestamps, UUIDPrimaryKey


class BodyWeight(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "body_weights"
    __table_args__ = (
        # One value per day; also the index for "my weights, newest first".
        UniqueConstraint("user_id", "date"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # The member's local calendar date (services/local_dates.py).
    date: Mapped[date] = mapped_column(Date)
    weight_kg: Mapped[float] = mapped_column(Float)


class BodyWeightGoal(UUIDPrimaryKey, Timestamps, Base):
    """The member's optional goal weight: at most one per member, no deadline."""

    __tablename__ = "body_weight_goals"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    weight_kg: Mapped[float] = mapped_column(Float)
