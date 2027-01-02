"""What a tool of an assistant is. The tools themselves are in `catalog/`, a file for every
section; how they are called is in `tools.py`."""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Collection, Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from app.models import AssistantPermission
from app.services.assistants.access import OPERATIONS

if TYPE_CHECKING:
    from app.services.assistants.tools import Call

Arguments = Mapping[str, Any]


@dataclass(frozen=True)
class Result:
    status: int
    data: Any

    @property
    def is_error(self) -> bool:
        return self.status >= 400


def refused(status: int, code: str, meaning: str) -> Result:
    return Result(status, {"error": {"code": code}, "meaning": meaning})


@dataclass(frozen=True)
class Tool:
    """A tool is one operation of the API, or one of several (`choices`), or has code of its
    own (`run`), which asks the API too."""

    name: str
    description: str
    # Every one of them is needed. None at all: any assistant has it.
    permissions: tuple[AssistantPermission, ...] = ()
    # One of these is needed besides.
    any_of: tuple[AssistantPermission, ...] = ()
    operation: str | None = None
    # By the argument `action`.
    choices: Mapping[str, str] | None = None
    # Arguments an assistant does not get, wherever in the request they stand.
    hides: frozenset[str] = frozenset()
    # Arguments told in words only: their whole schema is long, and a guide describes them.
    in_words: Mapping[str, str] | None = None
    # The client chooses the id of the new record: done here, an assistant only makes it up.
    new_id: bool = False
    # How many records come when an assistant does not say: fewer where each is long.
    page: int | None = None
    schema: dict[str, Any] | None = None
    # Stops the call with an answer of its own, or lets it go on.
    before: Callable[[Call, Arguments], Awaitable[Result | None]] | None = None
    run: Callable[[Call, Arguments], Awaitable[Result]] | None = None

    def is_for(self, given: Collection[AssistantPermission]) -> bool:
        return all(one in given for one in self.permissions) and (
            not self.any_of or any(one in given for one in self.any_of)
        )

    @property
    def is_reading(self) -> bool:
        return all(one.is_reading for one in (*self.permissions, *self.any_of))

    @property
    def is_deleting(self) -> bool:
        return any(one.is_deleting for one in (*self.permissions, *self.any_of))


def over(name: str, operation: str, description: str, **more: Any) -> Tool:
    """A tool over one operation, with the permission that operation needs."""
    also = more.pop("also", ())
    return Tool(name, description, (OPERATIONS[operation], *also), operation=operation, **more)


def either(name: str, choices: dict[str, str], description: str, **more: Any) -> Tool:
    """A tool over operations that are alike: `action` says which."""
    needed = tuple(dict.fromkeys(OPERATIONS[one] for one in choices.values()))
    return Tool(name, description, needed, choices=choices, **more)


def takes(required: tuple[str, ...] = (), /, **properties: dict[str, Any]) -> dict[str, Any]:
    """The schema of a tool with code of its own."""
    return {
        "type": "object",
        "properties": properties,
        **({"required": list(required)} if required else {}),
        "additionalProperties": False,
    }


def text(description: str) -> dict[str, Any]:
    return {"type": "string", "description": description}


CONFIRM = text("From the first call, after the member's yes.")
