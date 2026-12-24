"""Missed days with reasons, marking a period, logging a past workout and the calendar;
personal. Made-up data."""

from collections.abc import Callable
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import WorkoutSession, WorkoutStatus
from tests.conftest import SignedInUser
from tests.training import (
    CALENDAR,
    PROGRAMS,
    SESSIONS,
    days,
    get_program,
    live_in_zone,
    local_today,
    log_past,
    mark,
    program_of,
    routine,
    start,
    today_of,
)


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


# ---- Missed days ----


def test_mark_a_period_and_clear_it(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=6)
    today = local_today()
    status, done_day = log_past(client, user_a, program["id"], today - timedelta(days=5))
    assert status == 201, done_day

    # Five days without a workout get the reason; the logged one keeps its workout.
    status, result = mark(client, user_a, today - timedelta(days=6), today, "skipped_unable")
    assert status == 200, result
    assert result == {"changed": 6}
    entries = days(client, user_a, today - timedelta(days=6), today)
    assert [entry["status"] for entry in entries] == [
        "skipped_unable",
        "done",
        *["skipped_unable"] * 5,
    ]
    # Nothing was done on a missed day, and it never takes a turn.
    assert (entries[0]["workout_name"], entries[0]["total_sets"]) == (None, 0)
    assert (entries[1]["workout_name"], entries[1]["letter_index"]) == ("Upper", 0)
    assert (entries[1]["done_sets"], entries[1]["total_sets"]) == (4, 4)
    assert today_of(client, user_a)["choices"][0]["workout_name"] == "Lower"

    # A changed reason, then cleared: the days are missed without a reason again.
    assert mark(client, user_a, today, today, "skipped_unwilling")[1] == {"changed": 1}
    assert mark(client, user_a, today, today, "skipped_unwilling")[1] == {"changed": 0}
    assert mark(client, user_a, today - timedelta(days=6), today, None)[1] == {"changed": 6}
    statuses = [entry["status"] for entry in days(client, user_a, today - timedelta(days=6), today)]
    assert statuses == ["missed", "done", *["missed"] * 4, "planned"]


