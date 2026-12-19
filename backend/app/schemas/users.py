"""User data returned by the API."""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    computed_field,
    field_validator,
)

from app.models import Locale, Role, Section, Theme
from app.models.user import TIMEZONE_MAX_LENGTH
from app.services.avatars import avatar_url
from app.services.local_dates import is_valid_timezone
from app.services.profile import DefaultAvatar
from app.services.users import DISPLAY_NAME_MAX_LENGTH


class UserResponse(BaseModel):
    """The signed-in user's own profile."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    display_name: str
    username: str = Field(
        description="Unique nickname in lower case, shown to other people next to the name."
    )
    username_change_available_at: datetime | None = Field(
        description="From when the nickname can be changed again; null if it can be now."
    )
    locale: Locale
    timezone: str | None = Field(
        description="IANA time zone name; the member's local dates (workouts) follow it. "
        "null until a client sends one; the backend uses UTC meanwhile."
    )
    role: Role
    theme: Theme
    default_avatar: DefaultAvatar | None = Field(
        description="Code of the chosen default avatar picture; null if none is chosen."
    )
    avatar_token: str | None = Field(exclude=True)
    workout_program_order: list[uuid.UUID] = Field(
        description="Preferred program IDs, first to last. "
        "Ignore inactive IDs and append unranked programs."
    )
    enabled_sections: list[Section] = Field(
        description="Sections the user has turned on, in the portal's order; may be empty."
    )
    completed_section_setups: list[Section] = Field(
        description="Sections whose own first-use setup is done or skipped; a client shows "
        "a section's setup while the section is missing here."
    )
    onboarding_completed_at: datetime | None = Field(
        description="When the first-visit setup was finished; null shows the setup."
    )
    deletion_scheduled_at: datetime | None = Field(
        description="When the account will be deleted; null if no deletion is requested."
    )
    updated_at: datetime

    @computed_field(  # type: ignore[prop-decorator]  # pydantic's documented usage
        description="Address of the uploaded avatar picture, relative to the site; null if "
        "none. An uploaded picture and a default one are never set together."
    )
    @property
    def avatar_url(self) -> str | None:
        return avatar_url(self.avatar_token)


class DeletionRequest(BaseModel):
    """Confirms the deletion: the user types the email of their account."""

    model_config = ConfigDict(extra="forbid")

    confirm_email: str = Field(max_length=320)


class DeletionScheduled(BaseModel):
    deletion_scheduled_at: datetime


Username = Annotated[
    str,
    # The pattern is checked before the value is lower-cased, so it accepts both cases.
    StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[A-Za-z0-9_]{3,30}$"),
    Field(
        description="Latin letters, digits and underscores, 3-30 characters; case is ignored.",
        examples=["anna_smith"],
    ),
]


class UsernameAvailability(BaseModel):
    username: str = Field(description="The nickname as it would be stored (lower case).")
    available: bool = Field(description="Free for this user; their own nickname counts as free.")


def _check_timezone(name: str) -> str:
    if not is_valid_timezone(name):
        raise ValueError("unknown time zone")
    return name


TimeZoneName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=TIMEZONE_MAX_LENGTH),
    AfterValidator(_check_timezone),
    Field(description="A name from the IANA time zone database.", examples=["Europe/Berlin"]),
]


DisplayName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=DISPLAY_NAME_MAX_LENGTH)
]


class ProfileUpdate(BaseModel):
    """Fields the user may change in their own profile. Send only what changes.

    Email and role are not here on purpose: email comes from the sign-in provider,
    roles are changed only by administrators. Unknown fields are rejected.
    """

    model_config = ConfigDict(extra="forbid")

    display_name: DisplayName | None = None
    username: Username | None = Field(
        default=None,
        description="A new nickname. Free while onboarding; afterwards at most once in "
        "30 days (see username_change_available_at).",
    )
    locale: Locale | None = None
    timezone: TimeZoneName | None = Field(
        default=None,
        description="The member's time zone. Clients set it from the device when the "
        "profile has none and ask before replacing a different one.",
    )
    theme: Theme | None = None
    default_avatar: DefaultAvatar | None = Field(
        default=None, description="A default avatar code; null removes the choice."
    )
    workout_program_order: list[uuid.UUID] | None = Field(
        default=None,
        max_length=100,
        description="Active workout program IDs in preferred order. "
        "An empty list resets the order.",
    )

    @field_validator("workout_program_order")
    @classmethod
    def _unique_programs(cls, value: list[uuid.UUID]) -> list[uuid.UUID]:
        if len(value) != len(set(value)):
            raise ValueError("duplicate program")
        return value

    enabled_sections: list[Section] | None = Field(
        default=None,
        max_length=len(Section),
        description="The complete list of enabled sections; it replaces the current one.",
    )
    onboarding_completed: bool | None = Field(
        default=None, description="true when the first-visit setup is finished."
    )
    completed_section_setups: list[Section] | None = Field(
        default=None,
        max_length=len(Section),
        description="The complete list of sections whose setup is done; it replaces the "
        "current one.",
    )

    @field_validator(
        "display_name",
        "username",
        "locale",
        "timezone",
        "theme",
        "workout_program_order",
        "enabled_sections",
        "onboarding_completed",
        "completed_section_setups",
        mode="before",
    )
    @classmethod
    def _null_is_not_a_value(cls, value: object) -> object:
        # Leaving a field out keeps it; sending null would erase it, which is not allowed.
        if value is None:
            raise ValueError("must not be null")
        return value
