"""What a tool of an assistant is. The tools themselves are in `catalog/`, a file for every
section; how they are called is in `tools.py`."""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from app.services.assistants.access import OPERATIONS, Kind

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


class StoppedError(Exception):
    """Something refused a request in the middle of a tool: its answer is the tool's."""

    def __init__(self, answer: Result) -> None:
        super().__init__(answer.status)
        self.answer = answer


ASKS_FIRST = (
    " An answer with `confirm` means that nothing has changed yet: show the member what it says, "
    "and call again with the same arguments and `confirm` only after they say yes to exactly this."
)


@dataclass(frozen=True)
class Tool:
    """A tool is one operation of the API, or one of several (`choices`), or has code of its
    own (`run`), which asks the API too."""

    name: str
    description: str
    # Changes nothing.
    reads: bool = False
    operation: str | None = None
    # By the argument `action`.
    choices: Mapping[str, str] | None = None
    # Sections that have to be on besides the one of the operation.
    needs: tuple[str, ...] = ()
    # Arguments an assistant does not get, wherever in the request they stand.
    hides: frozenset[str] = frozenset()
    # Arguments told in words only: their whole schema is long, and a guide describes them.
    in_words: Mapping[str, str] | None = None
    # The client chooses the id of the new record: done here, an assistant only makes it up.
    new_id: bool = False
    # How many records come when an assistant does not say: fewer where each is long.
    page: int | None = None
    # What a long list leaves out of every record in it: another tool tells it about one.
    leaves_out: frozenset[str] = frozenset()
    schema: dict[str, Any] | None = None
    # Stops the call (`StoppedError`), or lets it go on.
    before: Callable[[Call, Arguments], Awaitable[None]] | None = None
    # What the member has to see and agree to first. Null: this call needs no yes.
    asks: Callable[[Call, Arguments], Awaitable[dict[str, Any] | Result | None]] | None = None
    # Most of its calls need no yes, so a chat does not warn about every one of them.
    asks_rarely: bool = False
    run: Callable[[Call, Arguments], Awaitable[Result]] | None = None

    @property
    def told(self) -> str:
        """The description with what is the same for every tool that asks first."""
        return self.description + (ASKS_FIRST if self.asks else "")


def over(name: str, operation: str, description: str, **more: Any) -> Tool:
    """A tool over one operation."""
    reads = OPERATIONS[operation].kind is Kind.READS
    return Tool(name, description, reads, operation=operation, **more)


def either(name: str, choices: dict[str, str], description: str, **more: Any) -> Tool:
    """A tool over operations that are alike: `action` says which."""
    reads = all(OPERATIONS[one].kind is Kind.READS for one in choices.values())
    return Tool(name, description, reads, choices=choices, **more)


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
