"""Whom a member may hand items to: the friends of LifeBase. When two of them part, what one
handed to the other goes back to its owner. Functions do not commit."""

import uuid

from sqlalchemy import and_, or_, update
from sqlalchemy.orm import Session

from app.models import User
from app.models.planner import PlanHandover, PlanItem, PlanStatus
from app.services.friends import list_people, on_leaving, on_parting
from app.services.planner.sections import link_of


class NotAFriendError(Exception):
    """No such person among the member's friends."""


def list_friends(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[User], int]:
    friends = list_people(session, user.id).friends
    return friends[offset : offset + limit], len(friends)


def check_friend(session: Session, user: User, person_id: uuid.UUID) -> None:
    if person_id not in {friend.id for friend in list_people(session, user.id).friends}:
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
    link_of(item).on_give(session, user, item)
    session.flush()


def _take_back(session: Session, one: uuid.UUID, other: uuid.UUID) -> None:
    """What the two handed to each other is its owner's again."""
    session.execute(
        update(PlanItem)
        .where(
            or_(
                and_(PlanItem.user_id == one, PlanItem.assignee_id == other),
                and_(PlanItem.user_id == other, PlanItem.assignee_id == one),
            )
        )
        .values(assignee_id=None, handover=None, handover_note="")
    )


on_parting(_take_back)


def _give_back(session: Session, user_id: uuid.UUID) -> None:
    """The member asked to delete their account: what friends handed to them is theirs again."""
    session.execute(
        update(PlanItem)
        .where(PlanItem.assignee_id == user_id, PlanItem.status == PlanStatus.PLANNED)
        .values(assignee_id=None, handover=None, handover_note="")
    )


on_leaving(_give_back)
