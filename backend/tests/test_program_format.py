"""The program document (format 2) and the check of what a member brings back from an
assistant: every mistake at once, each with its place."""

import json
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.schemas.program_document import ProgramDocument
from tests.conftest import SignedInUser
from tests.former import former_practice, former_program
from tests.training import PROGRAMS, document, exercise, program_of, routine

CHECK = f"{PROGRAMS}/check"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def check(client: TestClient, user: SignedInUser, text: str | dict[str, Any]) -> dict[str, Any]:
    body = text if isinstance(text, str) else json.dumps(text, ensure_ascii=False, indent=2)
    response = client.post(CHECK, json={"text": body}, headers=user.headers)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def _sets(data: dict[str, Any], workout: int = 0, variant: int = 0) -> list[dict[str, Any]]:
    """The sets of the first exercise of the main stage."""
    stages = data["workouts"][workout]["variants"][variant]["stages"]
    sets: list[dict[str, Any]] = stages[1]["exercises"][0]["sets"]
    return sets


# ---- The document ----


def test_the_document_is_stored_without_empty_fields() -> None:
    data = document(description="")
    data["workouts"][0]["variants"][0]["stages"][1]["exercises"][0] |= {
        "description": None,
        "per_side": False,
        "rest_seconds": 0,
    }
    _sets(data)[0]["weight_kg"] = 0

    stored = ProgramDocument.model_validate(data).compact()

    assert list(stored)[:3] == ["format", "version", "name"]
    assert "description" not in stored
    first = stored["workouts"][0]["variants"][0]["stages"][1]["exercises"][0]
    assert first == {
        "name": "Push-ups",
        "hint": "Slowly",
        "sets": [{"count": 2, "reps": 8, "reps_max": 12}],
    }
    # What is stored is a valid document again, and the same one.
    assert ProgramDocument.stored(stored).compact() == stored
    assert ProgramDocument.model_validate(stored).compact() == stored


def _change(change: Callable[[dict[str, Any]], object]) -> dict[str, Any]:
    data = document()
    change(data)
    return data


def _variant(data: dict[str, Any]) -> dict[str, Any]:
    value: dict[str, Any] = data["workouts"][0]["variants"][0]
    return value


@pytest.mark.parametrize(
    ("change", "place", "code"),
    [
        (lambda data: data.update(name=" "), ["name"], "string_too_short"),
        (lambda data: data.update(total_workouts=201), ["total_workouts"], "less_than_equal"),
        (lambda data: data.update(workouts=[]), ["workouts"], "too_short"),
        (lambda data: data.pop("workouts"), ["workouts"], "missing"),
        (
            lambda data: data["workouts"][1]["variants"][0].update(short=True),
            ["workouts", 1, "variants"],
            "no_full_variant",
        ),
        (
            lambda data: data["workouts"][0]["variants"].extend(
                [{**_variant(data), "short": True}] * 2
            ),
            ["workouts", 0, "variants"],
            "several_short_variants",
        ),
        (
            lambda data: _variant(data)["stages"].pop(),
            ["workouts", 0, "variants", 0, "stages"],
            "no_required_stage",
        ),
        (
            lambda data: _variant(data)["stages"][1].pop("name"),
            ["workouts", 0, "variants", 0, "stages", 1, "name"],
            "stage_name_missing",
        ),
        (
            lambda data: _sets(data)[0].clear(),
            ["workouts", 0, "variants", 0, "stages", 1, "exercises", 0, "sets", 0],
            "set_without_load",
        ),
        (
            lambda data: _sets(data)[0].update(reps_max=3),
            ["workouts", 0, "variants", 0, "stages", 1, "exercises", 0, "sets", 0, "reps_max"],
            "reps_range",
        ),
        (
            lambda data: _sets(data).append({"duration_seconds": 30}),
            ["workouts", 0, "variants", 0, "stages", 1, "exercises", 0, "sets"],
            "reps_and_time",
        ),
        (
            lambda data: _sets(data).append({"count": 19, "reps": 5}),
            ["workouts", 0, "variants", 0, "stages", 1, "exercises", 0, "sets"],
            "too_many_sets",
        ),
    ],
)
def test_a_mistake_has_its_place(
    change: Callable[[dict[str, Any]], object], place: list[Any], code: str
) -> None:
    with pytest.raises(ValidationError) as caught:
        ProgramDocument.model_validate(_change(change))

    assert [(list(item["loc"]), item["type"]) for item in caught.value.errors()] == [(place, code)]


