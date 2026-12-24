"""Invitations to a watchlist addressed to a member of LifeBase, without a link.

The owner picks a person they know or finds one by the exact nickname; the person sees the
invitation in their account and accepts or declines it. It waits until it expires. An
answered or revoked invitation is closed: nobody sees it any more and nobody is told about
a refusal. The owner may invite again, but only so many times within REPEAT_PERIOD.
While the account of the owner who invited is disabled or about to be deleted, its
invitations are not shown. Functions do not commit: the caller does.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import User, Watchlist, WatchlistInvitation, WatchlistMember
from app.models.common import utc_now
from app.services.invites import check_room
from app.services.people import find_by_username, get_person, is_known_to, is_reachable
from app.services.watchlists import get_membership, is_waiting, join_watchlist

# Invitations of one person by the same member are counted within this period.
REPEAT_PERIOD = timedelta(days=7)


class InvitationNotFoundError(Exception):
    """No such waiting invitation, or it is addressed to someone else."""


class AlreadyMemberError(Exception):
    """The person is in the watchlist already."""


class InvitedTooOftenError(Exception):
    """The member invited this person as many times within REPEAT_PERIOD as allowed."""


@dataclass(frozen=True)
class PersonToInvite:
    """A person as the owner of a watchlist sees them when inviting."""

    user: User
    # They share a watchlist with the owner, or one brought the other to LifeBase.
    is_known: bool
    is_member: bool
    # The invitation to this watchlist that waits for their answer.
    invitation: WatchlistInvitation | None


def _find_waiting(
    session: Session, watchlist_id: uuid.UUID, user_id: uuid.UUID, moment: datetime
) -> WatchlistInvitation | None:
    return session.scalars(
        select(WatchlistInvitation).where(
            WatchlistInvitation.watchlist_id == watchlist_id,
            WatchlistInvitation.user_id == user_id,
            *is_waiting(moment),
        )
    ).first()


def list_people_to_invite(
    session: Session,
    watchlist_id: uuid.UUID,
    owner_id: uuid.UUID,
    *,
    limit: int,
    offset: int,
    now: datetime | None = None,
) -> tuple[list[PersonToInvite], int]:
    """Whom the owner may invite without searching, and how many there are.

    First the people found by nickname whose invitation waits for an answer, then those
    the owner knows who are not in the watchlist; both by name.
    """
    moment = now or utc_now()
    known = is_known_to(owner_id)
    members = select(WatchlistMember.user_id).where(WatchlistMember.watchlist_id == watchlist_id)
    people = (
        select(User, WatchlistInvitation, known)
        .outerjoin(
            WatchlistInvitation,
            and_(
                WatchlistInvitation.user_id == User.id,
                WatchlistInvitation.watchlist_id == watchlist_id,
                *is_waiting(moment),
            ),
        )
        .where(
            is_reachable(),
            User.id.not_in(members),
            or_(known, WatchlistInvitation.id.is_not(None)),
        )
    )
    total = session.scalar(select(func.count()).select_from(people.subquery())) or 0
    rows = session.execute(
        people.order_by(known, User.display_name, User.id).limit(limit).offset(offset)
    ).all()
    return [
        PersonToInvite(user, is_known=bool(is_known), is_member=False, invitation=invitation)
        for user, invitation, is_known in rows
    ], total


def find_person_to_invite(
    session: Session,
    watchlist_id: uuid.UUID,
    owner_id: uuid.UUID,
    username: str,
    now: datetime | None = None,
) -> PersonToInvite:
    """The member with exactly this nickname, and whether they can be invited."""
    person = find_by_username(session, username)
    is_known = session.scalar(select(User.id).where(User.id == person.id, is_known_to(owner_id)))
    return PersonToInvite(
        person,
        is_known=is_known is not None,
        is_member=get_membership(session, watchlist_id, person.id) is not None,
        invitation=_find_waiting(session, watchlist_id, person.id, now or utc_now()),
    )


def invite_person(
    session: Session,
    watchlist_id: uuid.UUID,
    creator: User,
    user_id: uuid.UUID,
    *,
    lifetime: timedelta,
    max_open: int,
    max_members: int,
    max_repeats: int,
    now: datetime | None = None,
) -> WatchlistInvitation:
    """Invite a member to the watchlist; the one that already waits is returned as it is."""
    moment = now or utc_now()
    person = get_person(session, user_id)
    if get_membership(session, watchlist_id, person.id) is not None:
        raise AlreadyMemberError
    waiting = _find_waiting(session, watchlist_id, person.id, moment)
    if waiting is not None:
        return waiting
    check_room(session, watchlist_id, moment, max_open=max_open, max_members=max_members)
    recent = session.scalar(
        select(func.count())
        .select_from(WatchlistInvitation)
        .where(
            WatchlistInvitation.created_by == creator.id,
            WatchlistInvitation.user_id == person.id,
            WatchlistInvitation.created_at > moment - REPEAT_PERIOD,
        )
    )
    if (recent or 0) >= max_repeats:
        raise InvitedTooOftenError
    # An expired invitation is not closed yet and would hold the place of the new one.
    session.execute(
        update(WatchlistInvitation)
        .where(
            WatchlistInvitation.watchlist_id == watchlist_id,
            WatchlistInvitation.user_id == person.id,
            WatchlistInvitation.closed_at.is_(None),
            WatchlistInvitation.expires_at <= moment,
        )
        .values(closed_at=moment)
        .execution_options(synchronize_session=False)
    )
    invitation = WatchlistInvitation(
        watchlist_id=watchlist_id,
        user_id=person.id,
        created_by=creator.id,
        created_at=moment,
        expires_at=moment + lifetime,
    )
    try:
        with session.begin_nested():
            session.add(invitation)
    except IntegrityError:
        # The same person was invited at the same moment by another request.
        waiting = _find_waiting(session, watchlist_id, person.id, moment)
        if waiting is None:
            raise
        return waiting
    return invitation


def _close(
    session: Session, invitation_id: uuid.UUID, moment: datetime, **owned_by: uuid.UUID
) -> None:
    """Close a waiting invitation of this watchlist or person. One conditional UPDATE: of
    two answers at the same moment only the first counts."""
    result = session.execute(
        update(WatchlistInvitation)
        .where(WatchlistInvitation.id == invitation_id, *is_waiting(moment))
        .filter_by(**owned_by)
        .values(closed_at=moment)
        .execution_options(synchronize_session=False)
    )
    if getattr(result, "rowcount", 0) != 1:
        raise InvitationNotFoundError


def revoke_invitation(
    session: Session,
    watchlist_id: uuid.UUID,
    invitation_id: uuid.UUID,
    now: datetime | None = None,
) -> None:
    """Take back a waiting invitation to this watchlist: the person no longer sees it."""
    _close(session, invitation_id, now or utc_now(), watchlist_id=watchlist_id)


@dataclass(frozen=True)
class ReceivedInvitation:
    """An invitation as the invited person sees it."""

    invitation: WatchlistInvitation
    watchlist: Watchlist
    inviter: User
    member_count: int


def list_received(
    session: Session, user_id: uuid.UUID, *, limit: int, offset: int, now: datetime | None = None
) -> tuple[list[ReceivedInvitation], int]:
    """Invitations waiting for this person's answer, the first to expire first."""
    members = (
        select(func.count())
        .select_from(WatchlistMember)
        .where(WatchlistMember.watchlist_id == WatchlistInvitation.watchlist_id)
        .correlate(WatchlistInvitation)
        .scalar_subquery()
    )
    received = (
        select(WatchlistInvitation, Watchlist, User, members)
        .join(Watchlist, Watchlist.id == WatchlistInvitation.watchlist_id)
        .join(User, User.id == WatchlistInvitation.created_by)
        .where(
            WatchlistInvitation.user_id == user_id, *is_waiting(now or utc_now()), is_reachable()
        )
    )
    total = session.scalar(received.with_only_columns(func.count())) or 0
    rows = session.execute(
        received.order_by(WatchlistInvitation.expires_at, WatchlistInvitation.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return [ReceivedInvitation(*row) for row in rows], total


def accept_invitation(
    session: Session,
    invitation_id: uuid.UUID,
    user: User,
    *,
    max_members: int,
    now: datetime | None = None,
) -> WatchlistMember:
    """Join the watchlist by an invitation addressed to this person."""
    moment = now or utc_now()
    watchlist_id = session.scalar(
        select(WatchlistInvitation.watchlist_id)
        .join(User, User.id == WatchlistInvitation.created_by)
        .where(
            WatchlistInvitation.id == invitation_id,
            WatchlistInvitation.user_id == user.id,
            is_reachable(),
        )
    )
    if watchlist_id is None:
        raise InvitationNotFoundError
    _close(session, invitation_id, moment, user_id=user.id)
    return join_watchlist(session, watchlist_id, user, max_members=max_members, moment=moment)


def decline_invitation(
    session: Session, invitation_id: uuid.UUID, user_id: uuid.UUID, now: datetime | None = None
) -> None:
    _close(session, invitation_id, now or utc_now(), user_id=user_id)


def purge_closed(session: Session, now: datetime | None = None) -> int:
    """Delete answered, revoked and expired invitations that no longer count towards
    REPEAT_PERIOD."""
    moment = now or utc_now()
    result = session.execute(
        delete(WatchlistInvitation).where(
            WatchlistInvitation.created_at <= moment - REPEAT_PERIOD,
            or_(
                WatchlistInvitation.closed_at.is_not(None),
                WatchlistInvitation.expires_at <= moment,
                WatchlistInvitation.watchlist_id.is_(None),
            ),
        )
    )
    return int(getattr(result, "rowcount", 0) or 0)
