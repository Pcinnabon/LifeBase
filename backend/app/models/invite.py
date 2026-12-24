"""One-time invite links: the columns every such link has, and the link to LifeBase."""

import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import CreatedAt, UTCDateTime, UUIDPrimaryKey


class OneTimeLink(UUIDPrimaryKey, CreatedAt):
    """A link that lets one person in until it expires.

    Only a hash of the link's token is stored: the token itself is shown once, to the
    person who creates the link. Using it sets `used_by` and `used_at`; revoking deletes
    the row. Used and expired links are deleted by the daily cleanup job.
    """

    # SHA-256 of the token, hex.
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    # The links of a purged account go with it.
    created_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    used_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class AppInvite(OneTimeLink, Base):
    """A link to LifeBase itself: a new person signs up with it and joins no watchlist."""

    __tablename__ = "app_invites"
