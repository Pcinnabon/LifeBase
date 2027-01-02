"""An assistant of the member's choice that works with LifeBase on their behalf: how it proves
who it is, and what it has changed. What it may do is not kept: it is the same for everybody
(services/assistants/access.py)."""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base
from app.models.common import CreatedAt, Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum

CONNECTION_NAME_MAX_LENGTH = 100


class ConnectionKind(StrEnum):
    # The member copied a key to the assistant.
    KEY = "key"
    # The assistant sent the member to the website, and they said yes there (OAuth).
    LINK = "link"


class AssistantConnection(UUIDPrimaryKey, Timestamps, Base):
    """One assistant of one member. Deleting the row disconnects it at once. Secrets are kept
    as SHA-256 hashes only: a copy of the database opens nothing."""

    __tablename__ = "assistant_connections"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(CONNECTION_NAME_MAX_LENGTH))
    kind: Mapped[ConnectionKind] = mapped_column(str_enum(ConnectionKind, "connection_kind"))
    # When the connection ends by itself; for a link every use of it moves this day.
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    last_used_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    # The key, or the access token of a link. Null: the assistant has not come for it yet.
    token_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    token_expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Only a link has the rest. The refresh token is replaced on every use; the one before
    # it, presented again, means that somebody has a copy.
    refresh_token_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    previous_refresh_token_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    refreshed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # The one-time code of OAuth, and what the assistant has to show together with it.
    code_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    code_challenge: Mapped[str | None] = mapped_column(String(128))
    client_hash: Mapped[str | None] = mapped_column(String(64))
    redirect_uri: Mapped[str | None] = mapped_column(String(500))


class AssistantAction(UUIDPrimaryKey, CreatedAt, Base):
    """A change an assistant has made or tried: which operation and how it ended, without
    what was in it."""

    __tablename__ = "assistant_actions"
    __table_args__ = (
        Index("ix_assistant_actions_connection_id_created_at", "connection_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    connection_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("assistant_connections.id", ondelete="CASCADE")
    )
    # The operation_id of the API, or what a tool has done with it, such as `give_to_friend`.
    operation: Mapped[str] = mapped_column(String(100))
    status_code: Mapped[int] = mapped_column(Integer)
    # The code of the question the member said yes to, where one was asked (tools.py).
    confirm: Mapped[str | None] = mapped_column(String(40))
