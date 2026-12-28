"""Friends through the API: the member's own list of people."""

import uuid
from typing import Self

from pydantic import BaseModel, Field

from app.models import User
from app.services.avatars import avatar_url
from app.services.friends import FriendState
from app.services.profile import DefaultAvatar


class FriendPerson(BaseModel):
    id: uuid.UUID
    display_name: str
    username: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None

    @classmethod
    def of(cls, user: User) -> Self:
        return cls(
            id=user.id,
            display_name=user.display_name,
            username=user.username,
            default_avatar=None
            if user.default_avatar is None
            else DefaultAvatar(user.default_avatar),
            avatar_url=avatar_url(user.avatar_token),
        )


class FriendFound(BaseModel):
    person: FriendPerson
    state: FriendState


class FriendsResponse(BaseModel):
    friends: list[FriendPerson]
    received: list[FriendPerson] = Field(description="They have asked and wait for an answer.")
    sent: list[FriendPerson] = Field(description="The member has asked and waits.")
    known: list[FriendPerson] = Field(
        description="People the member knows from a watchlist or an invitation, not asked yet."
    )
