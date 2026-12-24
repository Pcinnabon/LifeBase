"""Fills in the fields of the website's old Workouts pages (`schemas/old_pages.py`) from
programs of format 2: one phase, stages that do not count as a warmup checklist, one load
per exercise. Goes away with those pages (roadmap step 11.5, part 2).
"""

import math

from app.models import Locale
from app.schemas.former_programs import (
    DayType,
    Dose,
    Exercise,
    Load,
    Phase,
    PracticeDefinition,
    ProgramDefinition,
    Variant,
    WarmupItem,
)
from app.schemas.old_pages import (
    PlannedExercise,
    PlannedWorkout,
    PlanPosition,
    ProgramKind,
    UpcomingWorkout,
    WorkoutSetResponse,
)
from app.schemas.program_document import (
    ProgramDocument,
    ProgramExercise,
    ProgramStage,
    ProgramVariant,
)
from app.schemas.programs import ComingWorkout, ProgramProgress
from app.schemas.workouts import PlanExercise, PlanSet, WorkoutPlan
from app.services.former_programs import convert


def kind_of(document: ProgramDocument) -> ProgramKind:
    """A practice was a checklist: one workout without an end, stages or several sets."""
    workout = document.workouts[0]
    checklist = (
        document.total_workouts is None
        and len(document.workouts) == 1
        and [variant.short for variant in workout.variants] in ([False], [False, True])
        and all(
            len(variant.stages) == 1
            and all(
                len(exercise.sets) == 1 and exercise.sets[0].count == 1
                for exercise in variant.stages[0].exercises
            )
            for variant in workout.variants
        )
    )
    return ProgramKind.PRACTICE if checklist else ProgramKind.PROGRAM


def old_variant_name(workout_name: str, letter_index: int | None) -> str:
    return workout_name if letter_index is None else chr(ord("A") + letter_index)


def old_definition(
    document: ProgramDocument, weekdays: list[int]
) -> ProgramDefinition | PracticeDefinition:
    workout = document.workouts[0]
    if kind_of(document) == ProgramKind.PRACTICE:
        return PracticeDefinition(
            format="lifebase.practice",
            version=1,
            name=document.name,
            description=document.description,
            items=_checklist(workout.variants[0].stages),
            short_items=_checklist(workout.variants[1].stages) if len(workout.variants) > 1 else [],
        )
    per_week = len(weekdays)
    weeks = math.ceil(document.total_workouts / per_week) if document.total_workouts else 52
    return ProgramDefinition(
        format="lifebase.program",
        version=1,
        name=document.name,
        description=document.description,
        workouts_per_week=per_week,
        phases=[Phase(name=document.name, weeks=min(weeks, 52))],
        day_types=[
            DayType(
                name=item.name,
                variants=[
                    _variant(variant, chr(ord("A") + index))
                    for index, variant in enumerate(item.variants)
                ],
            )
            for item in document.workouts
        ],
    )


def _checklist(stages: list[ProgramStage]) -> list[WarmupItem]:
    return [
        WarmupItem(name=item.name, tip=item.description, dose=_dose(item))
        for stage in stages
        for item in stage.exercises
    ]


def _variant(variant: ProgramVariant, name: str) -> Variant:
    return Variant(
        name=name,
        warmup=_checklist([stage for stage in variant.stages if not stage.required])[:30],
        exercises=[
            Exercise(name=item.name, tip=item.description, loads=[_load(item)])
            for stage in variant.stages
            if stage.required
            for item in stage.exercises
        ][:30],
    )


def _expanded(exercise: ProgramExercise | PlanExercise) -> list[PlanSet]:
    if isinstance(exercise, PlanExercise):
        return exercise.sets
    return [
        PlanSet(**entry.model_dump(exclude={"count"}))
        for entry in exercise.sets
        for _ in range(entry.count)
    ]


def _dose(exercise: ProgramExercise | PlanExercise) -> Dose:
    """One dose for all sets: their range of repetitions, a weight if it is the same."""
    sets = _expanded(exercise)
    reps = [value for item in sets for value in (item.reps, item.reps_max) if value]
    times = [item.duration_seconds for item in sets if item.duration_seconds]
    weights = {item.weight_kg for item in sets}
    return Dose(
        reps_min=min(reps, default=None),
        reps_max=max(reps) if reps and max(reps) > min(reps) else None,
        duration_seconds=max(times, default=None),
        weight_kg=weights.pop() if len(weights) == 1 else None,
        per_side=exercise.per_side,
        note=exercise.hint or ("" if reps or times else "max"),
    )


