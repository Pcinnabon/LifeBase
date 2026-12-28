"""Other members as one member sees them: people they know, people they brought in and a
person found by the exact nickname.

Two members know each other when they are friends, when they share a watchlist or when one of
them signed up with the other's link. Accounts that are disabled or about to be deleted are
not shown.
"""

import uuid

from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.models import Friendship, HouseholdMember, User, WatchlistMember


class PersonNotFoundError(Exception):
    """No such member, or the account is disabled or about to be deleted."""


def is_reachable() -> ColumnElement[bool]:
    return and_(User.is_active, User.deletion_scheduled_at.is_(None))


def is_known_to(user_id: uuid.UUID) -> ColumnElement[bool]:
    """A condition on `User`: this person knows the member `user_id`."""
    mine = aliased(WatchlistMember)
    me = aliased(User)
    shares_a_watchlist = User.id.in_(
        select(WatchlistMember.user_id)
        .join(mine, mine.watchlist_id == WatchlistMember.watchlist_id)
        .where(mine.user_id == user_id)
    )
    brought_me_in = User.id.in_(
        select(me.invited_by).where(me.id == user_id, me.invited_by.is_not(None))
    )
    # One row for two members, so the other one stands on either side of it.
    is_friend = or_(
        User.id.in_(
            select(Friendship.second_id).where(
                Friendship.first_id == user_id, Friendship.accepted_at.is_not(None)
            )
        ),
        User.id.in_(
            select(Friendship.first_id).where(
                Friendship.second_id == user_id, Friendship.accepted_at.is_not(None)
            )
        ),
    )
    return and_(
        User.id != user_id,
        or_(shares_a_watchlist, User.invited_by == user_id, brought_me_in, is_friend),
    )


def shares_a_home_with(user_id: uuid.UUID) -> ColumnElement[bool]:
    """A condition on `User`: this person keeps Home and kitchen with the member."""
    mine = aliased(HouseholdMember)
    return and_(
        User.id != user_id,
        User.id.in_(
            select(HouseholdMember.user_id)
            .join(mine, mine.household_id == HouseholdMember.household_id)
            .where(mine.user_id == user_id)
        ),
    )


def get_person(session: Session, user_id: uuid.UUID) -> User:
    person = session.scalars(select(User).where(User.id == user_id, is_reachable())).first()
    if person is None:
        raise PersonNotFoundError
    return person


def find_by_username(session: Session, username: str) -> User:
    """The member with exactly this nickname, already in lower case."""
    person = session.scalars(select(User).where(User.username == username, is_reachable())).first()
    if person is None:
        raise PersonNotFoundError
    return person


def list_invited(
    session: Session, user_id: uuid.UUID, *, limit: int, offset: int
) -> tuple[list[User], int]:
    """The people who signed up with this member's links, newest first, and how many."""
    condition = and_(User.invited_by == user_id, is_reachable())
    people = session.scalars(
        select(User)
        .where(condition)
        .order_by(User.created_at.desc(), User.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = session.scalar(select(func.count()).select_from(User).where(condition)) or 0
    return list(people), total
