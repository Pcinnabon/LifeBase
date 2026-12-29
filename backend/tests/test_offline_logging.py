"""Workouts logged on a device without a network and sent later.

Each queued change carries the moment it was made on the device (`made_at`): it is
accepted when it is not in the future and at most 48 hours old, it decides the day of a
started workout, and a change made while the workout was open still counts after the
workout was finished on its own at midnight.
"""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SignedInUser
from tests.training import (
    SESSIONS,
    TODAY,
    ZONE,
    change,
    counted,
    local_today,
    program_of,
    routine,
    today_of,
    zone_for,
)


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def yesterday_at(hour: int, minute: int = 0) -> str:
    """A moment of the member's yesterday, as the device sends it."""
    day = local_today() - timedelta(days=1)
    return datetime.combine(day, time(hour, minute), ZoneInfo(ZONE)).isoformat()


def ago(**delta: float) -> str:
    return (datetime.now(UTC) - timedelta(**delta)).isoformat()


def start_at(
    client: TestClient, user: SignedInUser, program_id: str, made_at: str, **extra: Any
) -> tuple[int, dict[str, Any]]:
    body = {"id": str(uuid.uuid4()), "program_id": program_id, "made_at": made_at, **extra}
    response = client.post(SESSIONS, json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def mark_at(
    client: TestClient, user: SignedInUser, workout: dict[str, Any], count: int, made_at: str
) -> tuple[int, dict[str, Any]]:
    """Ticks the first `count` sets off at a moment on the device."""
    marks = [{**item, "done": True} for item in counted(workout)[:count]]
    response = client.put(
        f"{SESSIONS}/{workout['id']}/sets",
        json={"sets": marks, "made_at": made_at},
        headers=user.headers,
    )
    data: dict[str, Any] = response.json()
    return response.status_code, data


def update_at(
    client: TestClient, user: SignedInUser, workout_id: str, made_at: str, **body: Any
) -> tuple[int, dict[str, Any]]:
    response = client.patch(
        f"{SESSIONS}/{workout_id}", json={**body, "made_at": made_at}, headers=user.headers
    )
    data: dict[str, Any] = response.json()
    return response.status_code, data


def test_the_zone_of_these_tests_is_never_near_midnight() -> None:
    day = datetime(2026, 12, 25, tzinfo=UTC)

    for minute in range(24 * 60):
        now = day + timedelta(minutes=minute)
        local = now.astimezone(ZoneInfo(zone_for(now)))
        assert local.date() != now.date(), now
        assert (local - timedelta(hours=1)).date() == local.date(), now
        assert (local + timedelta(hours=1)).date() == local.date(), now


def test_a_workout_logged_offline_last_night_counts(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, days_ago=3)

    status, started = start_at(client, user_a, program["id"], yesterday_at(23, 0))
    # The next request finishes yesterday's open workout on its own, with nothing ticked.
    closed = client.get(f"{SESSIONS}/{started['id']}", headers=user_a.headers).json()
    marked_status, marked = mark_at(client, user_a, started, 3, yesterday_at(23, 20))
    note_status, noted = update_at(
        client, user_a, started["id"], yesterday_at(23, 25), note="Late but done"
    )
    finish_status, finished = update_at(
        client, user_a, started["id"], yesterday_at(23, 40), finished=True
    )

    assert status == 201
    assert started["date"] == (local_today() - timedelta(days=1)).isoformat()
    assert started["open"] is True
    assert closed["status"] == "partial"
    # The marks were made while the workout was open, so they count after midnight.
    assert marked_status == 200
    assert marked["done_sets"] == 3
    assert marked["status"] == "done"
    assert (note_status, noted["note"]) == (200, "Late but done")
    # Finishing keeps the moment the member finished on the device.
    assert finish_status == 200
    assert finished["status"] == "done"
    assert datetime.fromisoformat(finished["finished_at"]) == datetime.fromisoformat(
        yesterday_at(23, 40)
    )
    today = client.get(TODAY, headers=user_a.headers).json()["programs"][0]
    assert today["session"] is None
    assert today["choices"][0]["workout_name"] == "Lower"


def test_a_workout_started_offline_today_is_todays(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a)

    status, started = start_at(client, user_a, program["id"], ago(minutes=30))
    marked_status, marked = mark_at(client, user_a, started, 3, ago(minutes=20))
    finish_status, finished = update_at(
        client, user_a, started["id"], ago(minutes=10), finished=True
    )

    assert status == 201
    assert started["date"] == local_today().isoformat()
    assert marked_status == 200
    assert marked["open"] is True
    assert finish_status == 200
    assert finished["status"] == "done"
    finished_at = datetime.fromisoformat(finished["finished_at"])
    assert datetime.now(UTC) - finished_at > timedelta(minutes=9)


def test_the_moment_on_the_device_has_bounds(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)

    future = start_at(client, user_a, program["id"], ago(minutes=-10))
    too_old = start_at(client, user_a, program["id"], ago(hours=49))
    naive = start_at(client, user_a, program["id"], datetime.now().isoformat())  # noqa: DTZ005
    both = start_at(client, user_a, program["id"], ago(minutes=1), day=local_today().isoformat())
    # A device clock a minute ahead counts as now.
    status, started = start_at(client, user_a, program["id"], ago(minutes=-1))
    late_mark = mark_at(client, user_a, started, 1, ago(hours=49))

    assert future == (422, {"error": {"code": "device_time_invalid"}})
    assert too_old == (422, {"error": {"code": "device_time_invalid"}})
    assert naive[0] == 422
    assert naive[1]["error"]["code"] == "validation_error"
    assert both[0] == 422
    assert both[1]["error"]["code"] == "validation_error"
    assert status == 201
    assert started["date"] == local_today().isoformat()
    assert late_mark == (422, {"error": {"code": "device_time_invalid"}})


def test_an_offline_start_meets_what_was_logged_meanwhile(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a)

    before_start = start_at(client, user_a, program["id"], yesterday_at(20))
    earlier = (local_today() - timedelta(days=3)).isoformat()
    change(client, user_a, program["id"], start_date=earlier)
    # A workout started today on another device comes after yesterday.
    status, today_workout = start_at(client, user_a, program["id"], ago(minutes=5))
    not_latest = start_at(client, user_a, program["id"], yesterday_at(20))
    client.delete(f"{SESSIONS}/{today_workout['id']}", headers=user_a.headers)
    first = start_at(client, user_a, program["id"], yesterday_at(20))
    second = start_at(client, user_a, program["id"], yesterday_at(21))

    assert before_start == (422, {"error": {"code": "workout_date_invalid"}})
    assert status == 201
    assert not_latest == (409, {"error": {"code": "workout_not_latest"}})
    assert first[0] == 201
    assert second == (409, {"error": {"code": "workout_exists"}})


def test_changes_after_the_day_or_the_finish_are_refused(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, days_ago=3)
    _, started = start_at(client, user_a, program["id"], yesterday_at(22))
    client.get(TODAY, headers=user_a.headers)

    # Made after midnight: the workout's day was over, it no longer took marks.
    after_midnight = mark_at(client, user_a, started, 3, ago(minutes=1))
    # Sent without a moment: the change is made now, after the workout was finished.
    no_moment = client.put(
        f"{SESSIONS}/{started['id']}/sets",
        json={"sets": [{**counted(started)[0], "done": True}]},
        headers=user_a.headers,
    )
    marked_status, marked = mark_at(client, user_a, started, 1, yesterday_at(22, 30))

    assert after_midnight == (409, {"error": {"code": "workout_finished"}})
    assert no_moment.status_code == 409
    assert no_moment.json() == {"error": {"code": "workout_finished"}}
    assert marked_status == 200
    assert marked["done_sets"] == 1
    assert marked["status"] == "partial"


def test_marks_made_before_a_finish_on_another_device_count(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a)
    _, started = start_at(client, user_a, program["id"], ago(minutes=30))
    # Another device finished the workout with nothing ticked.
    client.patch(f"{SESSIONS}/{started['id']}", json={"finished": True}, headers=user_a.headers)

    status, marked = mark_at(client, user_a, started, 3, ago(minutes=20))
    later = mark_at(client, user_a, started, 4, ago(seconds=-30))

    assert status == 200
    assert marked["status"] == "done"
    assert later == (409, {"error": {"code": "workout_finished"}})


def test_another_choice_made_offline(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, routine(), days_ago=3)

    # The plans of every choice are there to start without a network.
    short = today_of(client, user_a)["choices"][1]
    status, started = start_at(
        client,
        user_a,
        program["id"],
        yesterday_at(7),
        workout_index=short["workout_index"],
        variant_index=short["variant_index"],
    )
    again = start_at(client, user_a, program["id"], yesterday_at(8))
    marked_status, marked = mark_at(client, user_a, started, 3, yesterday_at(7, 10))

    assert status == 201
    assert started["workout"]["stages"] == short["stages"]
    assert started["date"] == (local_today() - timedelta(days=1)).isoformat()
    assert again == (409, {"error": {"code": "workout_exists"}})
    assert (marked_status, marked["status"]) == (200, "done")


def test_a_shorter_version_chosen_offline_after_midnight(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, routine(), days_ago=3)
    _, started = start_at(client, user_a, program["id"], yesterday_at(23))
    _, marked = mark_at(client, user_a, started, 3, yesterday_at(23, 10))

    status, short = update_at(client, user_a, started["id"], yesterday_at(23, 20), variant_index=1)

    # Three of ten did not count; three of three in the short version do.
    assert marked["status"] == "partial"
    assert (status, short["status"], short["total_sets"]) == (200, "done", 3)


def test_offline_changes_reach_only_own_workouts(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    _, started = start_at(client, user_a, program["id"], ago(minutes=5))

    start_other = start_at(client, user_b, program["id"], ago(minutes=5))
    mark_other = mark_at(client, user_b, started, 1, ago(minutes=1))
    update_other = update_at(client, user_b, started["id"], ago(minutes=1), finished=True)

    assert start_other == (404, {"error": {"code": "program_not_found"}})
    assert mark_other == (404, {"error": {"code": "workout_not_found"}})
    assert update_other == (404, {"error": {"code": "workout_not_found"}})
    mine = client.get(f"{SESSIONS}/{started['id']}", headers=user_a.headers).json()
    assert mine["done_sets"] == 0
    assert mine["open"] is True


def test_late_changes_reach_only_own_workouts(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    other_program = program_of(client, user_b)
    _, started = start_at(client, user_a, program["id"], ago(minutes=30))
    finished = client.patch(
        f"{SESSIONS}/{started['id']}", json={"finished": True}, headers=user_a.headers
    ).json()

    # Made while A's workout was open: it would count for A, never for B.
    mark_other = mark_at(client, user_b, started, 4, ago(minutes=20))
    update_other = update_at(
        client, user_b, started["id"], ago(minutes=20), variant_index=1, finished=True
    )
    # B's start with A's workout id is refused and leaves A's workout alone.
    taken = client.post(
        SESSIONS,
        json={"id": started["id"], "program_id": other_program["id"], "made_at": ago(hours=1)},
        headers=user_b.headers,
    )

    assert mark_other == (404, {"error": {"code": "workout_not_found"}})
    assert update_other == (404, {"error": {"code": "workout_not_found"}})
    assert taken.status_code == 409
    assert taken.json() == {"error": {"code": "workout_exists"}}
    mine = client.get(f"{SESSIONS}/{started['id']}", headers=user_a.headers).json()
    assert mine["done_sets"] == 0
    assert mine["status"] == finished["status"]
    assert mine["workout"] == started["workout"]
    assert mine["finished_at"] == finished["finished_at"]
    assert mine["program_id"] == program["id"]
    assert mine["date"] == started["date"]
