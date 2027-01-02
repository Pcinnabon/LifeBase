"""The assistants a member has connected: making a key, agreeing to a link, seeing what each
of them did, disconnecting. For the member only: an assistant cannot reach any of it."""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import AssistantConnection, AssistantPermission
from app.schemas.assistants import (
    AssistantActionPage,
    AssistantActionResponse,
    AssistantConnectionPage,
    AssistantConnectionResponse,
    AssistantConnectionUpdate,
    AssistantKeyCreate,
    AssistantKeyCreated,
    AssistantRequestAnswer,
    AssistantRequestAnswered,
    AssistantRequestCheck,
    AssistantRequestResponse,
)
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.services.assistants import connections, sign_in
from app.services.assistants.guide import key_text

router = APIRouter(prefix="/assistant", tags=["assistants"])

Db = Annotated[Session, Depends(get_db)]
CurrentSettings = Annotated[Settings, Depends(get_settings)]
Responses = dict[int | str, dict[str, Any]]

NOT_FOUND: Responses = {
    404: {"model": ErrorResponse, "description": "No such connection of yours (code: not_found)"}
}
BAD_REQUEST: Responses = {
    400: {
        "model": ErrorResponse,
        "description": "The request of the assistant is not in order "
        "(code: assistant_request_invalid)",
    }
}


def _in_order(permissions: frozenset[AssistantPermission]) -> list[AssistantPermission]:
    return [one for one in AssistantPermission if one in permissions]


def _connection(row: AssistantConnection) -> AssistantConnectionResponse:
    return AssistantConnectionResponse(
        id=row.id,
        name=row.name,
        kind=row.kind,
        permissions=_in_order(row.permissions),
        created_at=row.created_at,
        last_used_at=row.last_used_at,
        expires_at=row.expires_at,
    )


def _own(db: Session, user: CurrentUser, connection_id: uuid.UUID) -> AssistantConnection:
    try:
        return connections.get_connection(db, user, connection_id)
    except connections.ConnectionMissingError:
        raise ApiError(404, ErrorCode.NOT_FOUND) from None


@router.get(
    "/connections",
    response_model=AssistantConnectionPage,
    operation_id="list_assistant_connections",
)
def list_mine(
    user: CurrentUser, page: Pagination, db: Db, settings: CurrentSettings
) -> AssistantConnectionPage:
    """The assistant you have connected: one at most."""
    rows, total = connections.list_connections(db, user, limit=page.limit, offset=page.offset)
    return AssistantConnectionPage(
        address=sign_in.mcp_address(settings),
        items=[_connection(row) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/connections",
    response_model=AssistantKeyCreated,
    status_code=201,
    operation_id="create_assistant_key",
)
def create_key(
    body: AssistantKeyCreate, user: CurrentUser, db: Db, settings: CurrentSettings
) -> AssistantKeyCreated:
    """Make a key for an assistant that cannot sign in by a link. The key and the text with it
    are in this answer only. It works for 90 days. A member has one assistant at a time: the
    one connected before is disconnected."""
    connection, key = connections.create_key(db, user, name=body.name, permissions=body.permissions)
    db.commit()
    return AssistantKeyCreated(
        connection=_connection(connection), key=key, text=key_text(user.locale, settings, key)
    )


@router.patch(
    "/connections/{connection_id}",
    response_model=AssistantConnectionResponse,
    operation_id="update_assistant_connection",
    responses=NOT_FOUND,
)
def change(
    connection_id: uuid.UUID, body: AssistantConnectionUpdate, user: CurrentUser, db: Db
) -> AssistantConnectionResponse:
    """Say anew what an assistant may do, without connecting it again. In force from its next
    request; what it has done stays."""
    connection = _own(db, user, connection_id)
    connections.change_permissions(connection, body.permissions)
    db.commit()
    return _connection(connection)


@router.delete(
    "/connections/{connection_id}",
    status_code=204,
    operation_id="delete_assistant_connection",
    responses=NOT_FOUND,
)
def disconnect(connection_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Disconnect an assistant: its next request is refused. What it has added stays. One you
    have just agreed to and that has not come yet is refused too."""
    _own(db, user, connection_id)
    connections.end_all(db, user.id)
    db.commit()
    return Response(status_code=204)


@router.get(
    "/connections/{connection_id}/actions",
    response_model=AssistantActionPage,
    operation_id="list_assistant_actions",
    responses=NOT_FOUND,
)
def list_actions(
    connection_id: uuid.UUID, user: CurrentUser, page: Pagination, db: Db
) -> AssistantActionPage:
    """What an assistant has changed or tried to in the last 90 days, the latest first."""
    connection = _own(db, user, connection_id)
    rows, total = connections.list_actions(
        db, user, connection, limit=page.limit, offset=page.offset
    )
    return AssistantActionPage(
        items=[AssistantActionResponse.model_validate(row) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


def _asked(body: AssistantRequestCheck, settings: Settings) -> sign_in.Asked:
    if settings.secret_key is None:
        raise ApiError(400, ErrorCode.ASSISTANT_REQUEST_INVALID)
    try:
        return sign_in.read_request(body.params, settings, settings.secret_key)
    except sign_in.RequestError:
        raise ApiError(400, ErrorCode.ASSISTANT_REQUEST_INVALID) from None


@router.post(
    "/requests/check",
    response_model=AssistantRequestResponse,
    operation_id="check_assistant_request",
    responses=BAD_REQUEST,
)
def check_request(
    body: AssistantRequestCheck, _user: CurrentUser, settings: CurrentSettings
) -> AssistantRequestResponse:
    """Who asks to be connected and what for. Stores nothing."""
    asked = _asked(body, settings)
    return AssistantRequestResponse(
        name=asked.client.name or asked.host,
        host=asked.host,
        local=asked.is_local,
        permissions=_in_order(asked.permissions),
    )


@router.post(
    "/requests",
    response_model=AssistantRequestAnswered,
    operation_id="answer_assistant_request",
    responses=BAD_REQUEST,
)
def answer_request(
    body: AssistantRequestAnswer, user: CurrentUser, db: Db, settings: CurrentSettings
) -> AssistantRequestAnswered:
    """Say yes, with the permissions you choose, or no. The website then sends you to `url`.
    When the assistant comes for its token, it takes the place of the one connected before."""
    asked = _asked(body, settings)
    if not body.permissions:
        return AssistantRequestAnswered(url=sign_in.refuse(asked, settings))
    url = sign_in.allow(db, user, asked, body.permissions, settings)
    db.commit()
    return AssistantRequestAnswered(url=url)