def test_a_missed_today_can_still_be_trained(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    today = local_today()
    mark(client, user_a, today, today, "skipped_unable")
    assert today_of(client, user_a)["session"] is None

    workout = start(client, user_a, program["id"])

    assert workout["status"] is None
    assert [entry["status"] for entry in days(client, user_a, today, today)] == ["open"]


def test_a_missed_day_is_not_a_workout(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=3)
    today = local_today()
    mark(client, user_a, today - timedelta(days=1), today - timedelta(days=1), "skipped_unwilling")
    skip = db_session.scalars(
        select(WorkoutSession).where(WorkoutSession.status == WorkoutStatus.SKIPPED_UNWILLING)
    ).one()
    # An earlier logged workout is still the latest one: a missed day comes after it.
    status, earlier = log_past(client, user_a, program["id"], today - timedelta(days=2))
    assert status == 201, earlier
    assert client.get(f"{SESSIONS}/{earlier['id']}", headers=user_a.headers).json()["reopenable"]

    url = f"{SESSIONS}/{skip.id}"
    reopened = client.patch(url, json={"finished": False}, headers=user_a.headers)
    assert reopened.status_code == 409
    assert reopened.json()["error"]["code"] == "workout_skipped"
    # A missed day's mark can go, whatever comes after it.
    start(client, user_a, program["id"])
    assert client.delete(url, headers=user_a.headers).status_code == 204


def test_marking_checks_the_period_and_the_program(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    today = local_today()
    for first, last in [
        (today, today - timedelta(days=1)),
        (today, today + timedelta(days=1)),
        (today - timedelta(days=400), today),
    ]:
        status, body = mark(client, user_a, first, last, "skipped_unwilling")
        assert status == 422
        assert body["error"]["code"] == "workout_period_invalid"
    # Another member's program is not found.
    status, body = mark(client, user_b, today, today, "skipped_unwilling", program_id=program["id"])
    assert status == 404
    assert body["error"]["code"] == "program_not_found"
    # One program, then the archived one.
    status, body = mark(client, user_a, today, today, "skipped_unwilling", program_id=program["id"])
    assert (status, body) == (200, {"changed": 1})
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    status, body = mark(client, user_a, today, today, None, program_id=program["id"])
    assert status == 409
    assert body["error"]["code"] == "program_archived"


def test_marking_a_period_reaches_only_own_programs(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program_of(client, user_a, days_ago=3)
    live_in_zone(client, user_b)
    today = local_today()
    first = today - timedelta(days=3)
    before = days(client, user_a, first, today)

    assert mark(client, user_b, first, today, "skipped_unable") == (200, {"changed": 0})

    assert days(client, user_a, first, today) == before


# ---- A past workout ----


def test_log_a_past_workout(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=3)
    today = local_today()
    two_days_ago = today - timedelta(days=2)
    mark(client, user_a, two_days_ago, two_days_ago, "skipped_unwilling")

    status, workout = log_past(client, user_a, program["id"], two_days_ago)

    # Done with every set of every stage, replacing the missed-day mark.
    assert status == 201, workout
    assert workout["date"] == two_days_ago.isoformat()
    assert workout["status"] == "done"
    assert workout["done_sets"] == workout["total_sets"] > 0
    assert all(item["done"] for item in workout["marks"])
    assert get_program(client, user_a, program["id"])["progress"]["done"] == 1
    # The same day again, or a day before it: refused.
    status, body = log_past(client, user_a, program["id"], two_days_ago)
    assert (status, body["error"]["code"]) == (409, "workout_exists")
    status, body = log_past(client, user_a, program["id"], today - timedelta(days=3))
    assert (status, body["error"]["code"]) == (409, "workout_not_latest")
    # Before the program's start or in the future.
    for day in (today - timedelta(days=4), today + timedelta(days=1)):
        status, body = log_past(client, user_a, program["id"], day)
        assert (status, body["error"]["code"]) == (422, "workout_date_invalid")
    # Not while a workout is open.
    start(client, user_a, program["id"])
    status, body = log_past(client, user_a, program["id"], today - timedelta(days=1))
    assert (status, body["error"]["code"]) == (409, "workout_open")


def test_log_another_workout_on_a_past_day(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=3)

    status, workout = log_past(
        client, user_a, program["id"], local_today() - timedelta(days=1), workout_index=1
    )

    assert (status, workout["workout"]["workout_name"]) == (201, "Lower")
    following = today_of(client, user_a)["choices"][0]
    assert (following["workout_name"], following["letter_index"]) == ("Upper", 1)


def test_any_past_day_of_a_program_without_turns(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, routine(), days_ago=10)
    today = local_today()
    workout = start(client, user_a, program["id"])

    # Every day is the same, so an earlier one can be logged after a later one.
    assert log_past(client, user_a, program["id"], today - timedelta(days=5))[0] == 201
    status, earlier = log_past(client, user_a, program["id"], today - timedelta(days=8))
    assert (status, earlier["status"]) == (201, "done")
    assert log_past(client, user_a, program["id"], today - timedelta(days=5))[0] == 409
    assert log_past(client, user_a, program["id"], today - timedelta(days=11))[0] == 422
    # Any of its days can be deleted.
    response = client.delete(f"{SESSIONS}/{earlier['id']}", headers=user_a.headers)
    assert response.status_code == 204
    assert workout["open"] is True


# ---- The streak ----


def test_streaks(client: TestClient, user_a: SignedInUser) -> None:
    today = local_today()
    # Every day but yesterday's weekday.
    yesterday = today - timedelta(days=1)
    weekdays = [day for day in range(1, 8) if day != yesterday.isoweekday()]
    program = program_of(client, user_a, routine(), weekdays=weekdays, days_ago=12)
    for days_ago in (12, 11, 10, 8, 7, 6, 5, 3, 2):
        assert log_past(client, user_a, program["id"], today - timedelta(days=days_ago))[0] == 201

    def streak() -> object:
        return get_program(client, user_a, program["id"])["streak"]

    # Day 9 broke the first run (3 days), day 4 the second one (4 days); yesterday is off
    # the schedule, and today is not over yet.
    assert streak() == {"current": 2, "best": 4}
    # "I can't" keeps the streak, "I don't feel like it" does not.
    fourth = today - timedelta(days=4)
    mark(client, user_a, fourth, fourth, "skipped_unwilling")
    assert streak() == {"current": 2, "best": 4}
    mark(client, user_a, fourth, fourth, "skipped_unable")
    assert streak() == {"current": 6, "best": 6}
    # A counted day off the schedule adds to it.
    log_past(client, user_a, program["id"], yesterday)
    assert streak() == {"current": 7, "best": 7}
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    assert streak() == {"current": 0, "best": 7}


# ---- The calendar ----


def test_calendar(client: TestClient, user_a: SignedInUser) -> None:
    today = local_today()
    tomorrow = today.isoweekday() % 7 + 1
    program = program_of(client, user_a, weekdays=[tomorrow], days_ago=14)
    entries = days(client, user_a, today - timedelta(days=14), today + timedelta(days=14))

    # One day a week: missed before today, planned after it, each with its turn.
    assert [entry["status"] for entry in entries] == ["missed", "missed", "planned", "planned"]
    assert all(entry["program_id"] == program["id"] for entry in entries)
    assert all(entry["program_name"] == "Demo program" for entry in entries)
    assert entries[0]["session_id"] is None
    assert [(entry["workout_name"], entry["letter_index"]) for entry in entries] == [
        (None, None),
        (None, None),
        ("Upper", 0),
        ("Lower", None),
    ]
    # Only the last of the coming days: its turn is counted from today.
    last = days(client, user_a, today + timedelta(days=8), today + timedelta(days=14))
    assert last == entries[3:]
    response = client.get(
        CALENDAR,
        params={"from": today.isoformat(), "to": (today - timedelta(days=1)).isoformat()},
        headers=user_a.headers,
    )
    assert response.status_code == 422
    # An archived program has no coming days; the missed ones stay in its history.
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    after = days(client, user_a, today - timedelta(days=14), today + timedelta(days=14))
    assert after == entries[:2]


def test_the_calendar_is_personal(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    start(client, user_a, program["id"])

    assert days(client, user_b, local_today(), local_today() + timedelta(days=3)) == []
