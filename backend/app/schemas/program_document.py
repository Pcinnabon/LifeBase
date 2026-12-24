"""The program document, format "lifebase.program" version 2 (docs/program-format.md).

One format for everything a member trains by: a morning routine of a few exercises and
a strength plan of several workouts with variants and stages. A member gets it from an
assistant, builds it in the editor, uploads and downloads it as a JSON file.

- Workouts take turns. Each has one or more variants (A, B, C), which take turns every
  time their workout comes. A `short` variant is left out of the turns: the member picks
  it on a busy day.
- A variant has up to three stages (warm-up, main part, cool-down). Only the sets of the
  required ones decide whether a workout counts.
- An exercise lists its sets in order; equal sets in a row are one entry with a `count`.
  A set has repetitions, a time, or goes to failure. Repetitions and time never mix in
  one exercise.

An unknown field is left out (the check of an answer names it). Every other mistake
rejects the document, and the error lists all of them at once, each with its place: an
assistant can then correct everything in one go. `services/program_check.py` turns the
same errors into an answer for the member.
"""

from collections.abc import Iterator, Mapping
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
    ValidationInfo,
    ValidatorFunctionWrapHandler,
    model_validator,
)
from pydantic_core import InitErrorDetails, PydanticCustomError

PROGRAM_FORMAT = "lifebase.program"
PROGRAM_FORMAT_VERSION = 2

MAX_WORKOUTS = 7
MAX_VARIANTS = 5
MAX_STAGES = 3
MAX_EXERCISES = 30
MAX_SETS = 20

Loc = tuple[int | str, ...]


def _text(max_length: int, *, min_length: int = 0) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


Name = Annotated[str, _text(100, min_length=1)]
ShortName = Annotated[str, _text(60, min_length=1)]
StageName = Annotated[str, _text(60)]
Hint = Annotated[str, _text(100)]
Description = Annotated[str, _text(500)]

# Zero means "none" here, as in the editor.
_ZERO_IS_NONE = ("weight_kg", "rest_seconds")


