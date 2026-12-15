"""Workout programs through the API, and the program document itself.

The document (`ProgramDefinition`) is what a member uploads, downloads as a JSON file,
builds in the editor or gets from an AI assistant: format "lifebase.program",
version 1, described in docs/program-format.md. It holds no personal schedule (days
of the week, start date), so a file can be passed to another person.

How a program runs:
- Workouts follow one another in order; a program week is `workouts_per_week`
  workouts, whatever calendar days they fall on. Phases cover program weeks in order;
  after the last week the last phase repeats.
- Day types take turns workout by workout (A, B, C, A, ...). Each day type has one or
  more variants; they take turns week by week (week 1 the first variant, week 2 the
  second, ...), so the exercises change while the load grows by phase.
- Every exercise has one load per phase. A load is structured (sets, reps from-to,
  weight, duration, rest, per side) so clients can run timers and show it in the
  member's language, plus a short free-text note ("from the knees").
- Warmup items are a checklist: a common part per day type and extra items per
  variant.

A practice (`PracticeDefinition`, format "lifebase.practice") is a simpler document: a
checklist of items with an optional short version, done on the member's chosen days.
The backend runs it as a one-day program (`as_program`), so both kinds share the log,
the 70% rule, the timers and the calendar.
"""

import datetime as dt
import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Discriminator,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models import PlanShiftKind, ProgramKind, ProgramStatus
from app.schemas.pagination import PageInfo

PROGRAM_FORMAT = "lifebase.program"
PROGRAM_FORMAT_VERSION = 1

MAX_PHASES = 12
MAX_TOTAL_WEEKS = 104
MAX_DAY_TYPES = 7
MAX_VARIANTS = 10
MAX_EXERCISES = 30
MAX_WARMUP_ITEMS = 30
MAX_PRACTICE_ITEMS = 40


def _text(max_length: int, *, min_length: int = 0) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


Name = Annotated[str, _text(100, min_length=1)]
Tip = Annotated[str, _text(500)]
Note = Annotated[str, _text(100)]
Focus = Annotated[str, _text(200)]
PhaseNote = Annotated[str, _text(500)]
Description = Annotated[str, _text(4000)]


class _Strict(BaseModel):
    # Unknown fields are mistakes (a typo, another format): reject them, never drop them.
    model_config = ConfigDict(extra="forbid")


class Dose(_Strict):
    """How much of something to do once: repetitions, a duration, or both, per side if
    `per_side`; a weight; a note for anything else ("from the knees", "band")."""

    reps_min: int | None = Field(default=None, ge=1, le=1000)
    reps_max: int | None = Field(
        default=None, ge=1, le=1000, description="Upper end of a range; null for exact reps."
    )
    duration_seconds: int | None = Field(default=None, ge=1, le=7200)
    weight_kg: float | None = Field(
        default=None, ge=0, le=1000, description="Per hand for dumbbells, as the note says."
    )
    per_side: bool = Field(default=False, description="Reps or time are for each side.")
    note: Note = ""

    @model_validator(mode="after")
    def _something_to_do(self) -> Self:
        if self.reps_max is not None and self.reps_min is None:
            raise ValueError("reps_max needs reps_min")
        if (
            self.reps_min is not None
            and self.reps_max is not None
            and self.reps_max < self.reps_min
        ):
            raise ValueError("reps_max is less than reps_min")
        if self.reps_min is None and self.duration_seconds is None and not self.note:
            raise ValueError("give reps, a duration or a note")
        return self


class Load(Dose):
    """An exercise's load in one phase."""

    sets: int = Field(ge=1, le=20)
    rest_seconds: int | None = Field(
        default=None, ge=0, le=1800, description="Rest after each set; null for the default."
    )


class WarmupItem(_Strict):
    name: Name
    tip: Tip = ""
    dose: Dose


class Exercise(_Strict):
    name: Name
    tip: Tip = ""
    loads: list[Load] = Field(description="One load per phase, in the order of the phases.")


class Variant(_Strict):
    name: Name
    warmup: list[WarmupItem] = Field(default=[], max_length=MAX_WARMUP_ITEMS)
    exercises: list[Exercise] = Field(min_length=1, max_length=MAX_EXERCISES)


class DayType(_Strict):
    name: Name
    focus: Focus = Field(default="", description="What the day trains.")
    warmup: list[WarmupItem] = Field(
        default=[], max_length=MAX_WARMUP_ITEMS, description="Common to every variant."
    )
    variants: list[Variant] = Field(min_length=1, max_length=MAX_VARIANTS)


