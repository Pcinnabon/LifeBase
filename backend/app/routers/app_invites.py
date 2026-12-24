"""Links to LifeBase: every member manages their own and sees who joined by them."""

import uuid
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.invites import (
    CreatedInviteResponse,
    InvitedPerson,
    InvitedPersonPage,
    InvitePage,
    InviteResponse,
)
from app.schemas.pagination import Pagination
from app.services.app_invites import create_app_invite, list_open_app_invites, revoke_app_invite
from app.services.one_time_links import INVITE_PAGE_PATH, InviteLimitError, InviteNotFoundError
from app.services.people import list_invited

router = APIRouter(prefix="/app-invites", tags=["invites"])
_limit_invites = limit_per_user("invites", lambda settings: settings.rate_limit_invites)


@router.get("", response_model=InvitePage, operation_id="list_app_invites")
def list_mine(
    user: CurrentUser, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> InvitePage:
    """Your open links to LifeBase, newest first. The links themselves are not shown again."""
    invites, total = list_open_app_invites(db, user.id, limit=page.limit, offset=page.offset)
    return InvitePage(
        items=[InviteResponse.of(invite) for invite in invites],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "",
    response_model=CreatedInviteResponse,
    status_code=201,
    operation_id="create_app_invite",
    dependencies=[Depends(_limit_invites)],
    responses={
        409: {
            "model": ErrorResponse,
            "description": "Too many open links (code: invite_limit_reached)",
        },
        **RATE_LIMIT_RESPONSE,
    },
)
def create(
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> CreatedInviteResponse:
    """Create a one-time link that lets one new person sign up.

    It works for INVITE_LIFETIME_DAYS days. The link is in this response only: the server
    keeps just a hash of it.
    """
    try:
        created = create_app_invite(
            db,
            user,
            lifetime=timedelta(days=settings.invite_lifetime_days),
            max_open=settings.max_open_app_invites,
        )
    except InviteLimitError:
        raise ApiError(409, ErrorCode.INVITE_LIMIT_REACHED) from None
    db.commit()
    return CreatedInviteResponse(
        **InviteResponse.of(created.invite).model_dump(),
        token=created.token,
        url=f"{settings.public_url}{INVITE_PAGE_PATH}{created.token}",
    )


@router.get("/people", response_model=InvitedPersonPage, operation_id="list_invited_people")
def list_people(
    user: CurrentUser, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> InvitedPersonPage:
    """People who signed up with your links, to LifeBase or to a watchlist, newest first."""
    people, total = list_invited(db, user.id, limit=page.limit, offset=page.offset)
    return InvitedPersonPage(
        items=[InvitedPerson.of(person) for person in people],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.delete(
    "/{invite_id}",
    status_code=204,
    operation_id="revoke_app_invite",
    responses={
        404: {
            "model": ErrorResponse,
            "description": "No open link of yours with this ID (code: invite_not_found)",
        }
    },
)
def revoke(
    invite_id: uuid.UUID, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Response:
    """Revoke your open link: it stops working."""
    try:
        revoke_app_invite(db, user.id, invite_id)
    except InviteNotFoundError:
        raise ApiError(404, ErrorCode.INVITE_NOT_FOUND) from None
    db.commit()
    return Response(status_code=204)
