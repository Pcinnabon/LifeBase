"""Watchlists and their members: who may see and change what.

Everything is reached through membership: a person who is not a member of a watchlist
gets "not found", so its existence is not revealed. The owner is stored twice
(`Watchlist.owner_id` and the member with the owner role); only this module changes
them, always together. Functions do not commit: the caller does.
"""

import uuid
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import ColumnElement, delete, func, select, update
from sqlalchemy.orm import Session

from app.models import (
    Section,
    Title,
    TitleRating,
    TitleStatus,
    User,
    Watchlist,
    WatchlistInvitation,
    WatchlistMember,
    WatchlistRole,
)
from app.services.profile import open_section

# How many posters stand for a watchlist in the list of watchlists.
RECENT_POSTERS = 3


class WatchlistLimitError(Exception):
    """The user already owns as many watchlists as the settings allow."""


class MemberLimitError(Exception):
    """The watchlist already has as many members as the settings allow."""


class MemberNotFoundError(Exception):
    """The person is not a member of the watchlist."""


@dataclass(frozen=True)
class WatchlistView:
    """A watchlist as one of its members sees it."""

    watchlist: Watchlist
    my_role: WatchlistRole
    member_count: int
    # How many entries have each status; a status with no entries is missing.
    status_counts: dict[TitleStatus, int]
    # TMDB image paths of the newest entries that have a poster, the newest first.
    recent_posters: list[str] = field(default_factory=list)


def get_membership(
    session: Session, watchlist_id: uuid.UUID, user_id: uuid.UUID
) -> WatchlistMember | None:
    return session.get(WatchlistMember, (watchlist_id, user_id))


def member_count(session: Session, watchlist_id: uuid.UUID) -> int:
    return (
        session.scalar(
            select(func.count())
            .select_from(WatchlistMember)
            .where(WatchlistMember.watchlist_id == watchlist_id)
        )
        or 0
    )


def status_counts(
    session: Session, watchlist_ids: list[uuid.UUID]
) -> dict[uuid.UUID, dict[TitleStatus, int]]:
    """How many entries of each status the watchlists have, in one query."""
    counts: dict[uuid.UUID, dict[TitleStatus, int]] = {id_: {} for id_ in watchlist_ids}
    if watchlist_ids:
        for watchlist_id, status, count in session.execute(
            select(Title.watchlist_id, Title.status, func.count())
            .where(Title.watchlist_id.in_(watchlist_ids))
            .group_by(Title.watchlist_id, Title.status)
        ):
            counts[watchlist_id][TitleStatus(status)] = count
    return counts


def recent_posters(session: Session, watchlist_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[str]]:
    """The posters of the last entries added to each of the watchlists, in one query."""
    posters: dict[uuid.UUID, list[str]] = {id_: [] for id_ in watchlist_ids}
    if watchlist_ids:
        ranked = (
            select(
                Title.watchlist_id,
                Title.poster_path,
                func.row_number()
                .over(
                    partition_by=Title.watchlist_id,
                    order_by=(Title.created_at.desc(), Title.id.desc()),
                )
                .label("place"),
            )
            .where(Title.watchlist_id.in_(watchlist_ids), Title.poster_path.is_not(None))
            .subquery()
        )
        for watchlist_id, poster_path in session.execute(
            select(ranked.c.watchlist_id, ranked.c.poster_path)
            .where(ranked.c.place <= RECENT_POSTERS)
            .order_by(ranked.c.watchlist_id, ranked.c.place)
        ):
            posters[watchlist_id].append(poster_path)
    return posters


def view_of(session: Session, membership: WatchlistMember) -> WatchlistView:
    watchlist_id = membership.watchlist_id
    return WatchlistView(
        membership.watchlist,
        membership.role,
        member_count(session, watchlist_id),
        status_counts(session, [watchlist_id])[watchlist_id],
        recent_posters(session, [watchlist_id])[watchlist_id],
    )


def _check_owner_limit(session: Session, user_id: uuid.UUID, max_owned: int) -> None:
    owned = (
        session.scalar(
            select(func.count()).select_from(Watchlist).where(Watchlist.owner_id == user_id)
        )
        or 0
    )
    if owned >= max_owned:
        raise WatchlistLimitError


def create_watchlist(session: Session, owner: User, name: str, *, max_owned: int) -> WatchlistView:
    _check_owner_limit(session, owner.id, max_owned)
    watchlist = Watchlist(owner_id=owner.id, name=name)
    watchlist.members.append(WatchlistMember(user_id=owner.id, role=WatchlistRole.OWNER))
    session.add(watchlist)
    session.flush()
    return WatchlistView(watchlist, WatchlistRole.OWNER, 1, {})


