"""The check of a program a member brought back from an assistant or a file."""

from enum import StrEnum
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.schemas.program_document import ProgramDocument

# About ten times the longest real program.
MAX_TEXT_LENGTH = 300_000


class ProgramText(BaseModel):
    """What the member pasted, or the content of a file, as it is."""

    model_config = ConfigDict(extra="forbid")

    text: Annotated[str, StringConstraints(max_length=MAX_TEXT_LENGTH)]


class ProgramProblem(StrEnum):
    # The text has no JSON at all.
    NO_JSON = "no_json"
    # The JSON has no end: `near` names the last exercise it holds.
    CUT = "cut"
    # The JSON cannot be read: `near` and `line` say where.
    BROKEN = "broken"
    # JSON, but not a LifeBase program.
    FOREIGN = "foreign"
    # A program with the mistakes listed.
    INVALID = "invalid"


class MistakeCode(StrEnum):
    MISSING = "missing"
    WRONG_VALUE = "wrong_value"
    TOO_LONG = "too_long"
    TOO_SMALL = "too_small"
    TOO_BIG = "too_big"
    TOO_MANY = "too_many"
    TOO_FEW = "too_few"
    # Every variant of the workout is a short one.
    NO_FULL_VARIANT = "no_full_variant"
    SEVERAL_SHORT_VARIANTS = "several_short_variants"
    # None of the stages counts.
    NO_REQUIRED_STAGE = "no_required_stage"
    # Several stages, and this one has no name.
    STAGE_NAME_MISSING = "stage_name_missing"
    # No repetitions, no time and not to failure.
    SET_WITHOUT_LOAD = "set_without_load"
    # The upper end of the range is below the lower one, or there is no lower one.
    REPS_RANGE = "reps_range"
    # Repetitions and time in one exercise.
    REPS_AND_TIME = "reps_and_time"
    TOO_MANY_SETS = "too_many_sets"


class ProgramMistake(BaseModel):
    """One mistake and its place. Positions count from 0; the names are the member's own
    text, so a client can say "Upper body, variant A, Dumbbell press"."""

    code: MistakeCode
    field: str | None = Field(default=None, description="The field of the document.")
    value: str | None = Field(default=None, description="What was found there, shortened.")
    limit: float | None = Field(default=None, description="The limit that was passed.")
    workout: int | None = None
    workout_name: str | None = None
    variant: int | None = None
    stage: int | None = None
    stage_name: str | None = None
    exercise: int | None = None
    exercise_name: str | None = None
    set: int | None = None


class ProgramCheck(BaseModel):
    """Either a program ready to look through and to start, or what is wrong."""

    document: ProgramDocument | None = None
    problem: ProgramProblem | None = None
    data: dict[str, Any] | None = Field(
        default=None,
        description="A program with mistakes (`invalid`) as it was read, for an editor where "
        "the member corrects it themselves.",
    )
    near: str | None = Field(default=None, description="The name last read before the problem.")
    line: int | None = Field(default=None, description="The line of the problem, from 1.")
    mistakes: list[ProgramMistake] = []
    unknown_fields: list[str] = Field(
        default=[], description="Fields the format does not have: they are left out."
    )
    converted: bool = Field(
        default=False,
        description="A file of format 1: only its first phase is taken over.",
    )
