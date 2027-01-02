"""Connections of assistants: making and ending them, and finding out who is calling.

An assistant acts for the member who connected it, never for more than they allowed. Its
secrets look different from a session's token (`lbk_...` and the like), so a leaked one is
easy to recognize, and they are looked up by their hash. Functions do not commit.
"""

import hashlib
import secrets
import uuid
from collections.abc import Iterable
from contextvars import ContextVar
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy import ColumnElement, delete, func, or_, select
from sqlalchemy.orm import Session

from app.models import (
    AssistantAction,
    AssistantConnection,
    AssistantPermission,
    ConnectionKind,
    User,
)
from app.models.common import utc_now
from app.services.assistants.access import DIRECT, OPERATIONS, OWN_OPERATIONS

KEY_PREFIX = "lbk_"
ACCESS_PREFIX = "lba_"
PREFIXES = (KEY_PREFIX, ACCESS_PREFIX)

# A key nobody remembers ends by itself.
KEY_TTL = timedelta(days=90)
# "Last used" is accurate to a minute: not every request has to write it.
_TOUCH_EVERY = timedelta(minutes=1)
KEEP_ACTIONS = timedelta(days=90)

# Set by the tools around a request whose question has been answered (tools.py). It lives
# inside one request of this process, so nothing from outside can set it.
CONFIRMED: ContextVar[bool] = ContextVar("assistant_confirmed", default=False)
# Set by the tools around every request of theirs, in the same way.
BY_TOOL: ContextVar[bool] = ContextVar("assistant_by_tool", default=False)


class UnknownAssistantError(Exception):
    """No such connection: a wrong or old secret, or the member has disconnected it."""


class NotAllowedError(Exception):
    """The connection does not have this permission, or nobody may give it to one."""


class ConnectionMissingError(Exception):
    """No such connection of the member's."""


@dataclass(frozen=True)
class Caller:
    """The assistant a request comes from."""

    connection: AssistantConnection
    user: User
    # Kept apart for the log: it is written after the request, when its session may have been
    # rolled back and the two records can no longer be read.
    connection_id: uuid.UUID = field(init=False)
    user_id: uuid.UUID = field(init=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "connection_id", self.connection.id)
        object.__setattr__(self, "user_id", self.user.id)

    def may(self, operation: str) -> bool:
        """Deleting is open only to the tools that show first what would be gone. Most sections
        are open only to the tools at all: they leave out what is not for an assistant."""
        if operation in OWN_OPERATIONS:
            return True
        needed = OPERATIONS.get(operation)
        if needed is None or needed not in self.connection.permissions:
            return False
        if needed.is_deleting:
            return CONFIRMED.get()
        return needed.section in DIRECT or BY_TOOL.get()


def new_secret(prefix: str) -> str:
    return prefix + secrets.token_urlsafe(32)