class _Part(BaseModel):
    """A part of the document. A field that is null, or a weight or a rest of zero, is
    the same as a field left out."""

    model_config = ConfigDict(extra="ignore")

    @model_validator(mode="before")
    @classmethod
    def _leave_out_the_empty(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        return {
            key: value
            for key, value in data.items()
            if value is not None
            and not (key in _ZERO_IS_NONE and value == 0 and value is not False)
        }


class ProgramSets(_Part):
    """One set, or several equal ones in a row."""

    count: int = Field(default=1, ge=1, le=MAX_SETS, description="Equal sets in a row.")
    reps: int | None = Field(default=None, ge=1, le=1000)
    reps_max: int | None = Field(
        default=None, ge=1, le=1000, description="Upper end of a range; null for exact reps."
    )
    duration_seconds: int | None = Field(default=None, ge=1, le=7200)
    to_failure: bool = Field(default=False, description="As many or as long as possible.")
    weight_kg: float | None = Field(
        default=None, gt=0, le=1000, description="One dumbbell of a pair."
    )
    note: Hint = ""


class ProgramExercise(_Part):
    name: Name
    hint: Hint = Field(default="", description="The main thing to keep in mind: always visible.")
    description: Description = Field(default="", description="How to do it: opens on a tap.")
    per_side: bool = Field(default=False, description="Reps or time are for each side.")
    rest_seconds: int | None = Field(
        default=None, ge=0, le=1800, description="Rest after each set; null for none."
    )
    sets: list[ProgramSets] = Field(min_length=1, max_length=MAX_SETS)


class ProgramStage(_Part):
    name: StageName = Field(default="", description="May be empty when the stage is the only one.")
    required: bool = Field(default=True, description="Its sets decide whether a workout counts.")
    exercises: list[ProgramExercise] = Field(min_length=1, max_length=MAX_EXERCISES)


class ProgramVariant(_Part):
    short: bool = Field(
        default=False, description="A short version the member picks on a busy day."
    )
    stages: list[ProgramStage] = Field(min_length=1, max_length=MAX_STAGES)


class ProgramWorkout(_Part):
    name: ShortName
    variants: list[ProgramVariant] = Field(min_length=1, max_length=MAX_VARIANTS)


class ProgramDocument(_Part):
    """A program, without the member's own schedule: a file can be passed to another
    person. See the module description."""

    format: Literal["lifebase.program"]
    version: Literal[2]
    name: Name
    description: Description = Field(default="", description="When to raise the load.")
    days_per_week: int | None = Field(default=None, ge=1, le=7)
    total_workouts: int | None = Field(
        default=None, ge=1, le=200, description="The length in workouts; null for no end."
    )
    workouts: list[ProgramWorkout] = Field(min_length=1, max_length=MAX_WORKOUTS)

    @model_validator(mode="wrap")
    @classmethod
    def _every_mistake_at_once(
        cls, data: Any, handler: ValidatorFunctionWrapHandler, info: ValidationInfo
    ) -> "ProgramDocument":
        """Collects the mistakes in single fields together with the ones between fields,
        which Pydantic alone would report only after the first ones are corrected."""
        errors: list[InitErrorDetails] = []
        document = None
        try:
            document = handler(data)
        except ValidationError as error:
            errors = [
                InitErrorDetails(
                    type=PydanticCustomError(item["type"], "invalid", item.get("ctx") or {}),
                    loc=item["loc"],
                    input=item["input"],
                )
                for item in error.errors(include_url=False)
            ]
        # A document read from the database has been checked before.
        if not (info.context or {}).get("stored"):
            errors += [
                InitErrorDetails(type=PydanticCustomError(code, "invalid"), loc=loc, input=value)
                for loc, code, value in rule_mistakes(data)
            ]
        if document is None or errors:
            raise ValidationError.from_exception_data(cls.__name__, errors)
        return document  # type: ignore[no-any-return]

    def compact(self) -> dict[str, Any]:
        """The document as it is stored and downloaded: without the fields left empty."""
        return {
            "format": self.format,
            "version": self.version,
            **self.model_dump(mode="json", exclude_defaults=True),
        }

    @classmethod
    def stored(cls, data: Mapping[str, Any]) -> "ProgramDocument":
        """A document from the database."""
        return cls.model_validate(data, context={"stored": True})


def rule_mistakes(data: Any) -> Iterator[tuple[Loc, str, Any]]:
    """The mistakes between fields: where, which, and the value found. Reads the document
    as it came, so it works next to mistakes in single fields."""
    for w, workout in _items(data, "workouts"):
        variants = list(_items(workout, "variants"))
        place: Loc = ("workouts", w, "variants")
        short = sum(1 for _, variant in variants if _is_true(variant, "short"))
        if variants and short == len(variants):
            yield place, "no_full_variant", None
        elif short > 1:
            yield place, "several_short_variants", short
        for v, variant in variants:
            yield from _variant_mistakes(variant, (*place, v))


def _variant_mistakes(variant: Any, place: Loc) -> Iterator[tuple[Loc, str, Any]]:
    stages = list(_items(variant, "stages"))
    if stages and all(stage.get("required") is False for _, stage in stages):
        yield (*place, "stages"), "no_required_stage", None
    for s, stage in stages:
        here: Loc = (*place, "stages", s)
        if len(stages) > 1 and not str(stage.get("name") or "").strip():
            yield (*here, "name"), "stage_name_missing", None
        for e, exercise in _items(stage, "exercises"):
            yield from _exercise_mistakes(exercise, (*here, "exercises", e))


def _exercise_mistakes(exercise: Any, place: Loc) -> Iterator[tuple[Loc, str, Any]]:
    sets = list(_items(exercise, "sets"))
    for i, item in sets:
        here: Loc = (*place, "sets", i)
        reps, reps_max = item.get("reps"), item.get("reps_max")
        if (
            reps is None
            and item.get("duration_seconds") is None
            and not _is_true(item, "to_failure")
        ):
            yield here, "set_without_load", None
        low, high = _number(reps), _number(reps_max)
        if reps_max is not None and (reps is None or (low and high and high < low)):
            yield (*here, "reps_max"), "reps_range", reps_max
    timed = any(item.get("duration_seconds") is not None for _, item in sets)
    if timed and any(item.get("reps") is not None for _, item in sets):
        yield (*place, "sets"), "reps_and_time", None
    total = sum(min(_number(item.get("count")) or 1, MAX_SETS) for _, item in sets)
    if len(sets) <= MAX_SETS and total > MAX_SETS:
        yield (*place, "sets"), "too_many_sets", int(total)


def _items(data: Any, key: str) -> Iterator[tuple[int, dict[str, Any]]]:
    value = data.get(key) if isinstance(data, dict) else None
    if isinstance(value, list):
        yield from ((i, item) for i, item in enumerate(value) if isinstance(item, dict))


def _number(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _is_true(data: dict[str, Any], key: str) -> bool:
    value = data.get(key)
    return value is True or str(value).lower() in ("true", "1", "yes")