def _load(exercise: ProgramExercise | PlanExercise) -> Load:
    return Load(
        **_dose(exercise).model_dump(),
        sets=len(_expanded(exercise)),
        rest_seconds=exercise.rest_seconds or 0,
    )


def old_position(progress: ProgramProgress, sequence: int, weekdays: list[int]) -> PlanPosition:
    week, in_week = divmod(progress.number - 1, len(weekdays))
    return PlanPosition(
        completed_workouts=progress.done,
        sequence=sequence,
        week=week + 1,
        workout_in_week=in_week + 1,
        phase_index=0,
        phase_name=_phase(progress.number, progress.total),
    )


def _phase(number: int, total: int | None) -> str:
    return f"{number}/{total}" if total else str(number)


def old_upcoming(
    coming: list[ComingWorkout],
    progress: ProgramProgress,
    sequence: int,
    weekdays: list[int],
) -> list[UpcomingWorkout]:
    return [
        UpcomingWorkout(
            **_place(
                sequence + offset,
                progress.number + offset,
                progress.total,
                item.workout_index,
                item.workout_name,
                item.variant_index,
                item.letter_index,
                len(weekdays),
            ),
            date=item.date,
        )
        for offset, item in enumerate(coming)
    ]


def _place(
    sequence: int,
    number: int,
    total: int | None,
    workout_index: int,
    workout_name: str,
    variant_index: int,
    letter_index: int | None,
    per_week: int,
) -> dict[str, int | str]:
    week, in_week = divmod(number - 1, per_week)
    return {
        "sequence": sequence,
        "week": week + 1,
        "workout_in_week": in_week + 1,
        "phase_index": 0,
        "phase_name": _phase(number, total),
        "day_type_index": workout_index,
        "day_type_name": workout_name,
        "variant_index": variant_index,
        "variant_name": old_variant_name(workout_name, letter_index),
    }


def old_planned(plan: WorkoutPlan, weekdays: list[int]) -> PlannedWorkout:
    return PlannedWorkout.model_validate(
        {
            **_place(
                plan.sequence,
                plan.number,
                plan.total,
                plan.workout_index,
                plan.workout_name,
                plan.variant_index,
                plan.letter_index,
                len(weekdays),
            ),
            "phase_note": "",
            "focus": "",
            "warmup": [
                WarmupItem(name=item.name, tip=item.description, dose=_dose(item))
                for stage in plan.stages
                if not stage.required
                for item in stage.exercises
            ],
            "exercises": [
                PlannedExercise(name=item.name, tip=item.description, load=_load(item))
                for stage in plan.stages
                if stage.required
                for item in stage.exercises
            ],
        }
    )


def old_marks(
    rows: list[tuple[int, int, bool, bool]],
) -> tuple[list[int], list[WorkoutSetResponse]]:
    """From the sets as (exercise, set, counts, done): the warmup items that are done,
    and the sets of the required stages, numbered among themselves."""
    warmup = sorted({exercise for exercise, _, counts, _ in rows if not counts})
    main = sorted({exercise for exercise, _, counts, _ in rows if counts})
    undone = {exercise for exercise, _, counts, done in rows if not counts and not done}
    return (
        [index for index, exercise in enumerate(warmup) if exercise not in undone],
        [
            WorkoutSetResponse(exercise=main.index(exercise), set=index, done=done)
            for exercise, index, counts, done in rows
            if counts
        ],
    )


def new_document(
    definition: ProgramDefinition | PracticeDefinition,
    current: ProgramDocument,
    weekdays: list[int],
    locale: Locale,
) -> ProgramDocument:
    """A document of format 1 from the old editor. The program's length in weeks is only
    an approximation there, so an unchanged one keeps the length in workouts."""
    document = convert(definition, locale)
    before = old_definition(current, weekdays)
    if (
        isinstance(definition, ProgramDefinition)
        and isinstance(before, ProgramDefinition)
        and definition.phases[0].weeks == before.phases[0].weeks
    ):
        document.total_workouts = current.total_workouts
    return document