def test_the_api_names_every_mistake(client: TestClient, user_a: SignedInUser) -> None:
    data = document(name="")
    _sets(data)[0].clear()
    _sets(data, workout=1)[0]["reps"] = "many"

    response = client.post(
        PROGRAMS, json={"document": data, "weekdays": [1]}, headers=user_a.headers
    )

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert sorted(item["type"] for item in error["details"]) == [
        "int_parsing",
        "set_without_load",
        "string_too_short",
    ]
    assert all(item["loc"][:2] == ["body", "document"] for item in error["details"])
    assert client.get(PROGRAMS, headers=user_a.headers).json()["total"] == 0


# ---- The check of an answer ----


def test_a_program_in_the_words_of_an_assistant(client: TestClient, user_a: SignedInUser) -> None:
    text = json.dumps(document(), indent=2)
    plain = check(client, user_a, text)

    assert plain["problem"] is None
    assert plain["document"]["name"] == "Demo program"
    assert (plain["mistakes"], plain["unknown_fields"], plain["converted"]) == ([], [], False)
    for answer in [
        f"Here is your program:\n\n```json\n{text}\n```\nGood luck {{champion}}!",
        f"Here it is: {text} Good luck!",
        f"\ufeff{text}",
        f"```\n{{ not json }}\n```\nand the program:\n```json\n{text}\n```",
    ]:
        assert check(client, user_a, answer) == plain
    # What the check returns can be started as it is.
    body = {"document": plain["document"], "weekdays": [1, 3]}
    assert client.post(PROGRAMS, json=body, headers=user_a.headers).status_code == 201


def test_no_program_in_the_answer(client: TestClient, user_a: SignedInUser) -> None:
    assert check(client, user_a, "What equipment do you have?")["problem"] == "no_json"
    assert check(client, user_a, "")["problem"] == "no_json"
    assert check(client, user_a, '{"recipe": "pancakes"}')["problem"] == "foreign"
    assert check(client, user_a, '{"format": "other", "version": 1}')["problem"] == "foreign"


def test_a_cut_off_answer(client: TestClient, user_a: SignedInUser) -> None:
    text = json.dumps(document(), indent=2)

    result = check(client, user_a, text[: text.index('"Plank"') + 30])
    inside_a_string = check(client, user_a, text[: text.index("Push-ups") + 4])

    assert (result["problem"], result["near"], result["document"]) == ("cut", "Plank", None)
    assert inside_a_string["problem"] == "cut"
    assert inside_a_string["near"] == "Main"


def test_a_broken_answer(client: TestClient, user_a: SignedInUser) -> None:
    text = json.dumps(document(), indent=2)
    broken = text.replace('"name": "Plank",', '"name": "Plank"', 1)

    result = check(client, user_a, broken)

    assert (result["problem"], result["near"]) == ("broken", "Plank")
    line = next(i for i, row in enumerate(broken.splitlines(), 1) if row.endswith('"Plank"'))
    assert result["line"] == line + 1


def test_the_mistakes_of_an_answer(client: TestClient, user_a: SignedInUser) -> None:
    data = document(total_workouts=500, intensity="high")
    stage = data["workouts"][0]["variants"][1]["stages"][1]
    stage["exercises"][0]["sets"] = [{"reps": 8, "tempo": "slow"}, {"weight_kg": 5}]
    stage["exercises"][1]["name"] = "P" * 101
    data["workouts"][1]["variants"][0]["stages"][1]["exercises"][0]["sets"][0]["reps"] = "many"

    result = check(client, user_a, data)

    assert (result["problem"], result["document"]) == ("invalid", None)
    # The program as it was read, for the editor to correct it.
    assert result["data"] == data
    assert result["unknown_fields"] == ["intensity", "tempo"]
    found = {(item["code"], item["field"]): item for item in result["mistakes"]}
    assert set(found) == {
        ("too_big", "total_workouts"),
        ("set_without_load", "sets"),
        ("too_long", "name"),
        ("wrong_value", "reps"),
    }
    assert found["too_big", "total_workouts"]["value"] == "500"
    assert found["too_big", "total_workouts"]["limit"] == 200
    assert found["set_without_load", "sets"] == {
        "code": "set_without_load",
        "field": "sets",
        "value": None,
        "limit": None,
        "workout": 0,
        "workout_name": "Upper",
        "variant": 1,
        "stage": 1,
        "stage_name": "Main",
        "exercise": 0,
        "exercise_name": "Dips",
        "set": 1,
    }
    long_name = found["too_long", "name"]
    assert (long_name["exercise"], long_name["limit"], long_name["value"]) == (1, 100, "P" * 60)
    assert found["wrong_value", "reps"]["value"] == "many"
    assert found["wrong_value", "reps"]["exercise_name"] == "Squats"


