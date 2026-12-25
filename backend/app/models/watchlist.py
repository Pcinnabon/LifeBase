"""Watchlists: lists of titles shared by their members. Access goes through membership."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.common import CreatedAt, Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum
from app.models.invite import OneTimeLink

WATCHLIST_NAME_MAX_LENGTH = 100


class WatchlistRole(StrEnum):
    # Manages the watchlist and its people: rename, delete, invite, remove, transfer.
    OWNER = "owner"
    # Adds, edits and deletes entries and labels, rates. A "viewer" role may come later.
    MEMBER = "member"


class Watchlist(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "watchlists"

    # The owner, also stored as the member with the owner role; services/watchlists.py
    # keeps both in step. No ON DELETE CASCADE: before an owner's account is purged, the
    # watchlist passes to another member or is deleted (services/watchlists.py).
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(WATCHLIST_NAME_MAX_LENGTH))

    members: Mapped[list["WatchlistMember"]] = relationship(
        back_populates="watchlist", cascade="all, delete-orphan", passive_deletes=True
    )
    invites: Mapped[list["WatchlistInvite"]] = relationship(
        back_populates="watchlist", cascade="all, delete-orphan", passive_deletes=True
    )


class WatchlistMember(CreatedAt, Base):
    """A person in a watchlist. `created_at` is when they joined: the longest-standing
    member becomes the owner when the owner leaves or their account is purged."""

    __tablename__ = "watchlist_members"
    __table_args__ = (
        # "My watchlists": every list request starts from the user's memberships.
        Index("ix_watchlist_members_user_id", "user_id"),
    )

    watchlist_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("watchlists.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    role: Mapped[WatchlistRole] = mapped_column(str_enum(WatchlistRole, "watchlist_role"))

    watchlist: Mapped[Watchlist] = relationship(back_populates="members")


class WatchlistInvite(OneTimeLink, Base):
    """A one-time link that lets a person join a watchlist."""

    __tablename__ = "watchlist_invites"

    watchlist_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("watchlists.id", ondelete="CASCADE"), index=True
    )

    watchlist: Mapped[Watchlist] = relationship(back_populates="invites")


class WatchlistInvitation(UUIDPrimaryKey, Timestamps, Base):
    """An invitation to a watchlist addressed to a member of LifeBase.

    It waits for an answer until it expires. Accepting, declining and revoking set
    `closed_at`: a closed row is shown to nobody and stays only while it counts towards
    how often one person may be invited (services/invitations.py), then the daily cleanup
    job deletes it.
    """

    __tablename__ = "watchlist_invitations"
    __table_args__ = (
        # One waiting invitation per person and watchlist.
        Index(
            "uq_watchlist_invitations_waiting",
            "watchlist_id",
            "user_id",
            unique=True,
            sqlite_where=text("closed_at IS NULL"),
            postgresql_where=text("closed_at IS NULL"),
        ),
        # How often this person was invited by the same member.
        Index("ix_watchlist_invitations_created_by_user_id", "created_by", "user_id"),
    )

    # Null once the watchlist is deleted: the row still counts, so making a new watchlist
    # does not let the owner invite the same person again and again.
    watchlist_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("watchlists.id", ondelete="SET NULL")
    )
    # The person invited: "my invitations" start from here.
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    created_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    watchlist: Mapped[Watchlist | None] = relationship()
