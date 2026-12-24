"""Format 1 of a program ("lifebase.program" version 1) and of a practice
("lifebase.practice"), replaced by format 2 (`schemas/program_document.py`).

A file of format 1 that a member kept can still be loaded: `services/former_programs.py`
converts it. Nothing is stored in this format any more, except the documents of
converted programs, kept so that their phases can be downloaded.

Phases covered program weeks in order, and every exercise had one load per phase. Day
types took turns workout by workout, their variants week by week. A practice was a
checklist of items with an optional short version.
"""

from typing import Annotated, Literal, Self

from pydantic import (
    BaseModel,
    ConfigDict,
    Discriminator,
    Field,
    StringConstraints,
    model_validator,
)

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


AnyDefinition = Annotated[
    ProgramDefinition | PracticeDefinition,
    Discriminator("format"),
    Field(description="A program (`lifebase.program`) or a practice (`lifebase.practice`)."),
]
