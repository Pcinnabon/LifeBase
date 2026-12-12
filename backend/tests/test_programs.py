"""Workout programs through the API: start, reschedule, stop, the archive; a member
reaches only their own programs. Made-up data only."""

import copy
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Program, ProgramStatus
from tests.conftest import SignedInUser

PROGRAM = "/api/v1/program"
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
    response = client.post(PROGRAM, json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    value: dict[str, Any] = response.json()
    return value


def test_no_program_at_first(client: TestClient, user_a: SignedInUser) -> None:
    response = client.get(PROGRAM, headers=user_a.headers)

    assert response.status_code == 404
    assert response.json() == {"error": {"code": "program_not_found"}}
    assert client.get(PROGRAMS, headers=user_a.headers).json()["total"] == 0


def test_start_a_program(client: TestClient, user_a: SignedInUser) -> None:
    client.patch("/api/v1/auth/me", json={"timezone": "Pacific/Kiritimati"}, headers=user_a.headers)

    program = start(client, user_a)

    assert program["status"] == "active"
    assert program["weekdays"] == [1, 3, 5]
    # No start date given: today in the member's time zone.
    assert program["start_date"] == datetime.now(ZoneInfo("Pacific/Kiritimati")).date().isoformat()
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
    assert client.get(PROGRAM, headers=user_a.headers).json() == program


def test_a_given_start_date_is_kept(client: TestClient, user_a: SignedInUser) -> None:
    assert start(client, user_a, start_date="2026-03-02")["start_date"] == "2026-03-02"


def test_a_downloaded_definition_starts_the_same_program(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    # The file a member downloads is the definition; another person can start it as it is.
    shared = start(client, user_a)["definition"]

    copy_of_it = start(client, user_b, program=shared, weekdays=[2, 4, 6])

    assert copy_of_it["definition"] == shared


def test_a_new_program_archives_the_current_one(client: TestClient, user_a: SignedInUser) -> None:
    first = start(client, user_a, program=definition("First"))
    second = start(client, user_a, program=definition("Second"))

    assert client.get(PROGRAM, headers=user_a.headers).json()["id"] == second["id"]
    archived = client.get(f"{PROGRAMS}/{first['id']}", headers=user_a.headers).json()
    assert archived["status"] == "archived"
    assert archived["archived_at"] is not None
    page = client.get(PROGRAMS, headers=user_a.headers).json()
    assert [(item["name"], item["status"]) for item in page["items"]] == [
        ("Second", "active"),
        ("First", "archived"),
    ]
    only_archive = client.get(PROGRAMS, params={"status": "archived"}, headers=user_a.headers)
    assert [item["id"] for item in only_archive.json()["items"]] == [first["id"]]


def test_the_list_is_paginated(client: TestClient, user_a: SignedInUser) -> None:
    for number in range(3):
        start(client, user_a, program=definition(f"Program {number}"))

    page = client.get(PROGRAMS, params={"limit": 2, "offset": 1}, headers=user_a.headers).json()

    assert page["total"] == 3
    assert [item["name"] for item in page["items"]] == ["Program 1", "Program 0"]


def test_change_the_schedule(client: TestClient, user_a: SignedInUser) -> None:
    program = start(client, user_a)

    response = client.patch(
        PROGRAM, json={"weekdays": [7, 2, 4], "start_date": "2026-04-01"}, headers=user_a.headers
    )

    assert response.status_code == 200
    assert (response.json()["weekdays"], response.json()["start_date"]) == (
        [2, 4, 7],
        "2026-04-01",
    )
    assert response.json()["updated_at"] > program["updated_at"]
    only_days = client.patch(PROGRAM, json={"weekdays": [1, 2, 3]}, headers=user_a.headers)
    assert only_days.json()["start_date"] == "2026-04-01"


@pytest.mark.parametrize("weekdays", [[1, 3], [1, 3, 5, 6], [1, 1, 3]])
def test_the_days_must_match_workouts_per_week(
    client: TestClient, user_a: SignedInUser, weekdays: list[int]
) -> None:
    body = {"definition": definition(), "weekdays": weekdays}
    response = client.post(PROGRAM, json=body, headers=user_a.headers)
    assert response.status_code == 422
    assert response.json() == {"error": {"code": "program_schedule_mismatch"}}

    start(client, user_a)
    response = client.patch(PROGRAM, json={"weekdays": weekdays}, headers=user_a.headers)
    assert response.json() == {"error": {"code": "program_schedule_mismatch"}}
    assert client.get(PROGRAM, headers=user_a.headers).json()["weekdays"] == [1, 3, 5]


@pytest.mark.parametrize(
    "body",
    [{"weekdays": [0, 1, 2]}, {"weekdays": [1, 2, 8]}, {"weekdays": None}, {"status": "x"}],
)
def test_invalid_schedule_changes_are_rejected(
    client: TestClient, user_a: SignedInUser, body: dict[str, Any]
) -> None:
    start(client, user_a)

    response = client.patch(PROGRAM, json=body, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_stop_the_program(client: TestClient, user_a: SignedInUser) -> None:
    program = start(client, user_a)

    assert client.delete(PROGRAM, headers=user_a.headers).status_code == 204

    assert client.get(PROGRAM, headers=user_a.headers).status_code == 404
    kept = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert kept["status"] == "archived"
    assert client.delete(PROGRAM, headers=user_a.headers).json() == {
        "error": {"code": "program_not_found"}
    }
    assert client.patch(PROGRAM, json={}, headers=user_a.headers).status_code == 404


def test_the_number_of_programs_is_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_PROGRAMS_PER_USER", "2")
    get_settings.cache_clear()
    start(client, user_a)
    start(client, user_a)

    body = {"definition": definition(), "weekdays": [1, 3, 5]}
    response = client.post(PROGRAM, json=body, headers=user_a.headers)

    assert response.status_code == 409
    assert response.json() == {"error": {"code": "program_limit_reached"}}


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

    response = client.post(PROGRAM, json=body, headers=user_a.headers)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    # The details say where the problem is, so the website can point to it.
    assert error["details"][0]["loc"][:2] == ["body", "definition"]
    assert client.get(PROGRAM, headers=user_a.headers).status_code == 404


def test_one_active_program_per_member_in_the_database(
    db_session: Session, user_a: SignedInUser
) -> None:
    for _ in range(2):
        db_session.add(
            Program(
                user_id=user_a.user.id,
                status=ProgramStatus.ACTIVE,
                definition=definition(),
                weekdays=[1, 3, 5],
                start_date=datetime.now(UTC).date(),
            )
        )
    with pytest.raises(IntegrityError):
        db_session.flush()


def test_members_reach_only_their_own_programs(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = start(client, user_a)
    path = f"{PROGRAMS}/{program['id']}"

    assert client.get(path, headers=user_b.headers).json() == {
        "error": {"code": "program_not_found"}
    }
    assert client.get(PROGRAM, headers=user_b.headers).status_code == 404
    assert client.get(PROGRAMS, headers=user_b.headers).json()["total"] == 0
    assert (
        client.patch(PROGRAM, json={"weekdays": [2, 4, 6]}, headers=user_b.headers).status_code
        == 404
    )
    assert client.delete(PROGRAM, headers=user_b.headers).status_code == 404
    # B starting a program does not archive A's.
    start(client, user_b)
    assert client.get(path, headers=user_a.headers).json() == program


def test_programs_need_sign_in(client: TestClient) -> None:
    for method, path in [("GET", PROGRAM), ("POST", PROGRAM), ("GET", PROGRAMS)]:
        assert client.request(method, path).status_code == 401


def test_two_programs_started_at_once_give_a_conflict(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Another request made a program active between our check and our insert.
    def collide(*args: Any, **kwargs: Any) -> Program:
        raise IntegrityError("INSERT", {}, Exception("unique"))

    monkeypatch.setattr("app.routers.programs.start_program", collide)
    body = {"definition": definition(), "weekdays": [1, 3, 5]}

    response = client.post(PROGRAM, json=body, headers=user_a.headers)

    assert response.status_code == 409
    assert response.json() == {"error": {"code": "conflict"}}
