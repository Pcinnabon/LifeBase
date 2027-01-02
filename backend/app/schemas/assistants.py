"""Assistants a member has connected to LifeBase."""

import uuid
from datetime import datetime
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.models import AssistantPermission, ConnectionKind
from app.models.assistant import CONNECTION_NAME_MAX_LENGTH
from app.schemas.pagination import PageInfo

ConnectionName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=CONNECTION_NAME_MAX_LENGTH),
]
Permissions = Annotated[set[AssistantPermission], Field(min_length=1)]


class AssistantConnectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    kind: ConnectionKind
    permissions: list[AssistantPermission] = Field(description="In the order of the enum.")
    created_at: datetime
    last_used_at: datetime | None = Field(description="Accurate to a minute; null: never.")
    expires_at: datetime = Field(description="For a link it moves with every use.")


class AssistantConnectionPage(PageInfo):
    address: str = Field(description="What a member gives an assistant to connect by a link.")
    items: list[AssistantConnectionResponse]


class AssistantKeyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: ConnectionName
    permissions: Permissions


class AssistantConnectionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    permissions: Permissions = Field(
        description="Everything it may do from now on. Reading comes with the others of its "
        "section."
    )


class AssistantKeyCreated(BaseModel):
    connection: AssistantConnectionResponse
    key: str = Field(description="Only in this answer: the server keeps a hash of it.")
    text: str = Field(
        description="Instructions with the key in them, in the member's language, to copy to "
        "the assistant."
    )


class AssistantActionResponse(BaseModel):
    """A change the assistant made or tried."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    created_at: datetime
    operation: str = Field(description="The operation of the API, such as `add_expense_receipts`.")
    status_code: int = Field(description="Below 400: it was done.")


class AssistantActionPage(PageInfo):
    items: list[AssistantActionResponse]


class AssistantRequestCheck(BaseModel):
    """The query of the page `/connect`, as the assistant sent it."""

    model_config = ConfigDict(extra="forbid")

    params: Annotated[
        dict[
            Annotated[str, StringConstraints(max_length=100)],
            Annotated[str, StringConstraints(max_length=5000)],
        ],
        Field(max_length=30),
    ]


class AssistantRequestResponse(BaseModel):
    """Who wants to be connected."""

    name: str = Field(description="What the assistant calls itself; nobody has checked it.")
    host: str = Field(description="Where the member goes back to: this is what to trust.")
    local: bool = Field(description="A program on the member's own computer.")
    permissions: list[AssistantPermission] = Field(description="What it asks for.")


class AssistantRequestAnswer(AssistantRequestCheck):
    permissions: set[AssistantPermission] = Field(
        description="What the member allows; empty: they said no."
    )


class AssistantRequestAnswered(BaseModel):
    url: str = Field(description="Where to send the member: back to the assistant.")


class AssistantTool(BaseModel):
    name: str
    description: str
    changes: bool = Field(description="It changes data; the others only read.")
    input_schema: dict[str, Any] = Field(description="JSON Schema of the arguments.")


class AssistantToolList(BaseModel):
    """For assistants that send plain requests; the others read the same over MCP."""

    rules: str
    items: list[AssistantTool]
