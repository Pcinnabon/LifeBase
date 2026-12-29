"""How a section and the task manager talk to each other.

A section owns its records and publishes what belongs into somebody's day: `upsert` puts it
there or updates it, `remove` takes it out. The pair (section, ref) is unique, so publishing
again never doubles anything. The task manager shows the entries and passes what the member
did there back to the section: `on_done`, `on_skip`, `on_move`. The section alone decides
what that means, for example what comes next in a series.

Everything runs in the caller's transaction and nothing here commits. While there is no
board (the task manager is not a part of this version), publishing does nothing.
"""

import uuid
from dataclasses import dataclass
from datetime import date, datetime
from typing import Protocol

from sqlalchemy.orm import Session

from app.models import Section, User


@dataclass(frozen=True)
class PlanEntry:
    section: Section
    # The section's own name of the record, for example "errand:<id>".
    ref: str
    # Whose plans it stands in.
    user_ids: frozenset[uuid.UUID]
    title: str
    # A code: low, normal or high. The board reminds by it.
    importance: str
    # The day, or null for "some day": the board does not place it but may offer it.
    on_date: date | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    # `on_date` is the last day to do it, not the day itself.
    is_deadline: bool = False
    duration_min: int | None = None
    labels: tuple[str, ...] = ()
    owner_id: uuid.UUID | None = None
    # Who does it.
    assignee_id: uuid.UUID | None = None
    progress: tuple[int, int] | None = None
    parent_ref: str | None = None
    # The page of the record on the website.
    path: str | None = None


class PlanBoard(Protocol):
    def upsert(self, session: Session, entry: PlanEntry) -> None: ...

    def remove(self, session: Session, section: Section, ref: str) -> None: ...


class PlannedSection(Protocol):
    """What a section answers when its entry was touched on the board."""

    def on_done(self, session: Session, user: User, ref: str) -> None: ...

    def on_skip(self, session: Session, user: User, ref: str) -> None: ...

    def on_move(
        self, session: Session, user: User, ref: str, on_date: date, start_at: datetime | None
    ) -> None: ...


_boards: list[PlanBoard] = []
_sections: dict[Section, PlannedSection] = {}


def register_board(board: PlanBoard) -> None:
    _boards[:] = [board]


def remove_board() -> None:
    _boards.clear()


def board() -> PlanBoard | None:
    return _boards[0] if _boards else None


def register_section(section: Section, handler: PlannedSection) -> None:
    _sections[section] = handler


def section_handler(section: Section) -> PlannedSection | None:
    return _sections.get(section)