class Phase(_Strict):
    name: Name
    note: PhaseNote = ""
    weeks: int = Field(ge=1, le=52, description="How many program weeks the phase lasts.")


class ProgramDefinition(_Strict):
    """A workout program, without the member's schedule. See the module description."""

    format: Literal["lifebase.program"]
    version: Literal[1]
    name: Name
    description: Description = ""
    workouts_per_week: int = Field(ge=1, le=7)
    phases: list[Phase] = Field(min_length=1, max_length=MAX_PHASES)
    day_types: list[DayType] = Field(min_length=1, max_length=MAX_DAY_TYPES)

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        if sum(phase.weeks for phase in self.phases) > MAX_TOTAL_WEEKS:
            raise ValueError(f"the phases last more than {MAX_TOTAL_WEEKS} weeks")
        for day_type in self.day_types:
            for variant in day_type.variants:
                for exercise in variant.exercises:
                    if len(exercise.loads) != len(self.phases):
                        raise ValueError(
                            f"exercise {exercise.name!r} needs one load per phase "
                            f"({len(self.phases)})"
                        )
        return self


class PracticeDefinition(_Strict):
    """A practice: a checklist (morning exercises, stretching) with an optional short
    version, without the member's schedule. Each item is done once; an item with a
    duration gets a timer."""

    format: Literal["lifebase.practice"]
    version: Literal[1]
    name: Name
    description: Description = ""
    items: list[WarmupItem] = Field(
        min_length=1, max_length=MAX_PRACTICE_ITEMS, description="The full version."
    )
    short_items: list[WarmupItem] = Field(
        default=[],
        max_length=MAX_PRACTICE_ITEMS,
        description="The short version, for days with less time; empty for none.",
    )

    def as_program(self, days_per_week: int) -> ProgramDefinition:
        """The practice as a program of one phase and one day type: its versions are the
        variants (full first), every item an exercise of one set."""

        def variant(name: str, items: list[WarmupItem]) -> Variant:
            return Variant(
                name=name,
                exercises=[
                    Exercise(
                        name=item.name,
                        tip=item.tip,
                        # One go per item, with no rest after it.
                        loads=[Load(sets=1, rest_seconds=0, **item.dose.model_dump())],
                    )
                    for item in items
                ],
            )

        variants = [variant("full", self.items)]
        if self.short_items:
            variants.append(variant("short", self.short_items))
        return ProgramDefinition(
            format="lifebase.program",
            version=1,
            name=self.name,
            description=self.description,
            workouts_per_week=days_per_week,
            phases=[Phase(name=self.name, weeks=1)],
            day_types=[DayType(name=self.name, variants=variants)],
        )


AnyDefinition = Annotated[
    ProgramDefinition | PracticeDefinition,
    Discriminator("format"),
    Field(description="A program (`lifebase.program`) or a practice (`lifebase.practice`)."),
]


def kind_of(definition: ProgramDefinition | PracticeDefinition) -> ProgramKind:
    return (
        ProgramKind.PRACTICE if isinstance(definition, PracticeDefinition) else ProgramKind.PROGRAM
    )


Weekdays = Annotated[
    list[Annotated[int, Field(ge=1, le=7)]],
    Field(
        min_length=1,
        max_length=7,
        description="ISO weekdays (1 = Monday ... 7 = Sunday): as many as a program "
        "has workouts per week, any days for a practice.",
        examples=[[1, 3, 5]],
    ),
]


class ProgramStart(_Strict):
    """Start training by a program or doing a practice, next to the member's others."""

    definition: AnyDefinition
    weekdays: Weekdays
    start_date: date | None = Field(
        default=None, description="The member's local date; null for today."
    )


class ScheduleUpdate(_Strict):
    """Change an active program's schedule. Send only what changes."""

    weekdays: Weekdays | None = None
    start_date: date | None = None

    @field_validator("weekdays", "start_date", mode="before")
    @classmethod
    def _null_is_not_a_value(cls, value: object) -> object:
        # Leaving a field out keeps it; a program always has days and a start date.
        if value is None:
            raise ValueError("must not be null")
        return value


class DefinitionReplace(_Strict):
    """A new version of an active program's or practice's document, from the editor or
    a file. The kind stays: a program stays a program, a practice a practice."""

    definition: AnyDefinition
    weekdays: Weekdays | None = Field(
        default=None,
        description="New days of the week; needed when the program's workouts per week "
        "change. Leave out to keep the days.",
    )

    @field_validator("weekdays", mode="before")
    @classmethod
    def _null_is_not_a_value(cls, value: object) -> object:
        if value is None:
            raise ValueError("must not be null")
        return value


