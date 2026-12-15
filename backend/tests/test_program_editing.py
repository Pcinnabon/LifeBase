"""Editing an active program or practice in place: the document is replaced, logged
workouts keep their own copy, the plan pointer stays; personal. Made-up data."""

import copy
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SignedInUser
from tests.test_practices import practice_document, practice_of
from tests.test_programs import definition
from tests.test_workouts import TODAY, finish, program_of, start, tick

PROGRAMS = "/api/v1/programs"
SESSIONS = "/api/v1/sessions"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def edited(document: dict[str, Any]) -> dict[str, Any]:
    """The same program with other names and a heavier first load."""
    changed = copy.deepcopy(document)
    changed["name"] = "Edited program"
    variant = changed["day_types"][0]["variants"][0]
    variant["exercises"][0]["name"] = "Diamond push-ups"
    variant["exercises"][0]["loads"][0]["sets"] = 4
    changed["day_types"][1]["variants"][0]["exercises"][0]["name"] = "Goblet squats"
    return changed


def replace(client: TestClient, user: SignedInUser, program_id: str, body: dict[str, Any]) -> Any:
    return client.put(f"{PROGRAMS}/{program_id}/definition", json=body, headers=user.headers)


def test_edit_a_program(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    document = edited(program["definition"])

    response = replace(client, user_a, program["id"], {"definition": document})

    assert response.status_code == 200, response.text
    data = response.json()
    assert data["definition"] == document
    assert data["weekdays"] == program["weekdays"]
    assert data["updated_at"] > program["updated_at"]
    assert data["upcoming"][0]["day_type_name"] == "Day A"
    stored = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert stored["definition"] == document


def test_logged_workouts_keep_what_was_planned(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, len(workout["sets"]))
    finish(client, user_a, workout["id"])

    replace(client, user_a, program["id"], {"definition": edited(program["definition"])})

    logged = client.get(f"{SESSIONS}/{workout['id']}", headers=user_a.headers).json()
    assert logged["planned"] == workout["planned"]
    assert logged["planned"]["exercises"][0]["name"] == "Push-ups"
    # The plan pointer stays: the next workout is Day B, now from the new document.
    after = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert after["position"]["completed_workouts"] == 1
    today = client.get(TODAY, headers=user_a.headers).json()
    next_workout = today["programs"][0]["next_workout"]
    assert next_workout["day_type_name"] == "Day B"
    assert next_workout["exercises"][0]["name"] == "Goblet squats"


def test_fewer_day_types_move_the_next_workout(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, len(workout["sets"]))
    finish(client, user_a, workout["id"])
    document = copy.deepcopy(program["definition"])
    document["day_types"] = document["day_types"][:1]

    response = replace(client, user_a, program["id"], {"definition": document})

    assert response.status_code == 200
    assert response.json()["upcoming"][0]["day_type_name"] == "Day A"


def test_other_workouts_per_week_need_new_days(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    document = {**program["definition"], "workouts_per_week": 3}

    without_days = replace(client, user_a, program["id"], {"definition": document})
    with_days = replace(
        client, user_a, program["id"], {"definition": document, "weekdays": [6, 2, 4]}
    )

    assert without_days.status_code == 422
    assert without_days.json() == {"error": {"code": "program_schedule_mismatch"}}
    assert with_days.status_code == 200
    assert with_days.json()["weekdays"] == [2, 4, 6]
    assert with_days.json()["definition"]["workouts_per_week"] == 3


def test_edit_a_practice(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a, weekdays=[1, 3])
    document = practice_document(short=False)
    document["name"] = "Evening stretch"

    response = replace(
        client, user_a, practice["id"], {"definition": document, "weekdays": [2, 4, 6, 7]}
    )

    assert response.status_code == 200, response.text
    assert response.json()["definition"]["short_items"] == []
    assert response.json()["weekdays"] == [2, 4, 6, 7]
    assert response.json()["kind"] == "practice"


def test_the_kind_stays(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    practice = practice_of(client, user_a)

    to_practice = replace(client, user_a, program["id"], {"definition": practice_document()})
    to_program = replace(client, user_a, practice["id"], {"definition": definition()})

    for response in (to_practice, to_program):
        assert response.status_code == 422
        assert response.json() == {"error": {"code": "program_kind_mismatch"}}
    stored = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert stored["definition"] == program["definition"]


def test_an_archived_program_is_not_edited(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)

    response = replace(client, user_a, program["id"], {"definition": program["definition"]})

    assert response.status_code == 409
    assert response.json() == {"error": {"code": "program_archived"}}


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"definition": {"format": "lifebase.program", "version": 1}},
        {"definition": definition(), "weekdays": None},
        {"definition": definition(), "status": "archived"},
    ],
)
def test_invalid_edits_are_rejected(
    client: TestClient, user_a: SignedInUser, body: dict[str, Any]
) -> None:
    program = program_of(client, user_a)

    response = replace(client, user_a, program["id"], body)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    stored = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert stored["definition"] == program["definition"]


def test_others_cannot_edit(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    program = program_of(client, user_a)

    response = replace(client, user_b, program["id"], {"definition": edited(definition())})

    assert response.status_code == 404
    assert response.json() == {"error": {"code": "program_not_found"}}
    stored = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert stored["definition"] == program["definition"]