def list_watchlists(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[WatchlistView], int]:
    """The user's watchlists, oldest first, and how many there are in total."""
    member_count = (
        select(func.count())
        .select_from(WatchlistMember)
        .where(WatchlistMember.watchlist_id == Watchlist.id)
        .correlate(Watchlist)
        .scalar_subquery()
    )
    rows = session.execute(
        select(Watchlist, WatchlistMember.role, member_count)
        .join(WatchlistMember, WatchlistMember.watchlist_id == Watchlist.id)
        .where(WatchlistMember.user_id == user.id)
        .order_by(Watchlist.created_at, Watchlist.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = (
        session.scalar(
            select(func.count())
            .select_from(WatchlistMember)
            .where(WatchlistMember.user_id == user.id)
        )
        or 0
    )
    ids = [watchlist.id for watchlist, _, _ in rows]
    counts = status_counts(session, ids)
    posters = recent_posters(session, ids)
    views = [
        WatchlistView(watchlist, role, count, counts[watchlist.id], posters[watchlist.id])
        for watchlist, role, count in rows
    ]
    return views, total


def is_waiting(moment: datetime) -> list[ColumnElement[bool]]:
    """The invitation has no answer yet, has not expired and still leads somewhere."""
    return [
        WatchlistInvitation.closed_at.is_(None),
        WatchlistInvitation.expires_at > moment,
        WatchlistInvitation.watchlist_id.is_not(None),
    ]


def join_watchlist(
    session: Session, watchlist_id: uuid.UUID, user: User, *, max_members: int, moment: datetime
) -> WatchlistMember:
    """Make an invited person a member and turn the watchlist section on for them.

    A member stays as they are. An invitation to the same watchlist that still waits is
    closed: whichever way they came in, there is nothing left to answer.
    """
    membership = get_membership(session, watchlist_id, user.id)
    if membership is None:
        if member_count(session, watchlist_id) >= max_members:
            raise MemberLimitError
        membership = WatchlistMember(
            watchlist_id=watchlist_id, user_id=user.id, role=WatchlistRole.MEMBER
        )
        session.add(membership)
        open_section(session, user, Section.WATCHLIST)
    session.execute(
        update(WatchlistInvitation)
        .where(
            WatchlistInvitation.watchlist_id == watchlist_id,
            WatchlistInvitation.user_id == user.id,
            WatchlistInvitation.closed_at.is_(None),
        )
        .values(closed_at=moment)
        .execution_options(synchronize_session=False)
    )
    session.flush()
    return membership


def leave_watchlist(session: Session, watchlist: Watchlist, user_id: uuid.UUID) -> None:
    """Take a person out of a watchlist.

    Their ratings in this watchlist go with them, so averages count current members
    only. When the owner leaves, the longest-standing member becomes the owner; when the
    last member leaves, the watchlist is deleted with everything in it.
    """
    membership = get_membership(session, watchlist.id, user_id)
    if membership is None:
        return
    was_owner = membership.role == WatchlistRole.OWNER
    session.execute(
        delete(TitleRating).where(
            TitleRating.user_id == user_id,
            TitleRating.title_id.in_(select(Title.id).where(Title.watchlist_id == watchlist.id)),
        )
    )
    session.delete(membership)
    session.flush()
    successor = session.scalars(
        select(WatchlistMember)
        .where(WatchlistMember.watchlist_id == watchlist.id)
        .order_by(WatchlistMember.created_at, WatchlistMember.user_id)
        .limit(1)
    ).first()
    if successor is None:
        session.delete(watchlist)
    elif was_owner:
        successor.role = WatchlistRole.OWNER
        watchlist.owner_id = successor.user_id
    session.flush()


def hand_over_watchlists(session: Session, user: User) -> None:
    """Before an account is purged: pass on or delete every watchlist the user owns.

    Memberships in other people's watchlists go away with the account (ON DELETE CASCADE).
    """
    owned = session.scalars(select(Watchlist).where(Watchlist.owner_id == user.id)).all()
    for watchlist in owned:
        leave_watchlist(session, watchlist, user.id)


def list_members(
    session: Session, watchlist_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[tuple[WatchlistMember, User]], int]:
    """The people in a watchlist in the order they joined, and how many there are."""
    rows = session.execute(
        select(WatchlistMember, User)
        .join(User, User.id == WatchlistMember.user_id)
        .where(WatchlistMember.watchlist_id == watchlist_id)
        .order_by(WatchlistMember.created_at, WatchlistMember.user_id)
        .limit(limit)
        .offset(offset)
    ).all()
    members = [(membership, user) for membership, user in rows]
    return members, member_count(session, watchlist_id)


def transfer_ownership(
    session: Session, watchlist: Watchlist, new_owner_id: uuid.UUID, *, max_owned: int
) -> None:
    """Make another member the owner; the previous owner stays as a member.

    The new owner's limit of owned watchlists applies, as if they created one. Handing
    the watchlist to the current owner changes nothing.
    """
    new_owner = get_membership(session, watchlist.id, new_owner_id)
    if new_owner is None:
        raise MemberNotFoundError
    if new_owner.role == WatchlistRole.OWNER:
        return
    _check_owner_limit(session, new_owner_id, max_owned)
    previous = get_membership(session, watchlist.id, watchlist.owner_id)
    if previous is not None:
        previous.role = WatchlistRole.MEMBER
    new_owner.role = WatchlistRole.OWNER
    watchlist.owner_id = new_owner_id
    session.flush()
