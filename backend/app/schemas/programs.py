"""Programs through the API: starting, changing, listing. The document itself is in
`schemas/program_document.py`.

Until the website's new Workouts pages replace the old ones (roadmap step 11.5, part 2),
answers also carry the fields those pages read, in the shape of format 1. Each is marked
"Old pages only" and goes away with them; `services/old_pages.py` fills them in.
"""

import uuid
from datetime import date, datetime
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models import ProgramStatus
from app.schemas.former_programs import AnyDefinition
from app.schemas.old_pages import PlanPosition, ProgramKind, UpcomingWorkout
from app.schemas.pagination import PageInfo
from app.schemas.program_document import ProgramDocument


class _Strict(BaseModel):
    # Unknown fields are mistakes (a typo, another format): reject them, never drop them.
    model_config = ConfigDict(extra="forbid")


Weekdays = Annotated[
    list[Annotated[int, Field(ge=1, le=7)]],
    Field(
        min_length=1,
        max_length=7,
        description="ISO weekdays (1 = Monday ... 7 = Sunday), each once.",
        examples=[[1, 3, 5]],
    ),
]


class _Schedule(_Strict):
    weekdays: Weekdays | None = None
    start_date: date | None = None

    @field_validator("weekdays", "start_date", mode="before")
    @classmethod
    def _null_is_not_a_value(cls, value: object) -> object:
        # Leaving a field out keeps it; a program always has days and a start date.
        if value is None:
            raise ValueError("must not be null")
        return value


class ProgramStart(_Strict):
    """Start training by a program, next to the member's others."""

    document: ProgramDocument | None = Field(
        default=None, description="The program: from the editor, a sample or `/programs/check`."
    )
    definition: AnyDefinition | None = Field(
        default=None, description="Old pages only: a document of format 1 instead."
    )
    weekdays: Weekdays
    start_date: date | None = Field(
        default=None, description="The member's local date; null for today."
    )

    @model_validator(mode="after")
    def _one_document(self) -> Self:
        if (self.document is None) == (self.definition is None):
            raise ValueError("send one document")
        return self


class ProgramChange(_Schedule):
    """Change an active program. Send only what changes. Past days stay planned as they
    were: the change is in force from today, or from `start_date`."""

    document: ProgramDocument | None = Field(
        default=None, description="The whole new document, from the editor or an assistant."
    )
    start_date: date | None = Field(
        default=None,
        description="The day the change is in force from: today or later. Days before it "
        "are free. While the program has no workouts, its start: any day.",
    )
    starts_over: bool = Field(
        default=False,
        description="Count the workouts from the first one again: for a new program from "
        "an assistant, or to repeat this one. The streak and the statistics go on.",
    )


class DefinitionReplace(_Strict):
    """Old pages only: a new document of format 1 for an active program."""

    definition: AnyDefinition
    weekdays: Weekdays | None = None


class ProgramRestore(_Schedule):
    """Bring an archived program back. Send only what changes: the days of the week stay
    as they were, and it starts today otherwise."""

    starts_over: bool = Field(
        default=False, description="Count the workouts from the first one again."
    )


class ProgramProgress(BaseModel):
    """How far the member is in the program, counted since it last started over."""

    done: int = Field(description="Workouts that counted (70% of the sets or more).")
    total: int | None = Field(description="The program's length in workouts; null for no end.")
    number: int = Field(
        description="The next workout's number, from 1; it starts at 1 again once the "
        "program goes round again."
    )
    over: bool = Field(
        description="Every workout of the program is done: it goes round again until the "
        "member takes the next program, repeats this one or archives it."
    )


class ComingWorkout(BaseModel):
    """A coming workout of an active program on its next scheduled day."""

    date: date
    workout_index: int
    workout_name: str
    variant_index: int
    letter_index: int | None = Field(
        description="The variant's place among those that take turns (0 is A); null when "
        "there is only one."
    )


class Streak(BaseModel):
    """Scheduled days in a row that counted (70% done). A day off the schedule or marked
    "I can't" never breaks a streak, and today does not until it is over."""

    current: int = Field(description="The streak up to today; 0 for an archived one.")
    best: int


class ProgramResponse(BaseModel):
    id: uuid.UUID
    status: ProgramStatus
    document: ProgramDocument
    minutes: list[list[int]] = Field(
        description="About how long each variant of each workout takes, in minutes."
    )
    weekdays: list[int]
    start_date: date = Field(description="The day the program started.")
    version_from: date = Field(
        description="The day the current document and days are in force from."
    )
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    progress: ProgramProgress
    coming: list[ComingWorkout] = Field(
        description="The next turn of every workout of the program, on their scheduled "
        "days; empty for an archived program."
    )
    streak: Streak
    has_former_phases: bool = Field(
        description="It was converted from a program of format 1 with several phases, "
        "which can be downloaded: `GET /programs/{id}/former-definition`."
    )

    kind: ProgramKind = Field(description="Old pages only.")
    definition: AnyDefinition = Field(description="Old pages only.")
    position: PlanPosition | None = Field(description="Old pages only.")
    upcoming: list[UpcomingWorkout] = Field(description="Old pages only.")


class ProgramSummary(BaseModel):
    """A program in a list: its name and schedule, without the document."""

    id: uuid.UUID
    name: str
    status: ProgramStatus
    workouts: int = Field(description="How many workouts take turns.")
    weekdays: list[int]
    start_date: date
    archived_at: datetime | None
    created_at: datetime
    progress: ProgramProgress
    streak: Streak

    kind: ProgramKind = Field(description="Old pages only.")
    position: PlanPosition | None = Field(description="Old pages only.")


class ProgramPage(PageInfo):
    items: list[ProgramSummary]


class ProgramSampleSummary(BaseModel):
    """A sample program: ready to look through and to start with `POST /programs`."""

    code: str
    document: ProgramDocument

    kind: ProgramKind = Field(description="Old pages only.")
    name: str
    description: str
    workouts_per_week: int | None = Field(description="Old pages only.")
    weeks: int | None = Field(description="Old pages only.")
