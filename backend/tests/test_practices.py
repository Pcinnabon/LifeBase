"""Practices: checklists on their own days, run as programs of the `practice` kind. The
full or short version, the 70% rule, any past day, no plan, streaks, the archive and
isolation. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.schemas.programs import PracticeDefinition
from tests.conftest import SignedInUser
from tests.test_missed_workouts import log_past, started_days_ago
from tests.test_programs import definition as program_definition
from tests.test_workouts import EVERY_DAY, PROGRAMS, SESSIONS, TODAY, ZONE, local_today, tick


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def practice_document(*, short: bool = True) -> dict[str, Any]:
    items = [{"name": f"Item {number}", "dose": {"reps_min": 10}} for number in range(1, 10)] + [
        {"name": "Plank", "dose": {"duration_seconds": 30}}
    ]
    document: dict[str, Any] = {
        "format": "lifebase.practice",
        "version": 1,
        "name": "Demo practice",
        "items": items,
    }
    if short:
        document["short_items"] = items[:3]
    return document


def practice_of(
    client: TestClient,
    user: SignedInUser,
    *,
    weekdays: list[int] | None = None,
    short: bool = True,
) -> dict[str, Any]:
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user.headers)
    body = {"definition": practice_document(short=short), "weekdays": weekdays or EVERY_DAY}
    response = client.post(PROGRAMS, json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def start_practice(
    client: TestClient, user: SignedInUser, practice_id: str, **extra: Any
) -> tuple[int, dict[str, Any]]:
    body = {"id": str(uuid.uuid4()), "program_id": practice_id, **extra}
    response = client.post(SESSIONS, json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def finish(client: TestClient, user: SignedInUser, workout_id: str) -> dict[str, Any]:
    response = client.patch(
        f"{SESSIONS}/{workout_id}", json={"finished": True}, headers=user.headers
    )
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def test_start_a_practice(client: TestClient, user_a: SignedInUser) -> None:
    # Two days a week: a practice takes any number of days.
    practice = practice_of(client, user_a, weekdays=[2, 6])

    assert practice["kind"] == "practice"
    assert practice["definition"] == {
        **practice_document(),
        "description": "",
        "items": [
            {"name": item["name"], "tip": "", "dose": _full_dose(item["dose"])}
            for item in practice_document()["items"]
        ],
        "short_items": [
            {"name": item["name"], "tip": "", "dose": _full_dose(item["dose"])}
            for item in practice_document()["short_items"]
        ],
    }
    assert practice["weekdays"] == [2, 6]
    assert practice["position"] is None
    assert practice["streak"] == {"current": 0, "best": 0}
    assert len(practice["upcoming"]) == 6
    assert {item["variant_name"] for item in practice["upcoming"]} == {"full"}


def _full_dose(dose: dict[str, Any]) -> dict[str, Any]:
    return {
        "reps_min": None,
        "reps_max": None,
        "duration_seconds": None,
        "weight_kg": None,
        "per_side": False,
        "note": "",
        **dose,
    }


def test_list_by_kind(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a)
    program = client.post(
        PROGRAMS,
        json={"definition": program_definition(), "weekdays": [1, 3, 5]},
        headers=user_a.headers,
    ).json()

    def ids(**params: str) -> list[str]:
        page = client.get(PROGRAMS, params=params, headers=user_a.headers).json()
        return [item["id"] for item in page["items"]]

    assert ids() == [program["id"], practice["id"]]
    assert ids(kind="practice") == [practice["id"]]
    assert ids(kind="program") == [program["id"]]
    summary = client.get(PROGRAMS, params={"kind": "practice"}, headers=user_a.headers).json()
    assert summary["items"][0]["position"] is None
    assert summary["items"][0]["kind"] == "practice"


def test_full_and_short_versions(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a)

    status, short = start_practice(client, user_a, practice["id"], version="short")

    assert status == 201
    assert short["planned"]["variant_name"] == "short"
    assert short["total_sets"] == 3
    assert [exercise["name"] for exercise in short["planned"]["exercises"]] == [
        "Item 1",
        "Item 2",
        "Item 3",
    ]
    client.delete(f"{SESSIONS}/{short['id']}", headers=user_a.headers)
    _, full = start_practice(client, user_a, practice["id"])
    assert full["planned"]["variant_name"] == "full"
    assert full["total_sets"] == 10
    assert full["planned"]["exercises"][9]["load"]["duration_seconds"] == 30
    # A practice item is done once, with no rest after it.
    assert full["planned"]["exercises"][9]["load"]["rest_seconds"] == 0
    assert full["kind"] == "practice"


def test_no_short_version(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a, short=False)

    status, body = start_practice(client, user_a, practice["id"], version="short")

    assert (status, body) == (422, {"error": {"code": "practice_no_short_version"}})


def test_a_day_counts_at_70_percent(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a)
    _, workout = start_practice(client, user_a, practice["id"])

    assert finish(client, user_a, tick(client, user_a, workout, 6)["id"])["status"] == "partial"
    client.patch(f"{SESSIONS}/{workout['id']}", json={"finished": False}, headers=user_a.headers)
    tick(client, user_a, workout, 7)
    assert finish(client, user_a, workout["id"])["status"] == "done"

    again = client.get(f"{PROGRAMS}/{practice['id']}", headers=user_a.headers).json()
    assert again["streak"] == {"current": 1, "best": 1}


def test_today_shows_practices(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a)

    today = client.get(TODAY, headers=user_a.headers).json()

    item = today["programs"][0]
    assert item["kind"] == "practice"
    assert item["scheduled"] is True
    assert item["has_short_version"] is True
    assert item["break_offer"] is None
    assert item["next_workout"]["variant_name"] == "full"
    assert item["streak"] == {"current": 0, "best": 0}
    assert item["program_id"] == practice["id"]


def test_any_past_day_can_be_logged(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    practice = practice_of(client, user_a)
    started_days_ago(db_session, practice, 10)
    today = local_today()
    _, workout = start_practice(client, user_a, practice["id"])

    # Unlike a program, a practice's earlier day can be logged after a later one.
    status, past = log_past(client, user_a, practice["id"], today - timedelta(days=5))
    assert status == 201
    assert past["status"] == "done"
    status, earlier = log_past(client, user_a, practice["id"], today - timedelta(days=8))
    assert status == 201
    again, _ = log_past(client, user_a, practice["id"], today - timedelta(days=5))
    assert again == 409
    too_early, _ = log_past(client, user_a, practice["id"], today - timedelta(days=11))
    assert too_early == 422
    # Any of its days can be deleted.
    response = client.delete(f"{SESSIONS}/{earlier['id']}", headers=user_a.headers)
    assert response.status_code == 204
    assert workout["open"] is True


def test_a_practice_has_no_plan(client: TestClient, user_a: SignedInUser) -> None:
    practice = practice_of(client, user_a)

    response = client.post(
        f"{PROGRAMS}/{practice['id']}/shifts", json={"action": "forward"}, headers=user_a.headers
    )

    assert (response.status_code, response.json()) == (
        409,
        {"error": {"code": "practice_has_no_plan"}},
    )


def test_streaks(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    today = local_today()
    # Every day but yesterday's weekday.
    yesterday = today - timedelta(days=1)
    weekdays = [day for day in EVERY_DAY if day != yesterday.isoweekday()]
    practice = practice_of(client, user_a, weekdays=weekdays)
    started_days_ago(db_session, practice, 12)
    for days_ago in (12, 11, 10, 8, 7, 6, 5, 3, 2):
        status, _ = log_past(client, user_a, practice["id"], today - timedelta(days=days_ago))
        assert status == 201

    streak = _streak(client, user_a, practice["id"])

    # Day 9 broke the first run (3 days); 4 and 1 ago: day 4 broke the second run (4 days),
    # day 1 is off the schedule, and today is not over yet.
    assert streak == {"current": 2, "best": 4}
    # A counted day off the schedule adds to the streak.
    log_past(client, user_a, practice["id"], yesterday)
    assert _streak(client, user_a, practice["id"]) == {"current": 3, "best": 4}
    _, workout = start_practice(client, user_a, practice["id"])
    tick(client, user_a, workout, 10)
    finish(client, user_a, workout["id"])
    assert _streak(client, user_a, practice["id"]) == {"current": 4, "best": 4}
    client.post(f"{PROGRAMS}/{practice['id']}/archive", headers=user_a.headers)
    assert _streak(client, user_a, practice["id"]) == {"current": 0, "best": 4}


def _streak(client: TestClient, user: SignedInUser, practice_id: str) -> Any:
    return client.get(f"{PROGRAMS}/{practice_id}", headers=user.headers).json()["streak"]


def test_a_missed_day_of_a_practice(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    practice = practice_of(client, user_a)
    started_days_ago(db_session, practice, 3)
    day = (local_today() - timedelta(days=2)).isoformat()

    response = client.post(
        "/api/v1/sessions/bulk-status",
        json={"from": day, "to": day, "status": "skipped_sick"},
        headers=user_a.headers,
    )

    assert response.status_code == 200
    calendar = client.get(
        "/api/v1/workouts/calendar", params={"from": day, "to": day}, headers=user_a.headers
    ).json()
    assert [entry["status"] for entry in calendar["entries"]] == ["skipped_sick"]
    assert calendar["entries"][0]["variant_name"] == "full"
    assert calendar["entries"][0]["kind"] == "practice"
    assert calendar["entries"][0]["variant_index"] == 0


def test_schedule_restore_and_limits(
    client: TestClient,
    user_a: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
    make_client: Callable[[], TestClient],
) -> None:
    practice = practice_of(client, user_a, weekdays=[1])

    changed = client.patch(
        f"{PROGRAMS}/{practice['id']}", json={"weekdays": [1, 2, 3, 4]}, headers=user_a.headers
    )
    assert changed.json()["weekdays"] == [1, 2, 3, 4]
    repeated = client.patch(
        f"{PROGRAMS}/{practice['id']}", json={"weekdays": [1, 1]}, headers=user_a.headers
    )
    assert repeated.json() == {"error": {"code": "program_schedule_mismatch"}}

    monkeypatch.setenv("MAX_ACTIVE_PRACTICES_PER_USER", "1")
    limited = make_client()
    second = limited.post(
        PROGRAMS,
        json={"definition": practice_document(), "weekdays": [2]},
        headers=user_a.headers,
    )
    assert second.json() == {"error": {"code": "active_practice_limit_reached"}}
    # Programs have their own limit.
    program = limited.post(
        PROGRAMS,
        json={"definition": program_definition(), "weekdays": [1, 3, 5]},
        headers=user_a.headers,
    )
    assert program.status_code == 201
    limited.post(f"{PROGRAMS}/{practice['id']}/archive", headers=user_a.headers)
    assert (
        limited.post(
            PROGRAMS,
            json={"definition": practice_document(), "weekdays": [2]},
            headers=user_a.headers,
        ).status_code
        == 201
    )
    restored = limited.post(f"{PROGRAMS}/{practice['id']}/restore", json={}, headers=user_a.headers)
    assert restored.json() == {"error": {"code": "active_practice_limit_reached"}}


@pytest.mark.parametrize(
    "change",
    [
        {"items": []},
        {"items": [{"name": "No dose"}]},
        {"short_items": [{"name": "x", "dose": {}}]},
        {"workouts_per_week": 3},
        {"format": "lifebase.other"},
    ],
)
def test_invalid_practices_are_rejected(
    client: TestClient, user_a: SignedInUser, change: dict[str, Any]
) -> None:
    body = {"definition": {**practice_document(), **change}, "weekdays": [1]}

    response = client.post(PROGRAMS, json=body, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_practices_are_personal(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    practice = practice_of(client, user_a)
    _, workout = start_practice(client, user_a, practice["id"])

    assert client.get(f"{PROGRAMS}/{practice['id']}", headers=user_b.headers).status_code == 404
    assert start_practice(client, user_b, practice["id"])[0] == 404
    assert client.get(f"{SESSIONS}/{workout['id']}", headers=user_b.headers).status_code == 404
    assert (
        client.get(PROGRAMS, params={"kind": "practice"}, headers=user_b.headers).json()["total"]
        == 0
    )


def test_as_program_keeps_the_items() -> None:
    practice = PracticeDefinition.model_validate(practice_document())

    program = practice.as_program(4)

    assert program.workouts_per_week == 4
    assert [variant.name for variant in program.day_types[0].variants] == ["full", "short"]
    assert all(
        exercise.loads[0].sets == 1 for exercise in program.day_types[0].variants[0].exercises
    )
