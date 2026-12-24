"""Invitations to watchlists addressed to a member: the owner's side and the person's."""

import uuid
from datetime import timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.routers.watchlists import OWNER_ONLY_RESPONSE, Ownership
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.invites import (
    InvitationCreate,
    InvitationPage,
    InvitationResponse,
    PersonToInvitePage,
    PersonToInviteResponse,
    SentInvitation,
)
from app.schemas.pagination import Pagination
from app.schemas.users import Username
from app.schemas.watchlists import WatchlistResponse
from app.services.invitations import (
    AlreadyMemberError,
    InvitationNotFoundError,
    InvitedTooOftenError,
    accept_invitation,
    decline_invitation,
    find_person_to_invite,
    invite_person,
    list_people_to_invite,
    list_received,
    revoke_invitation,
)
from app.services.one_time_links import InviteLimitError
from app.services.people import PersonNotFoundError
from app.services.watchlists import MemberLimitError, view_of

router = APIRouter(tags=["invitations"])
_limit_invites = limit_per_user("invites", lambda settings: settings.rate_limit_invites)
_limit_search = limit_per_user("people_search", lambda settings: settings.rate_limit_people_search)


def _not_found(what: str) -> dict[int | str, dict[str, Any]]:
    return {404: {"model": ErrorResponse, "description": what}}


NO_WATCHLIST = "No such watchlist, or not a member (code: watchlist_not_found)"
NO_INVITATION = "no waiting invitation with this ID (code: invitation_not_found)"


