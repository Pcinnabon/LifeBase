"""The fields and requests of the website's old Workouts pages, in the shape of format 1.
They go away with those pages (roadmap step 11.5, part 2), and this file with them."""

import uuid
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SignedInUser
from tests.former import former_practice, former_program
from tests.training import (
    EVERY_DAY,
    PROGRAMS,
    SESSIONS,
    document,
    get_program,
    program_of,
    start,
    today_of,
)


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def start_old(
    client: TestClient, user: SignedInUser, definition: dict[str, Any], weekdays: list[int]
) -> dict[str, Any]:
    body = {"definition": definition, "weekdays": weekdays}
    response = client.post(PROGRAMS, json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def test_an_old_program(client: TestClient, user_a: SignedInUser) -> None:
    program = start_old(client, user_a, former_program(), [1, 3, 5])

    definition = program["definition"]
    assert (program["kind"], definition["version"]) == ("program", 1)
    assert definition["workouts_per_week"] == 3
    assert [phase["weeks"] for phase in definition["phases"]] == [2]
    upper = definition["day_types"][0]["variants"][0]
    assert [item["name"] for item in upper["warmup"]] == ["Arm circles", "Light push-ups"]
    push_ups = upper["exercises"][0]
    assert push_ups["tip"] == "Body in one line."
    assert push_ups["loads"] == [
        {
            "sets": 2,
            "reps_min": 6,
            "reps_max": 8,
            "duration_seconds": None,
            "weight_kg": None,
            "per_side": False,
            "note": "bench",
            "rest_seconds": 0,
        }
    ]
    assert program["position"] == {
        "completed_workouts": 0,
        "sequence": 0,
        "week": 1,
        "workout_in_week": 1,
        "phase_index": 0,
        "phase_name": "1/6",
    }
    assert [item["day_type_name"] for item in program["upcoming"]] == ["Day A", "Day B"]
    summary = client.get(PROGRAMS, headers=user_a.headers).json()["items"][0]
    assert (summary["kind"], summary["position"]) == ("program", program["position"])


def test_an_old_practice(client: TestClient, user_a: SignedInUser) -> None:
    practice = start_old(client, user_a, former_practice(), EVERY_DAY)

    assert (practice["kind"], practice["position"]) == ("practice", None)
    assert [item["name"] for item in practice["definition"]["short_items"]] == [
        "Item 1",
        "Item 2",
        "Item 3",
    ]
    today = today_of(client, user_a)
    assert today["has_short_version"] is True
    assert len(today["next_workout"]["exercises"]) == 10
    assert len(today["short_workout"]["exercises"]) == 3
    workout = start(client, user_a, practice["id"], version="short")
    assert (workout["kind"], len(workout["sets"])) == ("practice", 3)
    refused = client.post(
        SESSIONS,
        json={
            "id": str(uuid.uuid4()),
            "program_id": start_old(client, user_a, former_program(), [1])["id"],
            "version": "short",
        },
        headers=user_a.headers,
    )
    assert refused.json() == {"error": {"code": "workout_choice_invalid"}}


def test_the_lists_by_kind(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    practices = [
        start_old(client, user_a, former_practice(short=short), EVERY_DAY)["id"]
        for short in (True, False)
    ]

    def ids(**params: Any) -> tuple[list[str], int]:
        page = client.get(PROGRAMS, params=params, headers=user_a.headers).json()
        return [item["id"] for item in page["items"]], page["total"]

    assert ids(kind="program") == ([program["id"]], 1)
    assert ids(kind="practice", status="active") == (practices[::-1], 2)
    assert ids(kind="practice", limit=1, offset=1) == ([practices[0]], 2)
    assert ids(kind="practice", status="archived") == ([], 0)


def test_old_marks_and_the_warmup(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    url = f"{SESSIONS}/{workout['id']}"
    assert workout["sets"][0] == {"exercise": 0, "set": 0, "done": False}
    assert len(workout["planned"]["warmup"]) == 2
    assert workout["planned"]["exercises"][1]["load"]["duration_seconds"] == 20

    ticked = client.put(
        f"{url}/sets",
        json={"sets": [{"exercise": 1, "set": 0, "done": True}]},
        headers=user_a.headers,
    ).json()
    warmed = client.patch(url, json={"warmup_done": [1, 1]}, headers=user_a.headers).json()
    wrong = client.patch(url, json={"warmup_done": [2]}, headers=user_a.headers)
    no_set = client.put(
        f"{url}/sets",
        json={"sets": [{"exercise": 2, "set": 0, "done": True}]},
        headers=user_a.headers,
    )

    done = [item for item in ticked["marks"] if item["done"]]
    assert done == [{"stage": 1, "exercise": 1, "set": 0, "done": True}]
    assert warmed["warmup_done"] == [1]
    assert (warmed["marks"][0]["done"], warmed["marks"][1]["done"]) == (False, True)
    assert (wrong.status_code, no_set.status_code) == (422, 422)
    client.patch(url, json={"finished": True}, headers=user_a.headers)
    late = client.patch(url, json={"warmup_done": []}, headers=user_a.headers)
    assert late.json() == {"error": {"code": "workout_finished"}}
    stats = client.get("/api/v1/stats/workouts", headers=user_a.headers).json()["programs"][0]
    assert (stats["warmups_planned"], stats["warmups_done"]) == (1, 0)


def test_the_old_editor(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    # Ten workouts are more than three weeks of three: four in the old editor.
    program = program_of(client, user_a, document(total_workouts=10), weekdays=[1, 3, 5])
    path = f"{PROGRAMS}/{program['id']}/definition"
    edited = {**program["definition"], "name": "Edited"}
    assert edited["phases"][0]["weeks"] == 4

    renamed = client.put(path, json={"definition": edited}, headers=user_a.headers).json()
    edited["phases"][0]["weeks"] = 2
    shorter = client.put(
        path, json={"definition": edited, "weekdays": [2, 4]}, headers=user_a.headers
    ).json()
    refused = client.put(path, json={"definition": edited}, headers=user_b.headers)

    assert (renamed["document"]["name"], renamed["document"]["total_workouts"]) == ("Edited", 10)
    assert (shorter["document"]["total_workouts"], shorter["weekdays"]) == (6, [2, 4])
    assert (refused.status_code, refused.json()["error"]["code"]) == (404, "program_not_found")
    assert get_program(client, user_a, program["id"])["document"] == shorter["document"]
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    archived = client.put(path, json={"definition": edited}, headers=user_a.headers)
    assert archived.json() == {"error": {"code": "program_archived"}}


def test_an_old_sample(client: TestClient, user_a: SignedInUser) -> None:
    samples = "/api/v1/program-samples"
    listed = client.get(samples, headers=user_a.headers).json()
    assert [(item["code"], item["kind"], item["weeks"]) for item in listed] == [
        ("evening-stretching", "practice", None),
        ("full-body-home", "program", 8),
        ("morning-exercises", "practice", None),
    ]
    sample = client.get(f"{samples}/full-body-home", headers=user_a.headers).json()

    program = start_old(client, user_a, sample, [1, 3, 5])

    assert program["document"]["total_workouts"] == 24
    missing = client.get(f"{samples}/nothing", headers=user_a.headers)
    assert (missing.status_code, missing.json()) == (
        404,
        {"error": {"code": "program_sample_not_found"}},
    )
