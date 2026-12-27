"""Connections of assistants: making and ending them, and finding out who is calling.

An assistant acts for the member who connected it, never for more than they allowed. Its
secrets look different from a session's token (`lbk_...` and the like), so a leaked one is
easy to recognize, and they are looked up by their hash. Functions do not commit.
"""

import hashlib
import secrets
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt
from pydantic import SecretStr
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
from app.services.assistants.access import OPERATIONS, OWN_OPERATIONS, UPLOAD_OPERATION

KEY_PREFIX = "lbk_"
ACCESS_PREFIX = "lba_"
UPLOAD_PREFIX = "lbu_"
PREFIXES = (KEY_PREFIX, ACCESS_PREFIX, UPLOAD_PREFIX)

UPLOAD_PASS_TTL = timedelta(minutes=15)
_UPLOAD_AUDIENCE = "lifebase-assistant-upload"
_ALGORITHM = "HS256"
# "Last used" is accurate to a minute: not every request has to write it.
_TOUCH_EVERY = timedelta(minutes=1)
KEEP_ACTIONS = timedelta(days=90)


class UnknownAssistantError(Exception):
    """No such connection: a wrong or old secret, or the member has disconnected it."""


class NotAllowedError(Exception):
    """The connection does not have this permission, or nobody may give it to one."""


class ConnectionLimitError(Exception):
    """The member has as many connections as allowed."""


class ConnectionMissingError(Exception):
    """No such connection of the member's."""


@dataclass(frozen=True)
class Caller:
    """The assistant a request comes from."""

    connection: AssistantConnection
    user: User
    # A pass for sending files opens this operation only.
    only: str | None = None

    def may(self, operation: str) -> bool:
        if self.only is not None:
            return operation == self.only
        if operation in OWN_OPERATIONS:
            return True
        needed = OPERATIONS.get(operation)
        return needed is not None and needed in self.connection.permissions


def new_secret(prefix: str) -> str:
    return prefix + secrets.token_urlsafe(32)


def hash_secret(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def is_assistant_token(token: str) -> bool:
    return token.startswith(PREFIXES)


def scope_of(permissions: Iterable[AssistantPermission]) -> str:
    """In the order of the enum. Whoever may change or delete has to see it, too."""
    given = {*permissions, AssistantPermission.EXPENSES_READ}
    return " ".join(one.value for one in AssistantPermission if one in given)


def authenticate(session: Session, token: str, secret_key: SecretStr) -> Caller:
    now = utc_now()
    if token.startswith(UPLOAD_PREFIX):
        connection = session.get(AssistantConnection, _connection_of_pass(token, secret_key))
        only = UPLOAD_OPERATION
        if connection is not None and OPERATIONS[UPLOAD_OPERATION] not in connection.permissions:
            connection = None
    else:
        only = None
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
    return Caller(connection, user, only)


# ---- A pass for sending files ----


def issue_upload_pass(connection: AssistantConnection, secret_key: SecretStr) -> str:
    """Lets a program send files for a quarter of an hour and do nothing else. An assistant
    that is connected by a link never sees its own token, but its shell can use this."""
    claims = {
        "sub": str(connection.id),
        "aud": _UPLOAD_AUDIENCE,
        "exp": utc_now() + UPLOAD_PASS_TTL,
    }
    return UPLOAD_PREFIX + jwt.encode(claims, secret_key.get_secret_value(), _ALGORITHM)


def _connection_of_pass(token: str, secret_key: SecretStr) -> uuid.UUID:
    try:
        claims = jwt.decode(
            token.removeprefix(UPLOAD_PREFIX),
            secret_key.get_secret_value(),
            algorithms=[_ALGORITHM],
            audience=_UPLOAD_AUDIENCE,
            options={"require": ["sub", "exp"]},
        )
        return uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError, TypeError) as error:
        raise UnknownAssistantError from error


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


def check_room(session: Session, user: User, most: int) -> None:
    if list_connections(session, user, limit=1, offset=0)[1] >= most:
        raise ConnectionLimitError


def create_key(
    session: Session,
    user: User,
    *,
    name: str,
    permissions: Iterable[AssistantPermission],
    lifetime: timedelta,
    most: int,
) -> tuple[AssistantConnection, str]:
    """A connection and its key. The key is returned here once and never again."""
    check_room(session, user, most)
    key = new_secret(KEY_PREFIX)
    connection = AssistantConnection(
        user_id=user.id,
        name=name,
        kind=ConnectionKind.KEY,
        scope=scope_of(permissions),
        token_hash=hash_secret(key),
        expires_at=utc_now() + lifetime,
    )
    session.add(connection)
    session.flush()
    return connection, key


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
    return OPERATIONS.get(operation, AssistantPermission.EXPENSES_READ) is not (
        AssistantPermission.EXPENSES_READ
    )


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
