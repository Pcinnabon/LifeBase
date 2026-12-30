"""Templates: everything about an errand but its day, for the next time."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ErrandTemplate, User
from app.schemas.errands import (
    ErrandTemplateContent,
    ErrandTemplateResponse,
    ErrandTemplateSave,
    stored,
)
from app.schemas.errors import ErrorCode
from app.services.errands.access import owned
from app.services.errands.errors import ErrandError
from app.services.errands.labels import all_labels


def list_templates(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[ErrandTemplateResponse], int]:
    where = owned(user, ErrandTemplate)
    rows = session.scalars(
        select(ErrandTemplate)
        .where(where)
        .order_by(func.lower(ErrandTemplate.name), ErrandTemplate.id)
        .limit(limit)
        .offset(offset)
    )
    known = {label.id for label in all_labels(session, user)}
    total = session.scalar(select(func.count()).select_from(ErrandTemplate).where(where)) or 0
    return [_response(row, known) for row in rows], total


def _response(row: ErrandTemplate, known: set[uuid.UUID]) -> ErrandTemplateResponse:
    content = ErrandTemplateContent.model_validate(row.content)
    # Without the labels deleted since.
    content.label_ids = [one for one in content.label_ids if one in known]
    return ErrandTemplateResponse(id=row.id, name=row.name, content=content)


def response_of(session: Session, user: User, template: ErrandTemplate) -> ErrandTemplateResponse:
    return _response(template, {label.id for label in all_labels(session, user)})


def get_template(session: Session, user: User, template_id: uuid.UUID) -> ErrandTemplate:
    template = session.scalars(
        select(ErrandTemplate).where(ErrandTemplate.id == template_id, owned(user, ErrandTemplate))
    ).one_or_none()
    if template is None:
        raise ErrandError(ErrorCode.ERRAND_TEMPLATE_NOT_FOUND)
    return template


def _fill(session: Session, user: User, template: ErrandTemplate, data: ErrandTemplateSave) -> None:
    if not set(data.content.label_ids) <= {label.id for label in all_labels(session, user)}:
        raise ErrandError(ErrorCode.ERRAND_LABEL_NOT_FOUND)
    template.name = data.name
    template.content = stored(data.content)


def create_template(
    session: Session, user: User, data: ErrandTemplateSave, *, max_templates: int
) -> ErrandTemplate:
    count = session.scalar(
        select(func.count())
        .select_from(ErrandTemplate)
        .where(ErrandTemplate.owner_user_id == user.id)
    )
    if (count or 0) >= max_templates:
        raise ErrandError(ErrorCode.ERRAND_TEMPLATE_LIMIT_REACHED)
    template = ErrandTemplate(owner_user_id=user.id)
    _fill(session, user, template, data)
    session.add(template)
    session.flush()
    return template


def update_template(
    session: Session, user: User, template_id: uuid.UUID, data: ErrandTemplateSave
) -> ErrandTemplate:
    template = get_template(session, user, template_id)
    _fill(session, user, template, data)
    session.flush()
    return template
