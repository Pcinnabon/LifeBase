"""Which workout of a program comes when, and what it holds. Pure functions of the
program's document: nothing here reads the database.

A place in the program is one number, the sequence. Workouts take turns one by one, and
the variants of a workout every time it comes, so with "Upper" (A, B) and "Lower" (A, B)
the sequence 0, 1, 2, 3, 4 means Upper A, Lower A, Upper B, Lower B, Upper A. Choosing
another workout moves the sequence forward to its next turn, and the program goes on
from there. A short variant takes no turns: it is done instead of the workout's variant
whose turn it is.
"""

import math
from collections.abc import Iterator

from app.schemas.program_document import (
    ProgramDocument,
    ProgramExercise,
    ProgramStage,
    ProgramWorkout,
)
from app.schemas.workouts import PlanExercise, PlanSet, PlanStage, WorkoutPlan

# Rough times for the length of a workout.
SECONDS_PER_REP = 3
SECONDS_TO_FAILURE = 40


class NoSuchWorkoutError(Exception):
    """The program has no such workout or variant."""


def turns(workout: ProgramWorkout) -> list[int]:
    """The variants that take turns: all but the short one."""
    return [index for index, variant in enumerate(workout.variants) if not variant.short]


def slot(document: ProgramDocument, sequence: int) -> tuple[int, int]:
    """The workout and the variant whose turn it is."""
    came, index = divmod(sequence, len(document.workouts))
    order = turns(document.workouts[index])
    return index, order[came % len(order)]


def takes_turns(document: ProgramDocument) -> bool:
    """False for a program of one workout in one variant: every day is the same."""
    return len(document.workouts) > 1 or len(turns(document.workouts[0])) > 1


def short_variant(workout: ProgramWorkout) -> int | None:
    return next((index for index, item in enumerate(workout.variants) if item.short), None)


def _cycle(document: ProgramDocument) -> int:
    """After how many workouts the same workouts and variants come again."""
    return len(document.workouts) * math.lcm(*(len(turns(item)) for item in document.workouts))


def next_turn(
    document: ProgramDocument, sequence: int, workout: int, variant: int | None
) -> tuple[int, int]:
    """The next turn of a workout from `sequence` on, and the variant to do: the asked
    one, or the one whose turn it is."""
    if workout >= len(document.workouts):
        raise NoSuchWorkoutError
    variants = document.workouts[workout].variants
    if variant is not None and variant >= len(variants):
        raise NoSuchWorkoutError
    any_turn = variant is None or variants[variant].short
    for candidate in range(sequence, sequence + _cycle(document)):
        index, turn = slot(document, candidate)
        if index == workout and (any_turn or turn == variant):
            return candidate, turn if variant is None else variant
    raise NoSuchWorkoutError  # pragma: no cover - every variant comes within a cycle


def number_of(sequence_done: int, total: int | None) -> int:
    """The number of the next workout, from 1, starting again after the last one."""
    return (sequence_done % total if total else sequence_done) + 1


def plan_workout(
    document: ProgramDocument, sequence: int, done: int, variant: int | None = None
) -> WorkoutPlan:
    """The workout of a turn, by the variant whose turn it is or by `variant`. `done`:
    how many workouts of the program counted so far."""
    index, turn = slot(document, sequence)
    chosen = turn if variant is None else variant
    workout = document.workouts[index]
    if chosen >= len(workout.variants):
        raise NoSuchWorkoutError
    stages = workout.variants[chosen].stages
    order = turns(workout)
    return WorkoutPlan(
        sequence=sequence,
        number=number_of(done, document.total_workouts),
        total=document.total_workouts,
        workout_index=index,
        workout_name=workout.name,
        variant_index=chosen,
        letter_index=letter(order, chosen),
        short=workout.variants[chosen].short,
        minutes=minutes(stages),
        stages=[
            PlanStage(
                name=stage.name,
                required=stage.required,
                exercises=[
                    PlanExercise(
                        **exercise.model_dump(exclude={"sets"}),
                        sets=list(_plan_sets(exercise)),
                    )
                    for exercise in stage.exercises
                ],
            )
            for stage in stages
        ],
    )


def letter(order: list[int], variant: int) -> int | None:
    return order.index(variant) if len(order) > 1 and variant in order else None


def _plan_sets(exercise: ProgramExercise) -> Iterator[PlanSet]:
    for entry in exercise.sets:
        for _ in range(entry.count):
            yield PlanSet(**entry.model_dump(exclude={"count"}))


def choices(document: ProgramDocument, sequence: int, done: int) -> list[WorkoutPlan]:
    """What can be done next: the workout whose turn it is, the other workouts and
    variants in the order of their turns, then the short versions in the same order."""
    regular: dict[tuple[int, int], int] = {}
    for candidate in range(sequence, sequence + _cycle(document)):
        regular.setdefault(slot(document, candidate), candidate)
    result = [plan_workout(document, candidate, done) for candidate in regular.values()]
    first_turn: dict[int, int] = {}
    for (index, _), candidate in regular.items():
        first_turn.setdefault(index, candidate)
    for index, candidate in first_turn.items():
        short = short_variant(document.workouts[index])
        if short is not None:
            result.append(plan_workout(document, candidate, done, short))
    return result


def minutes(stages: list[ProgramStage]) -> int:
    """About how long a workout takes, with its rests: at least a minute."""
    seconds = 0
    last_rest = 0
    for stage in stages:
        for exercise in stage.exercises:
            last_rest = exercise.rest_seconds or 0
            for entry in exercise.sets:
                once = (
                    entry.duration_seconds
                    or (entry.reps_max or entry.reps or 0) * SECONDS_PER_REP
                    or SECONDS_TO_FAILURE
                )
                seconds += entry.count * (once * (2 if exercise.per_side else 1) + last_rest)
    return max(1, round((seconds - last_rest) / 60))
