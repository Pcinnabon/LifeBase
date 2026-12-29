"""Errands in the plan of a day (services/plan_contract.py).

An open errand stands in the plan of the person who has it: its owner or the friend it was
given to.
"""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Errand,
    ErrandLabel,
    ErrandLabelLink,
    ErrandStatus,
    ErrandStep,
    Section,
)
from app.schemas.errors import ErrorCode
from app.services.errands.errors import ErrandError
from app.services.plan_contract import PlanEntry, board

PREFIX = "errand:"


def ref_of(errand_id: uuid.UUID) -> str:
    return f"{PREFIX}{errand_id}"


def id_of(ref: str) -> uuid.UUID:
    try:
        return uuid.UUID(ref.removeprefix(PREFIX))
    except ValueError:
        raise ErrandError(ErrorCode.ERRAND_NOT_FOUND) from None


def publish(session: Session, errand: Errand) -> None:
    """Bring the plan in step with the errand, after any change of it."""
    plan = board()
    if plan is None:
        return
    session.flush()
    if errand.status is not ErrandStatus.OPEN:
        plan.remove(session, Section.PERSONAL, ref_of(errand.id))
        return
    plan.upsert(session, _entry(session, errand))


def withdraw(session: Session, errand_id: uuid.UUID) -> None:
    plan = board()
    if plan is not None:
        plan.remove(session, Section.PERSONAL, ref_of(errand_id))


def _entry(session: Session, errand: Errand) -> PlanEntry:
    total, done = session.execute(
        select(func.count(), func.count().filter(ErrandStep.done.is_(True))).where(
            ErrandStep.errand_id == errand.id
        )
    ).one()
    # Labels are the owner's own: a friend does not read them.
    labels = session.scalars(
        select(ErrandLabel.name)
        .join(ErrandLabelLink, ErrandLabelLink.label_id == ErrandLabel.id)
        .where(ErrandLabelLink.errand_id == errand.id)
        .order_by(ErrandLabel.name)
    )
    person_id = errand.assignee_user_id or errand.owner_user_id
    return PlanEntry(
        section=Section.PERSONAL,
        ref=ref_of(errand.id),
        user_ids=frozenset({person_id}),
        title=errand.title,
        importance=errand.importance.value,
        on_date=errand.on_date,
        start_at=errand.at,
        is_deadline=errand.deadline,
        labels=tuple(labels) if errand.assignee_user_id is None else (),
        owner_id=errand.owner_user_id,
        assignee_id=person_id,
        progress=(done, total) if total else None,
        path=f"/personal/errands/{errand.id}",
    )