def test_unknown_fields_are_left_out(client: TestClient, user_a: SignedInUser) -> None:
    data = document()
    data["workouts"][0]["picture"] = "x"
    # An assistant may forget the mark of the format.
    del data["format"], data["version"]

    result = check(client, user_a, data)

    assert result["problem"] is None
    assert result["unknown_fields"] == ["picture"]
    assert "picture" not in result["document"]["workouts"][0]


def test_a_part_of_a_wrong_kind(client: TestClient, user_a: SignedInUser) -> None:
    data = routine()
    data["workouts"] = [{"name": "One", "variants": "A"}, "Two"]

    result = check(client, user_a, data)

    assert [(item["code"], item["workout"]) for item in result["mistakes"]] == [
        ("wrong_value", 0),
        ("wrong_value", 1),
    ]


def test_a_file_of_format_1(client: TestClient, user_a: SignedInUser) -> None:
    result = check(client, user_a, former_program())

    assert (result["converted"], result["problem"]) == (True, None)
    # The load of the first phase and its length: two weeks of three workouts.
    assert result["document"]["total_workouts"] == 6
    upper = result["document"]["workouts"][0]["variants"][0]
    assert [stage["name"] for stage in upper["stages"]] == ["Warm-up", "Main part"]
    assert [stage["required"] for stage in upper["stages"]] == [False, True]
    assert upper["stages"][1]["exercises"][0]["sets"][0]["count"] == 2

    client.patch("/api/v1/auth/me", json={"locale": "ru"}, headers=user_a.headers)
    russian = check(client, user_a, former_program())["document"]
    assert russian["workouts"][0]["variants"][0]["stages"][0]["name"] != "Warm-up"
    practice = check(client, user_a, former_practice())["document"]
    assert practice["total_workouts"] is None
    assert [item["short"] for item in practice["workouts"][0]["variants"]] == [False, True]
    broken = former_program()
    broken["phases"] = []
    assert check(client, user_a, broken)["problem"] == "foreign"


@pytest.mark.parametrize("file", [former_program(), former_practice()], ids=["program", "practice"])
def test_a_file_of_format_1_can_be_started(
    client: TestClient, user_a: SignedInUser, file: dict[str, Any]
) -> None:
    converted = check(client, user_a, file)["document"]

    program = program_of(client, user_a, converted)

    assert program["document"] == converted
    # Programs are started from a converted document only, never from the file itself.
    direct = client.post(
        PROGRAMS, json={"definition": file, "weekdays": [1]}, headers=user_a.headers
    )
    assert direct.status_code == 422


def test_what_format_2_has_no_place_for(client: TestClient, user_a: SignedInUser) -> None:
    data = former_practice()
    # A note alone, both kinds of load at once, a weight of zero, more than one stage
    # can hold.
    data["items"] = [
        {"name": "Hang", "dose": {"note": "as long as you can", "weight_kg": 0}},
        {"name": "Skips", "dose": {"reps_min": 10, "reps_max": 10, "duration_seconds": 40}},
        *[{"name": f"Item {number}", "dose": {"reps_min": 1}} for number in range(35)],
    ]

    stages = check(client, user_a, data)["document"]["workouts"][0]["variants"][0]["stages"]

    assert [(stage["name"], len(stage["exercises"])) for stage in stages] == [
        ("Main part 1", 30),
        ("Main part 2", 7),
    ]
    hang, skips = stages[0]["exercises"][:2]
    assert (hang["hint"], hang["sets"][0]["to_failure"]) == ("as long as you can", True)
    assert hang["sets"][0]["weight_kg"] is None
    assert (skips["sets"][0]["reps"], skips["sets"][0]["reps_max"]) == (10, None)
    assert skips["sets"][0]["duration_seconds"] is None


def test_the_check_needs_sign_in_and_a_limit(client: TestClient, user_a: SignedInUser) -> None:
    assert client.post(CHECK, json={"text": "x"}).status_code == 401
    too_long = client.post(CHECK, json={"text": "x" * 300_001}, headers=user_a.headers)
    assert too_long.status_code == 422


def test_equal_sets_of_an_exercise_may_be_listed_one_by_one() -> None:
    data = routine()
    data["workouts"][0]["variants"][0]["stages"][0]["exercises"] = [
        exercise("Squats", {"reps": 10}, {"reps": 8}, {"to_failure": True, "weight_kg": 2.5})
    ]

    sets = ProgramDocument.model_validate(data).workouts[0].variants[0].stages[0].exercises[0].sets

    assert [(item.count, item.reps, item.weight_kg) for item in sets] == [
        (1, 10, None),
        (1, 8, None),
        (1, None, 2.5),
    ]