def hash_secret(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def is_assistant_token(token: str) -> bool:
    return token.startswith(PREFIXES)


def scope_of(permissions: Iterable[AssistantPermission]) -> str:
    """In the order of the enum."""
    given = with_reading(permissions)
    return " ".join(one.value for one in AssistantPermission if one in given)


def with_reading(permissions: Iterable[AssistantPermission]) -> frozenset[AssistantPermission]:
    """Whoever may change or delete something in a section has to see it, too."""
    given = {*permissions}
    return frozenset(given | {AssistantPermission(f"{one.section}:read") for one in given})


def authenticate(session: Session, token: str) -> Caller:
    now = utc_now()
    connection = session.scalars(
        select(AssistantConnection).where(
            AssistantConnection.token_hash == hash_secret(token),
            or_(
                AssistantConnection.token_expires_at.is_(None),
                AssistantConnection.token_expires_at > now,
            ),
        )
    ).one_or_none()
    if connection is None or connection.expires_at <= now:
        raise UnknownAssistantError
    user = session.get_one(User, connection.user_id)
    if not user.is_active:
        raise UnknownAssistantError
    if connection.last_used_at is None or now - connection.last_used_at > _TOUCH_EVERY:
        connection.last_used_at = now
    return Caller(connection, user)


# ---- The member's side ----


def _connected(user: User) -> list[ColumnElement[bool]]:
    """A link the assistant has not come back for is not a connection yet."""
    return [
        AssistantConnection.user_id == user.id,
        AssistantConnection.token_hash.is_not(None),
        AssistantConnection.expires_at > utc_now(),
    ]


def list_connections(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[AssistantConnection], int]:
    where = _connected(user)
    total = session.scalar(select(func.count()).select_from(AssistantConnection).where(*where))
    rows = session.scalars(
        select(AssistantConnection)
        .where(*where)
        .order_by(AssistantConnection.created_at.desc(), AssistantConnection.id)
        .limit(limit)
        .offset(offset)
    )
    return list(rows), total or 0


def get_connection(session: Session, user: User, connection_id: uuid.UUID) -> AssistantConnection:
    found = session.scalars(
        select(AssistantConnection).where(
            AssistantConnection.id == connection_id,
            *_connected(user),
        )
    ).one_or_none()
    if found is None:
        raise ConnectionMissingError
    return found


def take_the_place(session: Session, connection: AssistantConnection) -> None:
    """A member has one assistant at a time: a new one that has come for its secret takes the
    place of the former, which is disconnected at once. A link the assistant never comes back
    for replaces nobody, and one the member agreed to earlier than to this one is off."""
    # Two that come at the same moment go one after another.
    session.get_one(User, connection.user_id, with_for_update=True)
    session.execute(
        delete(AssistantConnection).where(
            AssistantConnection.user_id == connection.user_id,
            AssistantConnection.id != connection.id,
            or_(
                AssistantConnection.token_hash.is_not(None),
                AssistantConnection.created_at <= connection.created_at,
            ),
        )
    )


def end_all(session: Session, user_id: uuid.UUID) -> None:
    """The member has no assistant any more, not even one that has yet to come for its token."""
    session.execute(delete(AssistantConnection).where(AssistantConnection.user_id == user_id))


def create_key(
    session: Session,
    user: User,
    *,
    name: str,
    permissions: Iterable[AssistantPermission],
) -> tuple[AssistantConnection, str]:
    """A connection and its key. The key is returned here once and never again."""
    key = new_secret(KEY_PREFIX)
    connection = AssistantConnection(
        user_id=user.id,
        name=name,
        kind=ConnectionKind.KEY,
        scope=scope_of(permissions),
        token_hash=hash_secret(key),
        expires_at=utc_now() + KEY_TTL,
    )
    session.add(connection)
    session.flush()
    take_the_place(session, connection)
    return connection, key


def change_permissions(
    connection: AssistantConnection, permissions: Iterable[AssistantPermission]
) -> None:
    """In force from the next request: what an assistant may do is read on every one."""
    connection.scope = scope_of(permissions)


def list_actions(
    session: Session, user: User, connection: AssistantConnection, *, limit: int, offset: int
) -> tuple[list[AssistantAction], int]:
    where = (
        AssistantAction.user_id == user.id,
        AssistantAction.connection_id == connection.id,
    )
    total = session.scalar(select(func.count()).select_from(AssistantAction).where(*where)) or 0
    rows = session.scalars(
        select(AssistantAction)
        .where(*where)
        .order_by(AssistantAction.created_at.desc(), AssistantAction.id)
        .limit(limit)
        .offset(offset)
    )
    return list(rows), total


def is_change(operation: str) -> bool:
    needed = OPERATIONS.get(operation)
    return needed is not None and not needed.is_reading


def purge(session: Session, now: datetime | None = None) -> int:
    """Delete connections that have ended and old notes about changes."""
    moment = now or utc_now()
    session.execute(
        delete(AssistantAction).where(AssistantAction.created_at < moment - KEEP_ACTIONS)
    )
    result = session.execute(
        delete(AssistantConnection).where(AssistantConnection.expires_at <= moment)
    )
    return int(getattr(result, "rowcount", 0) or 0)