class ProgramRestore(ScheduleUpdate):
    """Bring an archived program back. Send only what changes: the days of the week and
    the start date stay as they were otherwise."""


class PlanPlace(BaseModel):
    """Where a workout stands in its program."""

    sequence: int = Field(description="Which workout of the program it is, from 0.")
    week: int = Field(description="The program week, from 1.")
    workout_in_week: int = Field(description="The workout's place in its week, from 1.")
    phase_index: int
    phase_name: str
    day_type_index: int
    day_type_name: str
    variant_index: int
    variant_name: str


class UpcomingWorkout(PlanPlace):
    """A coming workout of an active program on its next scheduled day."""

    date: date


class PlanPosition(BaseModel):
    """The member's position in a program: the plan pointer."""

    completed_workouts: int = Field(description="Workouts that counted (70% of sets or more).")
    sequence: int = Field(
        description="The next workout's number in the program, from 0: the counted "
        "workouts plus the plan shifts."
    )
    week: int = Field(description="The program week of the next workout, from 1.")
    workout_in_week: int = Field(description="The next workout's place in its week, from 1.")
    phase_index: int
    phase_name: str


class Streak(BaseModel):
    """Scheduled days in a row that counted (70% done). A day off the schedule never
    breaks a streak, and today does not until it is over."""

    current: int = Field(description="The streak up to today; 0 for an archived one.")
    best: int


class ProgramResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: ProgramKind
    status: ProgramStatus
    definition: AnyDefinition
    weekdays: list[int]
    start_date: date
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    position: PlanPosition | None = Field(description="The plan pointer; null for a practice.")
    upcoming: list[UpcomingWorkout] = Field(
        description="The next workouts on their scheduled days; empty for an archived program."
    )
    streak: Streak


class ProgramSummary(BaseModel):
    """A program in a list: its name and schedule, without the document."""

    id: uuid.UUID
    kind: ProgramKind
    name: str
    status: ProgramStatus
    weekdays: list[int]
    start_date: date
    archived_at: datetime | None
    created_at: datetime
    position: PlanPosition | None = Field(description="The plan pointer; null for a practice.")
    streak: Streak


class ProgramSampleSummary(BaseModel):
    """A sample program or practice in a list: enough to choose one."""

    code: str = Field(description="Identifies the sample: `GET /program-samples/{code}`.")
    kind: ProgramKind
    name: str
    description: str
    workouts_per_week: int | None = Field(description="Null for a practice.")
    weeks: int | None = Field(
        description="How many weeks the phases last together; null for a practice."
    )

    @classmethod
    def of(cls, code: str, definition: ProgramDefinition | PracticeDefinition) -> Self:
        if isinstance(definition, PracticeDefinition):
            return cls(
                code=code,
                kind=ProgramKind.PRACTICE,
                name=definition.name,
                description=definition.description,
                workouts_per_week=None,
                weeks=None,
            )
        return cls(
            code=code,
            kind=ProgramKind.PROGRAM,
            name=definition.name,
            description=definition.description,
            workouts_per_week=definition.workouts_per_week,
            weeks=sum(phase.weeks for phase in definition.phases),
        )


class ProgramPage(PageInfo):
    items: list[ProgramSummary]


class PlanShiftAction(StrEnum):
    BACK = "back"
    FORWARD = "forward"
    ACCEPT_BREAK = "accept_break"
    DECLINE_BREAK = "decline_break"


class PlanShiftCreate(BaseModel):
    """Move the plan by a week of workouts, or answer the offer made after a break."""

    model_config = ConfigDict(extra="forbid")

    action: PlanShiftAction = Field(
        description="`back` or `forward` by a week; `accept_break` goes back as the break "
        "offer says, `decline_break` keeps the plan (both answer the offer for good)."
    )


class PlanShiftResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    program_id: uuid.UUID
    date: Annotated[dt.date, Field(description="The member's local date of the shift.")]
    kind: PlanShiftKind
    workouts: int = Field(
        description="Workouts the plan moved: negative back, positive forward, 0 declined."
    )
    break_days: int | None = Field(description="A break's length in days.")
    undoable: bool = Field(description="The latest shift, with no workout after it.")
    created_at: datetime


class PlanShiftPage(PageInfo):
    items: list[PlanShiftResponse]
