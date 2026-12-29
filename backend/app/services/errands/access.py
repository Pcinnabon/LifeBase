"""Who sees an errand and what they may do with it: the only place that decides."""

import uuid

from sqlalchemy import ColumnElement, and_, or_, select
from sqlalchemy.orm import Session

from app.models import Errand, ErrandLabel, ErrandSeries, ErrandStatus, ErrandTemplate, User
from app.schemas.errors import ErrorCode
from app.services.errands.errors import ErrandError

type Owned = type[Errand] | type[ErrandSeries] | type[ErrandLabel] | type[ErrandTemplate]


def owned(user: User, model: Owned) -> ColumnElement[bool]:
    return model.owner_user_id == user.id


def visible(user: User) -> ColumnElement[bool]:
    """Errands the member sees: their own and those friends gave them."""
    return or_(owned(user, Errand), Errand.assignee_user_id == user.id)


def to_do(user: User) -> ColumnElement[bool]:
    """What the member does themselves: not what a friend has."""
    return or_(
        Errand.assignee_user_id == user.id,
        and_(owned(user, Errand), Errand.assignee_user_id.is_(None)),
    )


def asked(user: User) -> ColumnElement[bool]:
    """A friend gave it to the member and waits for an answer."""
    return and_(
        Errand.assignee_user_id == user.id,
        Errand.accepted.is_(False),
        Errand.status == ErrandStatus.OPEN,
    )


def listed(user: User) -> ColumnElement[bool]:
    """The open errands of every list. What a friend only asks for is not the member's yet and
    stands apart."""
    taken = and_(Errand.assignee_user_id == user.id, Errand.accepted.is_(True))
    return and_(Errand.status == ErrandStatus.OPEN, or_(owned(user, Errand), taken))


def get_errand(session: Session, user: User, errand_id: uuid.UUID) -> Errand:
    errand = session.scalars(
        select(Errand).where(Errand.id == errand_id, visible(user))
    ).one_or_none()
    if errand is None:
        raise ErrandError(ErrorCode.ERRAND_NOT_FOUND)
    return errand


def is_editor(user: User, errand: Errand) -> bool:
    return errand.owner_user_id == user.id


def is_closer(user: User, errand: Errand) -> bool:
    """One that was given away is closed by whoever has it."""
    return (errand.assignee_user_id or errand.owner_user_id) == user.id


def require_editor(user: User, errand: Errand) -> None:
    if not is_editor(user, errand):
        raise ErrandError(ErrorCode.ERRAND_NOT_ALLOWED)


def require_closer(user: User, errand: Errand) -> None:
    if not is_closer(user, errand):
        raise ErrandError(ErrorCode.ERRAND_NOT_ALLOWED)
