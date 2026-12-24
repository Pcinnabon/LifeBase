"""Which workout comes when: turns, another choice, the short version, the length."""

from typing import Any

import pytest

from app.schemas.program_document import ProgramDocument
from app.services.program_plan import (
    NoSuchWorkoutError,
    choices,
    minutes,
    next_turn,
    number_of,
    plan_workout,
    slot,
    takes_turns,
)
from tests.training import document, exercise, routine


def _program(data: dict[str, Any] | None = None) -> ProgramDocument:
    return ProgramDocument.model_validate(data or document())


def test_workouts_take_turns_and_variants_every_time_theirs_comes() -> None:
    program = _program()

    # Upper A, Lower, Upper B, Lower, Upper A, ...
    assert [slot(program, sequence) for sequence in range(6)] == [
        (0, 0),
        (1, 0),
        (0, 1),
        (1, 0),
        (0, 0),
        (1, 0),
    ]
    plan = plan_workout(program, 2, done=2)
    assert (plan.workout_name, plan.letter_index, plan.short) == ("Upper", 1, False)
    assert (plan.number, plan.total) == (3, 12)
    # Equal sets are spread out, and a stage says whether it counts.
    assert [(stage.name, stage.required) for stage in plan.stages] == [
        ("Warm-up", False),
        ("Main", True),
    ]
    dips, plank = plan.stages[1].exercises
    assert [(item.reps, item.to_failure) for item in dips.sets] == [(8, False), (None, True)]
    assert [item.duration_seconds for item in plank.sets] == [20, 20]
    # The only variant of a workout has no letter.
    assert plan_workout(program, 1, done=1).letter_index is None


def test_another_choice_jumps_to_its_next_turn() -> None:
    program = _program()

    assert next_turn(program, 0, 1, None) == (1, 0)  # Lower instead of Upper A
    assert next_turn(program, 0, 0, 1) == (2, 1)  # Upper B instead of Upper A
    assert next_turn(program, 1, 0, None) == (2, 1)  # the next Upper is B
    for workout, variant in [(2, None), (0, 2), (1, 1)]:
        with pytest.raises(NoSuchWorkoutError):
            next_turn(program, 0, workout, variant)


def test_a_short_variant_takes_no_turns() -> None:
    data = document()
    data["workouts"][0]["variants"].insert(0, {**data["workouts"][0]["variants"][0], "short": True})
    program = _program(data)

    assert [slot(program, sequence)[1] for sequence in (0, 2, 4)] == [1, 2, 1]
    # It is done on the turn of any variant of its workout.
    assert next_turn(program, 0, 0, 0) == (0, 0)
    assert next_turn(program, 1, 0, 0) == (2, 0)
    short = plan_workout(program, 0, 0, variant=0)
    assert (short.short, short.letter_index) == (True, None)
    assert plan_workout(program, 0, 0).letter_index == 0


def test_choices_start_with_the_next_workout_and_end_with_short_versions() -> None:
    data = document()
    data["workouts"][1]["variants"].append({**data["workouts"][1]["variants"][0], "short": True})

    found = choices(_program(data), sequence=1, done=1)

    assert [(plan.workout_name, plan.letter_index, plan.short) for plan in found] == [
        ("Lower", None, False),
        ("Upper", 1, False),
        ("Upper", 0, False),
        ("Lower", None, True),
    ]
    assert [plan.sequence for plan in found] == [1, 2, 4, 1]


def test_a_program_of_one_workout_takes_no_turns() -> None:
    assert takes_turns(_program())
    assert not takes_turns(_program(routine()))
    assert [plan.short for plan in choices(_program(routine()), 5, 5)] == [False, True]


def test_the_number_starts_again_after_the_last_workout() -> None:
    assert [number_of(done, 3) for done in range(5)] == [1, 2, 3, 1, 2]
    assert number_of(40, None) == 41


def test_the_length_of_a_workout() -> None:
    data = document()
    data["workouts"] = [
        {
            "name": "One",
            "variants": [
                {
                    "stages": [
                        {
                            "exercises": [
                                # 2 x (10 reps x 3 s x 2 sides + 60 s) = 240 s
                                exercise(
                                    "Lunges",
                                    {"count": 2, "reps": 10},
                                    per_side=True,
                                    rest_seconds=60,
                                ),
                                # 30 s + 30 s; the rest after the last set is not counted.
                                exercise("Plank", {"duration_seconds": 30}, rest_seconds=30),
                                # To failure: about 40 s.
                                exercise("Hang", {"to_failure": True}, rest_seconds=90),
                            ]
                        }
                    ]
                }
            ],
        }
    ]
    program = _program(data)

    assert minutes(program.workouts[0].variants[0].stages) == round((240 + 60 + 40) / 60)
    assert minutes(_program(routine()).workouts[0].variants[1].stages) == 2
