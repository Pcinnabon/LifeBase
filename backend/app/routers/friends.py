"""Friends of a member: one list of people for every section."""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.friends import FriendFound, FriendPerson, FriendsResponse
from app.schemas.users import Username
from app.services import friends
from app.services.friends import AskedTooOftenError, FriendLimitError
from app.services.people import PersonNotFoundError, find_by_username, get_person

router = APIRouter(prefix="/friends", tags=["friends"])
Db = Annotated[Session, Depends(get_db)]
# Counted together with the searches and invitations of watchlists.
_limit_search = limit_per_user("people_search", lambda settings: settings.rate_limit_people_search)
_limit_requests = limit_per_user("invites", lambda settings: settings.rate_limit_invites)

NOBODY: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "Nobody (code: person_not_found)"}
}


@router.get("", response_model=FriendsResponse, operation_id="list_friends")
def list_my_friends(user: CurrentUser, db: Db) -> FriendsResponse:
    """Friends, open requests both ways and people to ask, each by name."""
    people = friends.list_people(db, user.id)
    return FriendsResponse(
        friends=[FriendPerson.of(one) for one in people.friends],
        received=[FriendPerson.of(one) for one in people.received],
        sent=[FriendPerson.of(one) for one in people.sent],
        known=[FriendPerson.of(one) for one in people.known],
    )


@router.get(
    "/search",
    response_model=FriendFound,
    operation_id="find_friend",
    dependencies=[Depends(_limit_search)],
    responses={**NOBODY, **RATE_LIMIT_RESPONSE},
)
def find_friend(
    username: Username,
    user: CurrentUser,
    db: Db,
) -> FriendFound:
    """The member with exactly this username, letter case ignored."""
    try:
        person = find_by_username(db, username)
    except PersonNotFoundError:
        raise ApiError(404, ErrorCode.PERSON_NOT_FOUND) from None
    if person.id == user.id:
        raise ApiError(404, ErrorCode.PERSON_NOT_FOUND)
    return FriendFound(
        person=FriendPerson.of(person), state=friends.state_of(db, user.id, person.id)
    )


@router.put(
    "/{person_id}",
    response_model=FriendFound,
    operation_id="add_friend",
    dependencies=[Depends(_limit_requests)],
    responses={
        **NOBODY,
        409: {
            "model": ErrorResponse,
            "description": (
                "Too many friends and requests (code: friend_limit_reached), or this person was "
                "asked too often (code: person_invited_too_often)"
            ),
        },
        **RATE_LIMIT_RESPONSE,
    },
)
def add_friend(
    person_id: uuid.UUID,
    user: CurrentUser,
    db: Db,
    settings: Annotated[Settings, Depends(get_settings)],
) -> FriendFound:
    """Ask a person to be friends, or accept their request."""
    try:
        state = friends.ask(
            db,
            user,
            person_id,
            max_friends=settings.max_friends,
            max_repeats=settings.max_invitations_per_person,
        )
        person = get_person(db, person_id)
    except PersonNotFoundError:
        raise ApiError(404, ErrorCode.PERSON_NOT_FOUND) from None
    except FriendLimitError:
        raise ApiError(409, ErrorCode.FRIEND_LIMIT_REACHED) from None
    except AskedTooOftenError:
        raise ApiError(409, ErrorCode.PERSON_INVITED_TOO_OFTEN) from None
    db.commit()
    return FriendFound(person=FriendPerson.of(person), state=state)


@router.delete("/{person_id}", status_code=204, operation_id="remove_friend", responses=NOBODY)
def remove_friend(person_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """End a friendship, take a request back or decline one. The other person is not
    told. What the two handed to each other goes back to its owner."""
    try:
        friends.part(db, user.id, person_id)
    except PersonNotFoundError:
        raise ApiError(404, ErrorCode.PERSON_NOT_FOUND) from None
    db.commit()
    return Response(status_code=204)
