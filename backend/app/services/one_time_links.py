"""One-time invite links: what a link to a watchlist and a link to LifeBase have in common.

The token is a random secret shown once, to the person who creates the link; only its
SHA-256 hash is stored, so a copy of the database cannot be turned into working links.
A link is open while it is unused and not expired; revoking deletes it. Functions do not
commit: the caller does.
"""

import hashlib
import re
import secrets
import uuid
from datetime import datetime

from sqlalchemy import ColumnElement, delete, or_, select, update
from sqlalchemy.orm import Session

from app.models import AppInvite, User, WatchlistInvite
from app.models.common import utc_now
from app.models.invite import OneTimeLink
from app.services.people import is_reachable

# The website page that opens any invite link (web/src: route /invite/:token).
INVITE_PAGE_PATH = "/invite/"
# Shape of a token as new_token makes it; anything else is not looked up.
TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{20,100}$")

LINK_MODELS: tuple[type[AppInvite] | type[WatchlistInvite], ...] = (AppInvite, WatchlistInvite)


class InviteNotFoundError(Exception):
    """No open link with this token: unknown, used, revoked or expired."""


class InviteLimitError(Exception):
    """There are already as many open invites as the settings allow."""


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def is_open(model: type[OneTimeLink], moment: datetime) -> list[ColumnElement[bool]]:
    return [model.used_at.is_(None), model.expires_at > moment]


def find_open[LinkT: OneTimeLink](
    session: Session, model: type[LinkT], token: str, now: datetime | None = None
) -> LinkT:
    """The open link of this kind. While the account of the person who made it is disabled
    or about to be deleted, their links let nobody in."""
    link = session.scalars(
        select(model)
        .join(User, User.id == model.created_by)
        .where(
            model.token_hash == hash_token(token),
            is_reachable(),
            *is_open(model, now or utc_now()),
        )
    ).first()
    if link is None:
        raise InviteNotFoundError
    return link


def find_open_link(session: Session, token: str) -> AppInvite | WatchlistInvite:
    """The open link with this token, wherever it leads."""
    try:
        return find_open(session, AppInvite, token)
    except InviteNotFoundError:
        return find_open(session, WatchlistInvite, token)


def use(session: Session, link: OneTimeLink, user_id: uuid.UUID, moment: datetime) -> None:
    """Mark the link used with one conditional UPDATE, so two people who open the same
    link at once cannot both get in."""
    model = type(link)
    result = session.execute(
        update(model)
        .where(model.id == link.id, *is_open(model, moment))
        .values(used_by=user_id, used_at=moment)
        .execution_options(synchronize_session=False)
    )
    if getattr(result, "rowcount", 0) != 1:
        raise InviteNotFoundError
    session.refresh(link)


def used_by(session: Session, token: str, user_id: uuid.UUID) -> bool:
    """Whether this person has already come in by this link."""
    return any(
        session.scalar(
            select(model.id).where(model.token_hash == hash_token(token), model.used_by == user_id)
        )
        is not None
        for model in LINK_MODELS
    )


def purge_closed(session: Session, now: datetime | None = None) -> int:
    """Delete used and expired links; they can no longer let anyone in."""
    moment = now or utc_now()
    deleted = 0
    for model in LINK_MODELS:
        result = session.execute(
            delete(model).where(or_(model.used_at.is_not(None), model.expires_at <= moment))
        )
        deleted += int(getattr(result, "rowcount", 0) or 0)
    return deleted
