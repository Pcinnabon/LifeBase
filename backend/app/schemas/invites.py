"""Invite links and invitations as the API shows them."""

import uuid
from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field

from app.models import User, WatchlistInvitation
from app.models.invite import OneTimeLink
from app.schemas.pagination import PageInfo
from app.services.avatars import avatar_url
from app.services.invitations import PersonToInvite, ReceivedInvitation
from app.services.profile import DefaultAvatar


class InviteResponse(BaseModel):
    """An open link, as the person who manages it sees it. The link is not shown again."""

    id: uuid.UUID
    created_at: datetime
    expires_at: datetime

    @classmethod
    def of(cls, invite: OneTimeLink) -> "InviteResponse":
        return cls(id=invite.id, created_at=invite.created_at, expires_at=invite.expires_at)


class InvitePage(PageInfo):
    items: list[InviteResponse]


class CreatedInviteResponse(InviteResponse):
    """A new invite with its link, shown only this once."""

    token: str = Field(description="The secret part of the link; only its hash is stored.")
    url: str = Field(description="The link to send: the website's invite page with the token.")


class Inviter(BaseModel):
    """The person who created the invite. Never the email."""

    display_name: str
    username: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None

    @classmethod
    def of(cls, user: User) -> "Inviter":
        return cls(
            display_name=user.display_name,
            username=user.username,
            default_avatar=None
            if user.default_avatar is None
            else DefaultAvatar(user.default_avatar),
            avatar_url=avatar_url(user.avatar_token),
        )


class InvitePreview(BaseModel):
    """What a signed-in person sees before accepting an invite."""

    watchlist_id: uuid.UUID
    watchlist_name: str
    member_count: int
    inviter: Inviter | None = Field(description="Null if that account no longer exists.")
    expires_at: datetime
    already_member: bool = Field(description="The signed-in user is already in the watchlist.")


class InviteKind(StrEnum):
    # The link lets a new person into LifeBase.
    APP = "app"
    # The link leads to a watchlist, and lets a new person into LifeBase as well.
    WATCHLIST = "watchlist"


class InviteSender(BaseModel):
    """What anybody who holds a working link sees, also before sign-in."""

    username: str = Field(description="The nickname of the person who sent the link.")
    kind: InviteKind


class InvitedPerson(BaseModel):
    """A person who signed up with one of your links. Never the email."""

    display_name: str
    username: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None
    joined_at: datetime

    @classmethod
    def of(cls, user: User) -> "InvitedPerson":
        return cls(**Inviter.of(user).model_dump(), joined_at=user.created_at)


class InvitedPersonPage(PageInfo):
    items: list[InvitedPerson]


class InvitationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: uuid.UUID = Field(description="The member of LifeBase to invite.")


class SentInvitation(BaseModel):
    """An invitation that waits for the person's answer, as the owner sees it."""

    id: uuid.UUID
    created_at: datetime
    expires_at: datetime

    @classmethod
    def of(cls, invitation: WatchlistInvitation) -> "SentInvitation":
        return cls(
            id=invitation.id, created_at=invitation.created_at, expires_at=invitation.expires_at
        )


class PersonToInviteResponse(BaseModel):
    """A member of LifeBase whom the owner may invite to the watchlist. Never the email."""

    user_id: uuid.UUID
    display_name: str
    username: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None
    is_known: bool = Field(
        description="You share a watchlist, or one of you signed up with the other's link."
    )
    is_member: bool = Field(description="Already in this watchlist.")
    invitation: SentInvitation | None = Field(
        description="The invitation to this watchlist that waits for an answer; null if none."
    )

    @classmethod
    def of(cls, person: PersonToInvite) -> "PersonToInviteResponse":
        return cls(
            user_id=person.user.id,
            **Inviter.of(person.user).model_dump(),
            is_known=person.is_known,
            is_member=person.is_member,
            invitation=None if person.invitation is None else SentInvitation.of(person.invitation),
        )


class PersonToInvitePage(PageInfo):
    items: list[PersonToInviteResponse]


class InvitationResponse(BaseModel):
    """An invitation addressed to the signed-in user."""

    id: uuid.UUID
    watchlist_id: uuid.UUID
    watchlist_name: str
    member_count: int
    inviter: Inviter
    created_at: datetime
    expires_at: datetime

    @classmethod
    def of(cls, received: ReceivedInvitation) -> "InvitationResponse":
        invitation = received.invitation
        return cls(
            id=invitation.id,
            watchlist_id=received.watchlist.id,
            watchlist_name=received.watchlist.name,
            member_count=received.member_count,
            inviter=Inviter.of(received.inviter),
            created_at=invitation.created_at,
            expires_at=invitation.expires_at,
        )


class InvitationPage(PageInfo):
    items: list[InvitationResponse]
