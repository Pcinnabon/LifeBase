"""Links to LifeBase: any member lets one new person in with a one-time link.

The person signs up and joins no watchlist; whose link it was is remembered in
`User.invited_by` (services/sign_in.py). Functions do not commit: the caller does.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import AppInvite, User
from app.models.common import utc_now
from app.services.one_time_links import (
    InviteLimitError,
    InviteNotFoundError,
    hash_token,
    is_open,
    new_token,
)


@dataclass(frozen=True)
class CreatedAppInvite:
    invite: AppInvite
    # The secret part of the link; it exists only here, never in the database.
    token: str


def _open_count(session: Session, creator_id: uuid.UUID, moment: datetime) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(AppInvite)
            .where(AppInvite.created_by == creator_id, *is_open(AppInvite, moment))
        )
        or 0
    )


def create_app_invite(
    session: Session,
    creator: User,
    *,
    lifetime: timedelta,
    max_open: int,
    now: datetime | None = None,
) -> CreatedAppInvite:
    moment = now or utc_now()
    if _open_count(session, creator.id, moment) >= max_open:
        raise InviteLimitError
    token = new_token()
    invite = AppInvite(
        token_hash=hash_token(token), created_by=creator.id, expires_at=moment + lifetime
    )
    session.add(invite)
    session.flush()
    return CreatedAppInvite(invite, token)


def list_open_app_invites(
    session: Session, creator_id: uuid.UUID, *, limit: int, offset: int, now: datetime | None = None
) -> tuple[list[AppInvite], int]:
    """The member's open links, newest first, and how many there are."""
    moment = now or utc_now()
    invites = session.scalars(
        select(AppInvite)
        .where(AppInvite.created_by == creator_id, *is_open(AppInvite, moment))
        .order_by(AppInvite.created_at.desc(), AppInvite.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return list(invites), _open_count(session, creator_id, moment)


def revoke_app_invite(
    session: Session, creator_id: uuid.UUID, invite_id: uuid.UUID, now: datetime | None = None
) -> None:
    """Delete an open link of this member."""
    invite = session.scalars(
        select(AppInvite).where(
            AppInvite.id == invite_id,
            AppInvite.created_by == creator_id,
            *is_open(AppInvite, now or utc_now()),
        )
    ).first()
    if invite is None:
        raise InviteNotFoundError
    session.delete(invite)
    session.flush()
