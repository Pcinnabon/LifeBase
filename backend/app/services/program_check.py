"""Reads what a member brought back from an assistant, or a file, and says exactly what
is wrong with it: no JSON in it, cut off, another JSON, or a list of mistakes with their
places. Nothing is stored.

An answer copied from a chat often has words around the program, so the JSON is looked
for in a code block first, then from the first brace on. Files of format 1 are converted.
"""

import json
import re
from collections.abc import Iterator
from typing import Any

from pydantic import BaseModel, ValidationError

from app.models import Locale
from app.schemas.program_check import ProgramCheck, ProgramMistake, ProgramProblem
from app.schemas.program_document import (
    PROGRAM_FORMAT,
    Loc,
    ProgramDocument,
    ProgramExercise,
    ProgramSets,
    ProgramStage,
    ProgramVariant,
    ProgramWorkout,
)
from app.services.former_programs import ANY_DEFINITION, convert

FORMER_FORMATS = ((PROGRAM_FORMAT, 1), ("lifebase.practice", 1))

_CODE_BLOCK = re.compile(r"```[a-zA-Z]*\s*(\{.*?\})\s*```", re.DOTALL)
_NAME = re.compile(r'"name"\s*:\s*"((?:[^"\\]|\\.)*)"')
_VALUE_LENGTH = 60

# The names of Pydantic's errors in words of our own; the rest are already ours
# (schemas/program_document.py, rule_mistakes).
_CODES = {
    "missing": "missing",
    "string_too_short": "missing",
    "string_too_long": "too_long",
    "too_long": "too_many",
    "too_short": "too_few",
    "greater_than_equal": "too_small",
    "greater_than": "too_small",
    "less_than_equal": "too_big",
    "less_than": "too_big",
}
_LIMITS = ("max_length", "min_length", "ge", "gt", "le", "lt")
_OWN_CODES = frozenset(
    {
        "no_full_variant",
        "several_short_variants",
        "no_required_stage",
        "stage_name_missing",
        "set_without_load",
        "reps_range",
        "reps_and_time",
        "too_many_sets",
    }
)

# The parts of the document inside one another, for the unknown fields.
_PARTS: dict[type[BaseModel], tuple[str, type[BaseModel]]] = {
    ProgramDocument: ("workouts", ProgramWorkout),
    ProgramWorkout: ("variants", ProgramVariant),
    ProgramVariant: ("stages", ProgramStage),
    ProgramStage: ("exercises", ProgramExercise),
    ProgramExercise: ("sets", ProgramSets),
}


def check_program(text: str, locale: Locale) -> ProgramCheck:
    data, problem = _read_json(text.lstrip("\ufeff"))
    if problem is not None:
        return problem
    if not isinstance(data, dict):
        return ProgramCheck(problem=ProgramProblem.FOREIGN)
    if (data.get("format"), data.get("version")) in FORMER_FORMATS:
        return _check_former(data, locale)
    # A program without its mark or version is recognized by its workouts.
    if data.get("format") != PROGRAM_FORMAT and "workouts" not in data:
        return ProgramCheck(problem=ProgramProblem.FOREIGN)
    data = {**data, "format": PROGRAM_FORMAT, "version": data.get("version") or 2}
    unknown = sorted(set(_unknown_fields(data, ProgramDocument)))
    try:
        document = ProgramDocument.model_validate(data)
    except ValidationError as error:
        return ProgramCheck(
            problem=ProgramProblem.INVALID,
            data=data,
            mistakes=[
                _mistake(data, item["loc"], item["type"], item["input"], item.get("ctx") or {})
                for item in error.errors(include_url=False)
            ],
            unknown_fields=unknown,
        )
    return ProgramCheck(document=document, unknown_fields=unknown)


def _check_former(data: dict[str, Any], locale: Locale) -> ProgramCheck:
    try:
        document = convert(ANY_DEFINITION.validate_python(data), locale)
    except ValidationError:
        return ProgramCheck(problem=ProgramProblem.FOREIGN)
    return ProgramCheck(document=document, converted=True)


def _read_json(text: str) -> tuple[Any, ProgramCheck | None]:
    """The JSON in the text, or why there is none."""
    for block in _CODE_BLOCK.finditer(text):
        try:
            return json.loads(block[1]), None
        except json.JSONDecodeError:
            continue
    start = text.find("{")
    if start < 0:
        return None, ProgramCheck(problem=ProgramProblem.NO_JSON)
    try:
        return json.JSONDecoder().raw_decode(text, start)[0], None
    except json.JSONDecodeError as error:
        # The names read so far: the last one is near the place of the problem.
        names = _NAME.findall(text[start : error.pos])
        near = names[-1][:_VALUE_LENGTH] if names else None
        if _is_open(text[start:]):
            names = _NAME.findall(text[start:])
            near = names[-1][:_VALUE_LENGTH] if names else None
            return None, ProgramCheck(problem=ProgramProblem.CUT, near=near)
        return None, ProgramCheck(problem=ProgramProblem.BROKEN, near=near, line=error.lineno)


def _is_open(text: str) -> bool:
    """The text ends inside a string, an object or a list: the end is missing."""
    depth = 0
    in_string = escaped = False
    for char in text:
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in "{[":
            depth += 1
        elif char in "}]":
            depth -= 1
            if depth == 0:
                return False
    return True


def _unknown_fields(data: dict[str, Any], part: type[BaseModel]) -> Iterator[str]:
    yield from (str(key)[:_VALUE_LENGTH] for key in data if key not in part.model_fields)
    if part in _PARTS:
        key, inner = _PARTS[part]
        items = data.get(key)
        for item in items if isinstance(items, list) else []:
            if isinstance(item, dict):
                yield from _unknown_fields(item, inner)


def _mistake(
    data: dict[str, Any], loc: Loc, code: str, value: Any, context: dict[str, Any]
) -> ProgramMistake:
    """The mistake with its place: positions and, where the document has them, names."""
    place: dict[str, Any] = {}
    here: Any = data
    for step, following in zip(loc, (*loc[1:], None), strict=True):
        here = _inside(here, step)
        if isinstance(following, int) and step in ("workouts", "variants", "stages", "exercises"):
            key = str(step)[:-1]
            place[key] = following
            name = _inside(_inside(here, following), "name")
            if key != "variant" and isinstance(name, str) and name.strip():
                place[f"{key}_name"] = name.strip()[:_VALUE_LENGTH]
        elif isinstance(following, int) and step == "sets":
            place["set"] = following
    field = next((step for step in reversed(loc) if isinstance(step, str)), None)
    limits = [context[key] for key in _LIMITS if key in context]
    shown = value if isinstance(value, str | int | float) and code != "missing" else None
    return ProgramMistake(
        code=_CODES.get(code) or (code if code in _OWN_CODES else "wrong_value"),
        field=field,
        value=None if shown is None else str(shown)[:_VALUE_LENGTH],
        limit=limits[0] if limits else None,
        **place,
    )


def _inside(data: Any, step: int | str) -> Any:
    try:
        return data[step]
    except (KeyError, IndexError, TypeError):
        return None
