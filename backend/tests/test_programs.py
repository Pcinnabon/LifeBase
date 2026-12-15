"""Workout programs through the API: start, reschedule, stop, the archive; a member
reaches only their own programs. Made-up data only."""

import copy
from collections.abc import Callable
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from tests.conftest import SignedInUser

PROGRAMS = "/api/v1/programs"


def definition(name: str = "Demo program") -> dict[str, Any]:
    """A small valid program: two phases, two day types, two variants of the first."""
    return {
        "format": "lifebase.program",
        "version": 1,
        "name": name,
        "description": "Made-up program for tests.",
        "workouts_per_week": 3,
        "phases": [
            {"name": "Start", "note": "Learn the moves.", "weeks": 2},
            {"name": "Growth", "weeks": 4},
        ],
        "day_types": [
            {
                "name": "Day A",
                "focus": "upper body",
                "warmup": [
                    {"name": "Arm circles", "dose": {"reps_min": 10, "per_side": True}},
                ],
                "variants": [
                    {
                        "name": "Classic",
                        "warmup": [{"name": "Light push-ups", "dose": {"reps_min": 5}}],
                        "exercises": [
                            {
                                "name": "Push-ups",
                                "tip": "Body in one line.",
                                "loads": [
                                    {"sets": 2, "reps_min": 6, "reps_max": 8, "note": "bench"},
                                    {"sets": 3, "reps_min": 8, "reps_max": 10},
                                ],
                            },
                            {
                                "name": "Plank",
                                "loads": [
                                    {"sets": 2, "duration_seconds": 20, "rest_seconds": 45},
                                    {"sets": 3, "duration_seconds": 40},
                                ],
                            },
                        ],
                    },
                    {
                        "name": "Wide grip",
                        "exercises": [
                            {
                                "name": "Dumbbell row",
                                "loads": [
                                    {"sets": 2, "reps_min": 10, "weight_kg": 5, "per_side": True},
                                    {"sets": 3, "reps_min": 10, "weight_kg": 7.5, "per_side": True},
                                ],
                            }
                        ],
                    },
                ],
            },
            {
                "name": "Day B",
                "variants": [
                    {
                        "name": "Legs",
                        "exercises": [
                            {
                                "name": "Squats",
                                "loads": [
                                    {"sets": 2, "reps_min": 10},
                                    {"sets": 3, "reps_min": 12},
                                ],
                            }
                        ],
                    }
                ],
            },
        ],
    }


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def start(
    client: TestClient,
    user: SignedInUser,
    *,
    program: dict[str, Any] | None = None,
    weekdays: list[int] | None = None,
    **extra: Any,
) -> dict[str, Any]:
    body = {"definition": program or definition(), "weekdays": weekdays or [5, 1, 3], **extra}
    response = client.post(PROGRAMS, json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    value: dict[str, Any] = response.json()
    return value


def names(client: TestClient, user: SignedInUser, **params: Any) -> list[tuple[str, str]]:
    page = client.get(PROGRAMS, params=params, headers=user.headers).json()
    return [(item["name"], item["status"]) for item in page["items"]]


def test_no_programs_at_first(client: TestClient, user_a: SignedInUser) -> None:
    page = client.get(PROGRAMS, headers=user_a.headers).json()

    assert page == {"items": [], "total": 0, "limit": 50, "offset": 0}


def test_start_a_program(client: TestClient, user_a: SignedInUser) -> None:
    client.patch("/api/v1/auth/me", json={"timezone": "Pacific/Kiritimati"}, headers=user_a.headers)

    program = start(client, user_a)

    assert program["status"] == "active"
    assert program["weekdays"] == [1, 3, 5]
    # No start date given: today in the member's time zone.
    today = datetime.now(ZoneInfo("Pacific/Kiritimati")).date().isoformat()
    assert program["start_date"] == today
    assert program["archived_at"] is None
    # Defaults are filled in, so the stored document is complete.
    stored = program["definition"]
    assert stored["day_types"][1]["warmup"] == []
    assert stored["day_types"][0]["variants"][0]["exercises"][1]["loads"][0] == {
        "sets": 2,
        "reps_min": None,
        "reps_max": None,
        "duration_seconds": 20,
        "weight_kg": None,
        "per_side": False,
        "note": "",
        "rest_seconds": 45,
    }
    assert client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json() == program
    summary = client.get(PROGRAMS, headers=user_a.headers).json()["items"][0]
    assert summary == {
        "id": program["id"],
        "kind": "program",
        "name": "Demo program",
        "status": "active",
        "weekdays": [1, 3, 5],
        "start_date": today,
        "archived_at": None,
        "created_at": program["created_at"],
        "position": program["position"],
        "streak": {"current": 0, "best": 0},
    }
    assert program["position"] == {
        "completed_workouts": 0,
        "sequence": 0,
        "week": 1,
        "workout_in_week": 1,
        "phase_index": 0,
        "phase_name": "Start",
    }
    assert len(program["upcoming"]) == 6


def test_a_given_start_date_is_kept(client: TestClient, user_a: SignedInUser) -> None:
    assert start(client, user_a, start_date="2026-03-02")["start_date"] == "2026-03-02"


def test_a_downloaded_definition_starts_the_same_program(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    # The file a member downloads is the definition; another person can start it as it is.
    shared = start(client, user_a)["definition"]

    copy_of_it = start(client, user_b, program=shared, weekdays=[2, 4, 6])

    assert copy_of_it["definition"] == shared


def test_several_programs_run_side_by_side(client: TestClient, user_a: SignedInUser) -> None:
    # For example strength three days a week and sport drills on two other days.
    drills = definition("Drills")
    drills["workouts_per_week"] = 2
    start(client, user_a, program=definition("Strength"), weekdays=[1, 3, 5])
    start(client, user_a, program=drills, weekdays=[2, 4])
    # The days of two programs may overlap: two workouts on one day.
    start(client, user_a, program=drills, weekdays=[1, 6])

    assert names(client, user_a, status="active") == [
        ("Drills", "active"),
        ("Drills", "active"),
        ("Strength", "active"),
    ]


def test_archive_a_program(client: TestClient, user_a: SignedInUser) -> None:
    first = start(client, user_a, program=definition("First"))
    start(client, user_a, program=definition("Second"))
    path = f"{PROGRAMS}/{first['id']}"

    response = client.post(f"{path}/archive", headers=user_a.headers)

    assert response.status_code == 200
    assert response.json()["status"] == "archived"
    assert response.json()["archived_at"] is not None
    assert client.get(path, headers=user_a.headers).json() == response.json()
    assert names(client, user_a) == [("Second", "active"), ("First", "archived")]
    assert names(client, user_a, status="archived") == [("First", "archived")]
    assert names(client, user_a, status="active") == [("Second", "active")]
    # An archived program stays as it is.
    again = client.post(f"{path}/archive", headers=user_a.headers)
    assert (again.status_code, again.json()) == (409, {"error": {"code": "program_archived"}})
    reschedule = client.patch(path, json={"weekdays": [2, 4, 6]}, headers=user_a.headers)
    assert reschedule.json() == {"error": {"code": "program_archived"}}


def test_the_list_is_paginated(client: TestClient, user_a: SignedInUser) -> None:
    for number in range(3):
        start(client, user_a, program=definition(f"Program {number}"))

    page = client.get(PROGRAMS, params={"limit": 2, "offset": 1}, headers=user_a.headers).json()

    assert page["total"] == 3
    assert [item["name"] for item in page["items"]] == ["Program 1", "Program 0"]


def test_change_the_schedule(client: TestClient, user_a: SignedInUser) -> None:
    program = start(client, user_a)
    path = f"{PROGRAMS}/{program['id']}"

    response = client.patch(
        path, json={"weekdays": [7, 2, 4], "start_date": "2026-04-01"}, headers=user_a.headers
    )

    assert response.status_code == 200
    assert (response.json()["weekdays"], response.json()["start_date"]) == (
        [2, 4, 7],
        "2026-04-01",
    )
    assert response.json()["updated_at"] > program["updated_at"]
    only_days = client.patch(path, json={"weekdays": [1, 2, 3]}, headers=user_a.headers)
    assert only_days.json()["start_date"] == "2026-04-01"


@pytest.mark.parametrize("weekdays", [[1, 3], [1, 3, 5, 6], [1, 1, 3]])
def test_the_days_must_match_workouts_per_week(
    client: TestClient, user_a: SignedInUser, weekdays: list[int]
) -> None:
    body = {"definition": definition(), "weekdays": weekdays}
    response = client.post(PROGRAMS, json=body, headers=user_a.headers)
    assert response.status_code == 422
    assert response.json() == {"error": {"code": "program_schedule_mismatch"}}

    path = f"{PROGRAMS}/{start(client, user_a)['id']}"
    response = client.patch(path, json={"weekdays": weekdays}, headers=user_a.headers)
    assert response.json() == {"error": {"code": "program_schedule_mismatch"}}
    assert client.get(path, headers=user_a.headers).json()["weekdays"] == [1, 3, 5]


@pytest.mark.parametrize(
    "body",
    [{"weekdays": [0, 1, 2]}, {"weekdays": [1, 2, 8]}, {"weekdays": None}, {"status": "x"}],
)
def test_invalid_schedule_changes_are_rejected(
    client: TestClient, user_a: SignedInUser, body: dict[str, Any]
) -> None:
    path = f"{PROGRAMS}/{start(client, user_a)['id']}"

    response = client.patch(path, json=body, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_the_number_of_programs_is_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_PROGRAMS_PER_USER", "2")
    get_settings.cache_clear()
    first = start(client, user_a)
    client.post(f"{PROGRAMS}/{first['id']}/archive", headers=user_a.headers)
    start(client, user_a)

    body = {"definition": definition(), "weekdays": [1, 3, 5]}
    response = client.post(PROGRAMS, json=body, headers=user_a.headers)

    # Archived programs count too.
    assert response.status_code == 409
    assert response.json() == {"error": {"code": "program_limit_reached"}}


def test_the_number_of_active_programs_is_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_ACTIVE_PROGRAMS_PER_USER", "2")
    get_settings.cache_clear()
    first = start(client, user_a)
    start(client, user_a)
    body = {"definition": definition(), "weekdays": [1, 3, 5]}

    response = client.post(PROGRAMS, json=body, headers=user_a.headers)

    assert response.status_code == 409
    assert response.json() == {"error": {"code": "active_program_limit_reached"}}
    # Archiving one makes room.
    client.post(f"{PROGRAMS}/{first['id']}/archive", headers=user_a.headers)
    assert client.post(PROGRAMS, json=body, headers=user_a.headers).status_code == 201


def _broken(change: Callable[[dict[str, Any]], None]) -> dict[str, Any]:
    program = copy.deepcopy(definition())
    change(program)
    return program


def _too_many_weeks(program: dict[str, Any]) -> None:
    # Three phases of 52, 52 and 1 weeks: more than two years.
    program["phases"][0]["weeks"] = 52
    program["phases"][1]["weeks"] = 52
    program["phases"].append({"name": "Extra", "weeks": 1})
    for day_type in program["day_types"]:
        for variant in day_type["variants"]:
            for exercise in variant["exercises"]:
                exercise["loads"].append(exercise["loads"][-1])


def _first_load(program: dict[str, Any]) -> dict[str, Any]:
    load: dict[str, Any] = program["day_types"][0]["variants"][0]["exercises"][0]["loads"][0]
    return load


@pytest.mark.parametrize(
    "program",
    [
        _broken(lambda p: p.update(format="other.program")),
        _broken(lambda p: p.update(version=2)),
        _broken(lambda p: p.update(unknown_field=1)),
        _broken(lambda p: p.update(name="  ")),
        _broken(lambda p: p.update(workouts_per_week=8)),
        _broken(lambda p: p.update(phases=[])),
        _broken(lambda p: p.update(day_types=[])),
        _broken(lambda p: p["phases"].append({"name": "Extra", "weeks": 1})),
        _broken(_too_many_weeks),
        _broken(lambda p: p["day_types"][0]["variants"][0].update(exercises=[])),
        _broken(lambda p: _first_load(p).update(reps_min=None, reps_max=None, note="")),
        _broken(lambda p: _first_load(p).update(reps_min=None)),
        _broken(lambda p: _first_load(p).update(reps_min=9, reps_max=8)),
        _broken(lambda p: _first_load(p).update(sets=0)),
        _broken(lambda p: _first_load(p).update(weight_kg=-1)),
        _broken(lambda p: _first_load(p).update(note="N" * 101)),
        _broken(lambda p: p["day_types"][0]["warmup"][0].update(dose={})),
    ],
)
def test_invalid_programs_are_rejected(
    client: TestClient, user_a: SignedInUser, program: dict[str, Any]
) -> None:
    body = {"definition": program, "weekdays": [1, 3, 5]}

    response = client.post(PROGRAMS, json=body, headers=user_a.headers)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    # The details say where the problem is, so the website can point to it.
    assert error["details"][0]["loc"][:2] == ["body", "definition"]
    assert client.get(PROGRAMS, headers=user_a.headers).json()["total"] == 0


def test_members_reach_only_their_own_programs(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = start(client, user_a)
    path = f"{PROGRAMS}/{program['id']}"
    not_found = {"error": {"code": "program_not_found"}}

    assert client.get(path, headers=user_b.headers).json() == not_found
    assert client.get(PROGRAMS, headers=user_b.headers).json()["total"] == 0
    other_days = client.patch(path, json={"weekdays": [2, 4, 6]}, headers=user_b.headers)
    assert (other_days.status_code, other_days.json()) == (404, not_found)
    archive = client.post(f"{path}/archive", headers=user_b.headers)
    assert (archive.status_code, archive.json()) == (404, not_found)
    # B's programs live next to A's without touching them.
    start(client, user_b)
    assert client.get(path, headers=user_a.headers).json() == program
    assert client.get(PROGRAMS, headers=user_a.headers).json()["total"] == 1


def test_a_missing_program(client: TestClient, user_a: SignedInUser) -> None:
    path = f"{PROGRAMS}/00000000-0000-0000-0000-000000000000"

    assert client.get(path, headers=user_a.headers).status_code == 404


def test_programs_need_sign_in(client: TestClient) -> None:
    for method, path in [("GET", PROGRAMS), ("POST", PROGRAMS)]:
        assert client.request(method, path).status_code == 401


def archived(client: TestClient, user: SignedInUser, **kwargs: Any) -> dict[str, Any]:
    program = start(client, user, **kwargs)
    response = client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user.headers)
    value: dict[str, Any] = response.json()
    return value


def test_restore_an_archived_program(client: TestClient, user_a: SignedInUser) -> None:
    program = archived(client, user_a, start_date="2026-03-02")
    path = f"{PROGRAMS}/{program['id']}"

    response = client.post(f"{path}/restore", json={}, headers=user_a.headers)

    assert response.status_code == 200
    restored = response.json()
    assert (restored["status"], restored["archived_at"]) == ("active", None)
    assert (restored["weekdays"], restored["start_date"]) == ([1, 3, 5], "2026-03-02")
    again = client.post(f"{path}/restore", json={}, headers=user_a.headers)
    assert (again.status_code, again.json()) == (409, {"error": {"code": "program_active"}})


def test_restore_on_other_days(client: TestClient, user_a: SignedInUser) -> None:
    program = archived(client, user_a)
    path = f"{PROGRAMS}/{program['id']}/restore"

    wrong = client.post(path, json={"weekdays": [2, 4]}, headers=user_a.headers)
    assert wrong.json() == {"error": {"code": "program_schedule_mismatch"}}
    body = {"weekdays": [2, 4, 6], "start_date": "2026-05-04"}
    restored = client.post(path, json=body, headers=user_a.headers).json()

    assert (restored["weekdays"], restored["start_date"]) == ([2, 4, 6], "2026-05-04")


def test_restore_respects_the_active_limit(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_ACTIVE_PROGRAMS_PER_USER", "1")
    get_settings.cache_clear()
    program = archived(client, user_a)
    start(client, user_a)
    path = f"{PROGRAMS}/{program['id']}"

    body = {"weekdays": [2, 4, 6]}
    response = client.post(f"{path}/restore", json=body, headers=user_a.headers)

    assert response.json() == {"error": {"code": "active_program_limit_reached"}}
    kept = client.get(path, headers=user_a.headers).json()
    assert (kept["status"], kept["weekdays"]) == ("archived", [1, 3, 5])


def test_delete_an_archived_program(client: TestClient, user_a: SignedInUser) -> None:
    active = start(client, user_a)
    gone = archived(client, user_a)

    refused = client.delete(f"{PROGRAMS}/{active['id']}", headers=user_a.headers)
    assert (refused.status_code, refused.json()) == (409, {"error": {"code": "program_active"}})
    assert client.delete(f"{PROGRAMS}/{gone['id']}", headers=user_a.headers).status_code == 204

    assert client.get(f"{PROGRAMS}/{gone['id']}", headers=user_a.headers).status_code == 404
    assert [
        item["id"] for item in client.get(PROGRAMS, headers=user_a.headers).json()["items"]
    ] == [active["id"]]


def test_others_cannot_restore_or_delete(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = archived(client, user_a)
    path = f"{PROGRAMS}/{program['id']}"

    assert client.post(f"{path}/restore", json={}, headers=user_b.headers).status_code == 404
    assert client.delete(path, headers=user_b.headers).status_code == 404
    assert client.get(path, headers=user_a.headers).json() == program
