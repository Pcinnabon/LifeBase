"""Links to a watchlist: one-time links that let a person join it.

A person who has no account yet signs up with the link and joins at once. What such links
share with the links to LifeBase is in services/one_time_links.py. An invitation addressed
to a member, without a link, is in services/invitations.py. Functions do not commit: the
caller does.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User, Watchlist, WatchlistInvitation, WatchlistInvite, WatchlistMember
from app.models.common import utc_now
from app.services.one_time_links import (
    InviteLimitError,
    InviteNotFoundError,
    find_open,
    hash_token,
    is_open,
    new_token,
    use,
)
from app.services.people import is_reachable
from app.services.watchlists import (
    MemberLimitError,
    get_membership,
    is_waiting,
    join_watchlist,
    member_count,
)


@dataclass(frozen=True)
class CreatedInvite:
    invite: WatchlistInvite
    # The secret part of the link; it exists only here, never in the database.
    token: str


def _open_links(session: Session, watchlist_id: uuid.UUID, moment: datetime) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(WatchlistInvite)
            .where(WatchlistInvite.watchlist_id == watchlist_id, *is_open(WatchlistInvite, moment))
        )
        or 0
    )


def check_room(
    session: Session, watchlist_id: uuid.UUID, moment: datetime, *, max_open: int, max_members: int
) -> None:
    """One more person may be invited, by a link or by an invitation: both count together."""
    if member_count(session, watchlist_id) >= max_members:
        raise MemberLimitError
    waiting = (
        session.scalar(
            select(func.count())
            .select_from(WatchlistInvitation)
            .join(User, User.id == WatchlistInvitation.user_id)
            # The owner does not see the invitation of a closed account and cannot revoke it.
            .where(
                WatchlistInvitation.watchlist_id == watchlist_id,
                *is_waiting(moment),
                is_reachable(),
            )
        )
        or 0
    )
    if _open_links(session, watchlist_id, moment) + waiting >= max_open:
        raise InviteLimitError


def create_invite(
    session: Session,
    watchlist: Watchlist,
    creator: User,
    *,
    lifetime: timedelta,
    max_open: int,
    max_members: int,
    now: datetime | None = None,
) -> CreatedInvite:
    """A new link to the watchlist, open for `lifetime`."""
    moment = now or utc_now()
    check_room(session, watchlist.id, moment, max_open=max_open, max_members=max_members)
    token = new_token()
    invite = WatchlistInvite(
        watchlist_id=watchlist.id,
        token_hash=hash_token(token),
        created_by=creator.id,
        expires_at=moment + lifetime,
    )
    session.add(invite)
    session.flush()
    return CreatedInvite(invite, token)


def list_open_invites(
    session: Session,
    watchlist_id: uuid.UUID,
    *,
    limit: int,
    offset: int,
    now: datetime | None = None,
) -> tuple[list[WatchlistInvite], int]:
    """The watchlist's open links, newest first, and how many there are."""
    moment = now or utc_now()
    invites = session.scalars(
        select(WatchlistInvite)
        .where(WatchlistInvite.watchlist_id == watchlist_id, *is_open(WatchlistInvite, moment))
        .order_by(WatchlistInvite.created_at.desc(), WatchlistInvite.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return list(invites), _open_links(session, watchlist_id, moment)


def revoke_invite(
    session: Session, watchlist_id: uuid.UUID, invite_id: uuid.UUID, now: datetime | None = None
) -> None:
    """Delete an open link of this watchlist."""
    invite = session.scalars(
        select(WatchlistInvite).where(
            WatchlistInvite.id == invite_id,
            WatchlistInvite.watchlist_id == watchlist_id,
            *is_open(WatchlistInvite, now or utc_now()),
        )
    ).first()
    if invite is None:
        raise InviteNotFoundError
    session.delete(invite)
    session.flush()


def accept_invite(
    session: Session,
    token: str,
    user: User,
    *,
    max_members: int,
    now: datetime | None = None,
) -> WatchlistMember:
    """Join the watchlist by an open link and enable the watchlist section.

    A person who is already a member stays one and the link stays open for someone else.
    """
    moment = now or utc_now()
    invite = find_open(session, WatchlistInvite, token, moment)
    existing = get_membership(session, invite.watchlist_id, user.id)
    if existing is not None:
        return existing
    # Used first: of two requests at the same moment the second finds no open link.
    use(session, invite, user.id, moment)
    return join_watchlist(
        session, invite.watchlist_id, user, max_members=max_members, moment=moment
    )
