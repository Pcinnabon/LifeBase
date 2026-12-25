"""The people a member may hand items to: both agreed to it. Functions do not commit."""

import uuid

from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session

from app.models import User
from app.models.common import utc_now
from app.models.planner import PlanHandover, PlanItem, PlanPerson, PlanStatus
from app.services.people import get_person, is_known_to, is_reachable


class PersonNotKnownError(Exception):
    """They share no watchlist and did not bring each other in."""


class PersonNotLinkedError(Exception):
    """No such link, or the other person has not agreed."""


def _between(one: uuid.UUID, other: uuid.UUID) -> ColumnElement[bool]:
    return or_(
        and_(PlanPerson.user_id == one, PlanPerson.person_id == other),
        and_(PlanPerson.user_id == other, PlanPerson.person_id == one),
    )


def _link(session: Session, user: User, person_id: uuid.UUID) -> PlanPerson | None:
    return session.scalars(select(PlanPerson).where(_between(user.id, person_id))).first()


def list_links(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[PlanPerson], int]:
    condition = or_(PlanPerson.user_id == user.id, PlanPerson.person_id == user.id)
    rows = session.scalars(
        select(PlanPerson)
        .where(condition)
        .order_by(PlanPerson.created_at, PlanPerson.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = session.scalar(select(func.count()).select_from(PlanPerson).where(condition)) or 0
    return list(rows), total


def list_known(session: Session, user: User, *, limit: int, offset: int) -> tuple[list[User], int]:
    """People the member could ask: they know each other and are not linked yet."""
    linked = select(PlanPerson.person_id).where(PlanPerson.user_id == user.id)
    linked_me = select(PlanPerson.user_id).where(PlanPerson.person_id == user.id)
    condition = and_(
        is_known_to(user.id), is_reachable(), User.id.not_in(linked), User.id.not_in(linked_me)
    )
    rows = session.scalars(
        select(User)
        .where(condition)
        .order_by(func.lower(User.display_name), User.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = session.scalar(select(func.count()).select_from(User).where(condition)) or 0
    return list(rows), total


def ask(session: Session, user: User, person_id: uuid.UUID) -> PlanPerson:
    """Ask a known person; if they already asked, this is the agreement."""
    existing = _link(session, user, person_id)
    if existing is not None:
        if existing.person_id == user.id and existing.accepted_at is None:
            existing.accepted_at = utc_now()
            session.flush()
        return existing
    known = session.scalar(
        select(User.id).where(User.id == person_id, is_known_to(user.id), is_reachable())
    )
    if known is None:
        raise PersonNotKnownError
    row = PlanPerson(user_id=user.id, person_id=get_person(session, person_id).id)
    session.add(row)
    session.flush()
    session.refresh(row)
    return row


def agree(session: Session, user: User, person_id: uuid.UUID) -> PlanPerson:
    row = _link(session, user, person_id)
    if row is None or row.person_id != user.id:
        raise PersonNotLinkedError
    row.accepted_at = row.accepted_at or utc_now()
    session.flush()
    return row


def part(session: Session, user: User, person_id: uuid.UUID) -> None:
    """End the link or decline it. What is not done yet goes back to its owner."""
    row = _link(session, user, person_id)
    if row is None:
        raise PersonNotLinkedError
    for item in session.scalars(
        select(PlanItem).where(
            PlanItem.status == PlanStatus.PLANNED,
            or_(
                and_(PlanItem.user_id == user.id, PlanItem.assignee_id == person_id),
                and_(PlanItem.user_id == person_id, PlanItem.assignee_id == user.id),
            ),
        )
    ):
        item.assignee_id = None
        item.handover = None
        item.handover_note = ""
    session.delete(row)
    session.flush()


def check_linked(session: Session, user: User, person_id: uuid.UUID) -> None:
    row = _link(session, user, person_id)
    if row is None or row.accepted_at is None:
        raise PersonNotLinkedError


def give(session: Session, user: User, item: PlanItem, person_id: uuid.UUID | None) -> None:
    """Hand an item over, or take it back with None."""
    if person_id is None or person_id == user.id:
        item.assignee_id = None
        item.handover = None
    else:
        check_linked(session, user, person_id)
        if item.assignee_id == person_id and item.handover is not PlanHandover.DECLINED:
            return
        item.assignee_id = person_id
        item.handover = PlanHandover.GIVEN
    item.handover_note = ""
    session.flush()
