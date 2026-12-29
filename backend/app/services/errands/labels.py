"""Labels of errands. They are the member's own: a friend who was given an errand does not
see its labels. A name is taken once, letter case ignored."""

import uuid
from collections.abc import Iterable, Sequence

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import Errand, ErrandLabel, ErrandLabelIcon, ErrandLabelLink, User
from app.schemas.errors import ErrorCode
from app.services.errands.access import listed, owned
from app.services.errands.errors import ErrandError


def _folded(name: str) -> str:
    # SQLite lowers only Latin letters, so names are compared here.
    return name.casefold()


def all_labels(session: Session, user: User) -> list[ErrandLabel]:
    """The member's labels by name. The limits keep this short."""
    rows = session.scalars(select(ErrandLabel).where(owned(user, ErrandLabel)))
    return sorted(rows, key=lambda label: (_folded(label.name), label.id))


def open_counts(session: Session, user: User) -> dict[uuid.UUID, int]:
    """How many errands of the lists carry each label."""
    rows = session.execute(
        select(ErrandLabelLink.label_id, func.count())
        .join(Errand, Errand.id == ErrandLabelLink.errand_id)
        .where(listed(user))
        .group_by(ErrandLabelLink.label_id)
    )
    return {label_id: count for label_id, count in rows}


def get_label(session: Session, user: User, label_id: uuid.UUID) -> ErrandLabel:
    label = session.scalars(
        select(ErrandLabel).where(ErrandLabel.id == label_id, owned(user, ErrandLabel))
    ).one_or_none()
    if label is None:
        raise ErrandError(ErrorCode.ERRAND_LABEL_NOT_FOUND)
    return label


def _check_name(
    session: Session, user: User, name: str, except_id: uuid.UUID | None = None
) -> None:
    for label in all_labels(session, user):
        if label.id != except_id and _folded(label.name) == _folded(name):
            raise ErrandError(ErrorCode.ERRAND_LABEL_EXISTS)


def create_label(
    session: Session,
    user: User,
    name: str,
    icon: ErrandLabelIcon,
    *,
    max_labels: int,
) -> ErrandLabel:
    count = session.scalar(
        select(func.count()).select_from(ErrandLabel).where(ErrandLabel.owner_user_id == user.id)
    )
    if (count or 0) >= max_labels:
        raise ErrandError(ErrorCode.ERRAND_LABEL_LIMIT_REACHED)
    _check_name(session, user, name)
    label = ErrandLabel(
        owner_user_id=user.id,
        name=name,
        icon=icon.value,
    )
    session.add(label)
    session.flush()
    return label


def update_label(
    session: Session,
    user: User,
    label: ErrandLabel,
    *,
    name: str | None,
    icon: ErrandLabelIcon | None,
) -> ErrandLabel:
    if name is not None:
        _check_name(session, user, name, except_id=label.id)
        label.name = name
    if icon is not None:
        label.icon = icon.value
    session.flush()
    return label


def set_labels(
    session: Session, user: User, errand: Errand, label_ids: Sequence[uuid.UUID]
) -> None:
    """Make these the labels of the errand."""
    mine = {label.id for label in all_labels(session, user)}
    wanted = set(label_ids)
    if not wanted <= mine:
        raise ErrandError(ErrorCode.ERRAND_LABEL_NOT_FOUND)
    session.execute(delete(ErrandLabelLink).where(ErrandLabelLink.errand_id == errand.id))
    session.add_all(ErrandLabelLink(errand_id=errand.id, label_id=one) for one in wanted)
    session.flush()


def labels_by_errand(
    session: Session, user: User, errand_ids: Iterable[uuid.UUID]
) -> dict[uuid.UUID, list[ErrandLabel]]:
    """The labels the member sees on these errands, by name."""
    found: dict[uuid.UUID, list[ErrandLabel]] = {}
    rows = session.execute(
        select(ErrandLabelLink.errand_id, ErrandLabel)
        .join(ErrandLabel, ErrandLabel.id == ErrandLabelLink.label_id)
        .where(ErrandLabelLink.errand_id.in_(list(errand_ids)), owned(user, ErrandLabel))
    )
    for errand_id, label in rows:
        found.setdefault(errand_id, []).append(label)
    for labels in found.values():
        labels.sort(key=lambda label: _folded(label.name))
    return found
