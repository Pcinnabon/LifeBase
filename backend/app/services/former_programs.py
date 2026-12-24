"""Converts a program or a practice of format 1 to format 2, for a file a member kept.

Stored programs were converted once by a migration
(`migrations/versions/..._programs_format_2.py`), which does the same with its own copy
of these rules, as migrations never import application code.

- The load of one phase (the first one of a file) becomes the program, its length the
  program's length in workouts. Raising the load is now the assistant's work.
- Day types become workouts. Variants keep their order and lose their names: clients
  give them letters. The warmup becomes a stage that does not count.
- A practice becomes a program of one workout without an end, its short version a short
  variant.
- An exercise's tip becomes its description, the note of its load its hint.

What does not fit the limits of format 2 is cut: a long name or description, more than
five variants, items after the last exercise three stages can hold.
"""

from typing import Any

from pydantic import TypeAdapter

from app.models import Locale
from app.schemas.former_programs import (
    AnyDefinition,
    Dose,
    Load,
    PracticeDefinition,
    ProgramDefinition,
    WarmupItem,
)
from app.schemas.program_document import (
    MAX_EXERCISES,
    MAX_STAGES,
    MAX_VARIANTS,
    PROGRAM_FORMAT,
    PROGRAM_FORMAT_VERSION,
    ProgramDocument,
)

ANY_DEFINITION: TypeAdapter[ProgramDefinition | PracticeDefinition] = TypeAdapter(AnyDefinition)

# The names of the stages: format 1 had none. Content of the member's program, not
# interface text, so it is written in the member's language (warm-up, main part).
STAGE_NAMES = {
    Locale.EN: ("Warm-up", "Main part"),
    Locale.RU: (
        "\u0420\u0430\u0437\u043c\u0438\u043d\u043a\u0430",
        "\u041e\u0441\u043d\u043e\u0432\u043d\u0430\u044f \u0447\u0430\u0441\u0442\u044c",
    ),
}


def convert(
    definition: ProgramDefinition | PracticeDefinition, locale: Locale, phase: int = 0
) -> ProgramDocument:
    """The document in format 2, with the load of a phase."""
    names = STAGE_NAMES.get(locale, STAGE_NAMES[Locale.EN])
    if isinstance(definition, PracticeDefinition):
        return _practice(definition, names)
    workouts = [
        {
            "name": day_type.name[:60],
            "variants": [
                {
                    "stages": _stages(
                        [_item(item) for item in [*day_type.warmup, *variant.warmup]],
                        [
                            _exercise(exercise.name, exercise.tip, exercise.loads[phase])
                            for exercise in variant.exercises
                        ],
                        names,
                    )
                }
                for variant in day_type.variants[:MAX_VARIANTS]
            ],
        }
        for day_type in definition.day_types
    ]
    chosen = definition.phases[phase]
    description = "\n".join(text for text in (definition.description, chosen.note) if text)
    return ProgramDocument.model_validate(
        {
            "format": PROGRAM_FORMAT,
            "version": PROGRAM_FORMAT_VERSION,
            "name": definition.name,
            "description": description[:500],
            "days_per_week": definition.workouts_per_week,
            "total_workouts": min(chosen.weeks * definition.workouts_per_week, 200),
            "workouts": workouts,
        }
    )


def _practice(definition: PracticeDefinition, names: tuple[str, str]) -> ProgramDocument:
    variants: list[dict[str, Any]] = [
        {"stages": _stages([], [_item(item) for item in definition.items], names)}
    ]
    if definition.short_items:
        short = [_item(item) for item in definition.short_items]
        variants.append({"short": True, "stages": _stages([], short, names)})
    return ProgramDocument.model_validate(
        {
            "format": PROGRAM_FORMAT,
            "version": PROGRAM_FORMAT_VERSION,
            "name": definition.name,
            "description": definition.description[:500],
            "workouts": [{"name": definition.name[:60], "variants": variants}],
        }
    )


def _stages(
    warmup: list[dict[str, Any]], main: list[dict[str, Any]], names: tuple[str, str]
) -> list[dict[str, Any]]:
    """The warmup and the main part; a long one goes on in a stage of its own."""

    def parts(items: list[dict[str, Any]], name: str, required: bool) -> list[dict[str, Any]]:
        chunks = [items[i : i + MAX_EXERCISES] for i in range(0, len(items), MAX_EXERCISES)]
        return [
            {
                "name": name if len(chunks) == 1 else f"{name} {number}",
                "required": required,
                "exercises": chunk,
            }
            for number, chunk in enumerate(chunks, 1)
        ]

    main_parts = parts(main, names[1], True)
    stages = [*parts(warmup, names[0], False)[: MAX_STAGES - len(main_parts)], *main_parts]
    if len(stages) == 1:
        stages[0]["name"] = ""
    return stages


def _item(item: WarmupItem) -> dict[str, Any]:
    return _exercise(item.name, item.tip, item.dose)


def _exercise(name: str, tip: str, dose: Dose) -> dict[str, Any]:
    """An exercise with its sets. Format 1 allowed repetitions together with a time, and
    a note alone: the repetitions win, and a note alone means to failure."""
    entry: dict[str, Any] = {"count": dose.sets if isinstance(dose, Load) else 1}
    if dose.reps_min is not None:
        entry["reps"] = dose.reps_min
        if dose.reps_max is not None and dose.reps_max > dose.reps_min:
            entry["reps_max"] = dose.reps_max
    elif dose.duration_seconds is not None:
        entry["duration_seconds"] = dose.duration_seconds
    else:
        entry["to_failure"] = True
    if dose.weight_kg:
        entry["weight_kg"] = dose.weight_kg
    return {
        "name": name,
        "hint": dose.note,
        "description": tip,
        "per_side": dose.per_side,
        "rest_seconds": dose.rest_seconds if isinstance(dose, Load) else None,
        "sets": [entry],
    }
