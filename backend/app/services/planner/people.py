"""The people a member may hand items to. LifeBase will get friends of its own, shared by
every section; until then this file stands in for them and knows only made-up accounts.
Everything about who may hand what to whom is asked here: when friends come, `_friends_of`
is all that changes (and what ends a friendship has to give the items back to their
owners). Functions do not commit."""

import uuid

from sqlalchemy import ColumnElement, and_, func, select
from sqlalchemy.orm import Session

from app.models import User
from app.models.planner import PlanHandover, PlanItem
from app.services.people import is_reachable

# Nobody can sign in with such an address: RFC 6761 keeps the domain for tests.
MADE_UP = "@example.test"


class NotAFriendError(Exception):
    """No such person among the member's friends."""


def _friends_of(user: User) -> ColumnElement[bool]:
    """Made-up accounts are friends of each other; a real member has none yet."""
    return and_(
        User.id != user.id,
        User.email.endswith(MADE_UP) if user.email.endswith(MADE_UP) else User.id.is_(None),
        is_reachable(),
    )


def list_friends(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[User], int]:
    condition = _friends_of(user)
    rows = session.scalars(
        select(User)
        .where(condition)
        .order_by(func.lower(User.display_name), User.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = session.scalar(select(func.count()).select_from(User).where(condition)) or 0
    return list(rows), total


def check_friend(session: Session, user: User, person_id: uuid.UUID) -> None:
    if session.scalar(select(User.id).where(User.id == person_id, _friends_of(user))) is None:
        raise NotAFriendError


def give(session: Session, user: User, item: PlanItem, person_id: uuid.UUID | None) -> None:
    """Hand an item over, or take it back with None."""
    if person_id is None or person_id == user.id:
        item.assignee_id = None
        item.handover = None
    else:
        check_friend(session, user, person_id)
        if item.assignee_id == person_id and item.handover is not PlanHandover.DECLINED:
            return
        item.assignee_id = person_id
        item.handover = PlanHandover.GIVEN
    item.handover_note = ""
    session.flush()
