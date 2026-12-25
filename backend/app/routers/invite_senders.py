"""Who sent an invite link, for a visitor who has not signed in yet.

Public (agreed on 2026-12-25): the answer needs a working link, whose token cannot be
guessed, and is only the nickname of the sender and the kind of the link.
"""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_client
from app.models import AppInvite, User
from app.routers.invites import INVITE_NOT_FOUND_RESPONSE
from app.schemas.errors import ErrorCode
from app.schemas.invites import InviteKind, InviteSender
from app.services.one_time_links import InviteNotFoundError, find_open_link

router = APIRouter(prefix="/invites", tags=["invites"])
_limit_views = limit_per_client("invite_views", lambda settings: settings.rate_limit_invite_views)


@router.get(
    "/{token}/sender",
    response_model=InviteSender,
    operation_id="get_invite_sender",
    dependencies=[Depends(_limit_views)],
    responses={**INVITE_NOT_FOUND_RESPONSE, **RATE_LIMIT_RESPONSE},
)
def get_sender(token: str, db: Annotated[Session, Depends(get_db)]) -> InviteSender:
    """Whose link this is and what it is for. Opening it does not use the link up."""
    try:
        link = find_open_link(db, token)
    except InviteNotFoundError:
        raise ApiError(404, ErrorCode.INVITE_NOT_FOUND) from None
    return InviteSender(
        username=db.get_one(User, link.created_by).username,
        kind=InviteKind.APP if isinstance(link, AppInvite) else InviteKind.WATCHLIST,
    )