@router.get(
    "/watchlists/{watchlist_id}/people-to-invite",
    response_model=PersonToInvitePage,
    operation_id="list_people_to_invite",
    responses={**_not_found(NO_WATCHLIST), **OWNER_ONLY_RESPONSE},
)
def list_people(
    ownership: Ownership, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> PersonToInvitePage:
    """Whom you may invite to the watchlist without searching, by name (owner only).

    The people you know who are not in it, and everyone whose invitation to it waits for
    an answer.
    """
    people, total = list_people_to_invite(
        db, ownership.watchlist_id, ownership.user_id, limit=page.limit, offset=page.offset
    )
    return PersonToInvitePage(
        items=[PersonToInviteResponse.of(person) for person in people],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.get(
    "/watchlists/{watchlist_id}/people-to-invite/search",
    response_model=PersonToInviteResponse,
    operation_id="find_person_to_invite",
    dependencies=[Depends(_limit_search)],
    responses={
        **_not_found(f"{NO_WATCHLIST}; nobody has this nickname (code: person_not_found)"),
        **OWNER_ONLY_RESPONSE,
        **RATE_LIMIT_RESPONSE,
    },
)
def find_person(
    username: Annotated[Username, Query()],
    ownership: Ownership,
    db: Annotated[Session, Depends(get_db)],
) -> PersonToInviteResponse:
    """The member with exactly this nickname (owner only). Parts of a nickname find nobody."""
    try:
        person = find_person_to_invite(db, ownership.watchlist_id, ownership.user_id, username)
    except PersonNotFoundError:
        raise ApiError(404, ErrorCode.PERSON_NOT_FOUND) from None
    return PersonToInviteResponse.of(person)


@router.post(
    "/watchlists/{watchlist_id}/invitations",
    response_model=SentInvitation,
    status_code=201,
    operation_id="invite_person_to_watchlist",
    dependencies=[Depends(_limit_invites)],
    responses={
        **_not_found(f"{NO_WATCHLIST}; no such member (code: person_not_found)"),
        **OWNER_ONLY_RESPONSE,
        409: {
            "model": ErrorResponse,
            "description": "Already in the watchlist (code: already_watchlist_member); "
            "too many open links and invitations (code: invite_limit_reached); "
            "the watchlist is full (code: watchlist_member_limit_reached); "
            "you invited this person too often (code: person_invited_too_often)",
        },
        **RATE_LIMIT_RESPONSE,
    },
)
def invite(
    body: InvitationCreate,
    ownership: Ownership,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> SentInvitation:
    """Invite a member of LifeBase to the watchlist (owner only).

    They see it in their account for INVITE_LIFETIME_DAYS days. If their invitation is
    already waiting, it is returned and nothing changes.
    """
    try:
        invitation = invite_person(
            db,
            ownership.watchlist_id,
            user,
            body.user_id,
            lifetime=timedelta(days=settings.invite_lifetime_days),
            max_open=settings.max_open_invites_per_watchlist,
            max_members=settings.max_watchlist_members,
            max_repeats=settings.max_invitations_per_person,
        )
    except PersonNotFoundError:
        raise ApiError(404, ErrorCode.PERSON_NOT_FOUND) from None
    except AlreadyMemberError:
        raise ApiError(409, ErrorCode.ALREADY_WATCHLIST_MEMBER) from None
    except InviteLimitError:
        raise ApiError(409, ErrorCode.INVITE_LIMIT_REACHED) from None
    except MemberLimitError:
        raise ApiError(409, ErrorCode.WATCHLIST_MEMBER_LIMIT_REACHED) from None
    except InvitedTooOftenError:
        raise ApiError(409, ErrorCode.PERSON_INVITED_TOO_OFTEN) from None
    db.commit()
    return SentInvitation.of(invitation)


@router.delete(
    "/watchlists/{watchlist_id}/invitations/{invitation_id}",
    status_code=204,
    operation_id="revoke_watchlist_invitation",
    responses={**_not_found(f"{NO_WATCHLIST}; {NO_INVITATION}"), **OWNER_ONLY_RESPONSE},
)
def revoke(
    invitation_id: uuid.UUID, ownership: Ownership, db: Annotated[Session, Depends(get_db)]
) -> Response:
    """Take back a waiting invitation (owner only): the person no longer sees it."""
    try:
        revoke_invitation(db, ownership.watchlist_id, invitation_id)
    except InvitationNotFoundError:
        raise ApiError(404, ErrorCode.INVITATION_NOT_FOUND) from None
    db.commit()
    return Response(status_code=204)


@router.get("/invitations", response_model=InvitationPage, operation_id="list_my_invitations")
def list_mine(
    user: CurrentUser, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> InvitationPage:
    """Invitations that wait for your answer, the first to expire first."""
    received, total = list_received(db, user.id, limit=page.limit, offset=page.offset)
    return InvitationPage(
        items=[InvitationResponse.of(item) for item in received],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/invitations/{invitation_id}/accept",
    response_model=WatchlistResponse,
    operation_id="accept_invitation",
    responses={
        **_not_found("None addressed to you: " + NO_INVITATION),
        409: {
            "model": ErrorResponse,
            "description": "The watchlist is full (code: watchlist_member_limit_reached)",
        },
    },
)
def accept(
    invitation_id: uuid.UUID,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> WatchlistResponse:
    """Join the watchlist; the watchlist section is enabled for you."""
    try:
        membership = accept_invitation(
            db, invitation_id, user, max_members=settings.max_watchlist_members
        )
    except InvitationNotFoundError:
        raise ApiError(404, ErrorCode.INVITATION_NOT_FOUND) from None
    except MemberLimitError:
        raise ApiError(409, ErrorCode.WATCHLIST_MEMBER_LIMIT_REACHED) from None
    db.commit()
    return WatchlistResponse.of(view_of(db, membership))


@router.post(
    "/invitations/{invitation_id}/decline",
    status_code=204,
    operation_id="decline_invitation",
    responses=_not_found("None addressed to you: " + NO_INVITATION),
)
def decline(
    invitation_id: uuid.UUID, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Response:
    """Decline an invitation. The owner is not told, they only see that it is gone."""
    try:
        decline_invitation(db, invitation_id, user.id)
    except InvitationNotFoundError:
        raise ApiError(404, ErrorCode.INVITATION_NOT_FOUND) from None
    db.commit()
    return Response(status_code=204)
