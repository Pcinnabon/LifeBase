"""Missed days with reasons, marking a period, logging a past workout, the calendar and
plan shifts (by hand and after a break); personal. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import PlanShift, Program, WorkoutSession, WorkoutStatus
from tests.conftest import SignedInUser
from tests.test_workouts import (
    PROGRAMS,
    SESSIONS,
    TODAY,
    finish,
    local_today,
    program_of,
    start,
    tick,
)

BULK = f"{SESSIONS}/bulk-status"
CALENDAR = "/api/v1/workouts/calendar"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def started_days_ago(db_session: Session, program: dict[str, Any], days: int) -> None:
    """Pretends the program started `days` days ago."""
    row = db_session.get(Program, uuid.UUID(program["id"]))
    assert row is not None
    row.start_date = local_today() - timedelta(days=days)
    db_session.commit()


def log_past(
    client: TestClient, user: SignedInUser, program_id: str, day: date
) -> tuple[int, dict[str, Any]]:
    body = {"id": str(uuid.uuid4()), "program_id": program_id, "day": day.isoformat()}
    response = client.post(SESSIONS, json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def mark(
    client: TestClient,
    user: SignedInUser,
    first: date,
    last: date,
    status: str | None,
    **extra: Any,
) -> tuple[int, dict[str, Any]]:
    body = {"from": first.isoformat(), "to": last.isoformat(), "status": status, **extra}
    response = client.post(BULK, json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def days(client: TestClient, user: SignedInUser, first: date, last: date) -> list[Any]:
    response = client.get(
        CALENDAR,
        params={"from": first.isoformat(), "to": last.isoformat()},
        headers=user.headers,
    )
    assert response.status_code == 200, response.text
    entries: list[Any] = response.json()["entries"]
    return entries


def today_of(client: TestClient, user: SignedInUser) -> dict[str, Any]:
    data: dict[str, Any] = client.get(TODAY, headers=user.headers).json()["programs"][0]
    return data


def shift(
    client: TestClient, user: SignedInUser, program_id: str, action: str
) -> tuple[int, dict[str, Any]]:
    response = client.post(
        f"{PROGRAMS}/{program_id}/shifts", json={"action": action}, headers=user.headers
    )
    data: dict[str, Any] = response.json()
    return response.status_code, data


def sequence_of(client: TestClient, user: SignedInUser, program_id: str) -> int:
    data = client.get(f"{PROGRAMS}/{program_id}", headers=user.headers).json()
    value: int = data["position"]["sequence"]
    return value


# ---- Missed days ----


def test_mark_a_period_and_clear_it(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 6)
    today = local_today()
    status, done_day = log_past(client, user_a, program["id"], today - timedelta(days=5))
    assert status == 201, done_day

    # Five days without a workout get the reason; the logged one keeps its workout.
    status, result = mark(client, user_a, today - timedelta(days=6), today, "skipped_sick")
    assert status == 200, result
    assert result == {"changed": 6}
    entries = days(client, user_a, today - timedelta(days=6), today)
    assert [entry["status"] for entry in entries] == [
        "skipped_sick",
        "done",
        *["skipped_sick"] * 5,
    ]
    # A missed day keeps the workout the plan waited for: the one after the logged day.
    assert entries[0]["day_type_name"] == "Day B"
    # Missed days never move the plan.
    assert sequence_of(client, user_a, program["id"]) == 1

    # A changed reason, then cleared: the days are missed without a reason again.
    assert mark(client, user_a, today, today, "rest")[1] == {"changed": 1}
    assert mark(client, user_a, today, today, "rest")[1] == {"changed": 0}
    assert mark(client, user_a, today - timedelta(days=6), today, None)[1] == {"changed": 6}
    statuses = [entry["status"] for entry in days(client, user_a, today - timedelta(days=6), today)]
    assert statuses == ["missed", "done", *["missed"] * 4, "planned"]


def test_a_missed_today_can_still_be_trained(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    today = local_today()
    mark(client, user_a, today, today, "skipped_busy")
    assert today_of(client, user_a)["session"] is None

    workout = start(client, user_a, program["id"])

    assert workout["status"] is None
    assert [entry["status"] for entry in days(client, user_a, today, today)] == ["open"]


def test_a_missed_day_is_not_a_workout(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 3)
    today = local_today()
    mark(client, user_a, today - timedelta(days=1), today - timedelta(days=1), "skipped_lazy")
    skip = db_session.scalars(
        select(WorkoutSession).where(WorkoutSession.status == WorkoutStatus.SKIPPED_LAZY)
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
        status, body = mark(client, user_a, first, last, "rest")
        assert status == 422
        assert body["error"]["code"] == "workout_period_invalid"
    # Another member's program is not found.
    status, body = mark(client, user_b, today, today, "rest", program_id=program["id"])
    assert status == 404
    assert body["error"]["code"] == "program_not_found"
    # One program, then the archived one.
    assert mark(client, user_a, today, today, "rest", program_id=program["id"])[1] == {"changed": 1}
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    status, body = mark(client, user_a, today, today, None, program_id=program["id"])
    assert status == 409
    assert body["error"]["code"] == "program_archived"


# ---- A past workout ----


def test_log_a_past_workout(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 3)
    today = local_today()
    two_days_ago = today - timedelta(days=2)
    mark(client, user_a, two_days_ago, two_days_ago, "skipped_lazy")

    status, workout = log_past(client, user_a, program["id"], two_days_ago)

    # Done with every set and the warmup, replacing the missed-day mark.
    assert status == 201, workout
    assert workout["date"] == two_days_ago.isoformat()
    assert workout["status"] == "done"
    assert workout["done_sets"] == workout["total_sets"] > 0
    assert workout["warmup_done"] == list(range(len(workout["planned"]["warmup"])))
    assert sequence_of(client, user_a, program["id"]) == 1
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


# ---- The calendar ----


def test_calendar(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    program = program_of(client, user_a, every_day=False)
    started_days_ago(db_session, program, 14)
    today = local_today()
    entries = days(client, user_a, today - timedelta(days=14), today + timedelta(days=7))

    # One day a week: missed before today, planned after it.
    assert [entry["status"] for entry in entries] == ["missed", "missed", "planned"]
    assert all(entry["program_id"] == program["id"] for entry in entries)
    assert entries[0]["session_id"] is None
    response = client.get(
        CALENDAR,
        params={"from": today.isoformat(), "to": (today - timedelta(days=1)).isoformat()},
        headers=user_a.headers,
    )
    assert response.status_code == 422
    # An archived program shows its logged days only.
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    assert days(client, user_a, today - timedelta(days=14), today + timedelta(days=7)) == []


# ---- Plan shifts ----


def test_shift_by_hand_and_undo(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    url = f"{PROGRAMS}/{program['id']}/shifts"

    status, body = shift(client, user_a, program["id"], "back")
    assert (status, body["error"]["code"]) == (409, "plan_at_start")
    status, forward = shift(client, user_a, program["id"], "forward")
    assert status == 201, forward
    # The program here has 7 workouts a week.
    assert (forward["kind"], forward["workouts"], forward["undoable"]) == ("manual", 7, True)
    assert sequence_of(client, user_a, program["id"]) == 7
    status, back = shift(client, user_a, program["id"], "back")
    assert back["workouts"] == -7
    assert sequence_of(client, user_a, program["id"]) == 0

    history = client.get(url, headers=user_a.headers).json()
    assert history["total"] == 2
    assert [item["undoable"] for item in history["items"]] == [True, False]
    # Only the latest shift can be undone.
    older = client.delete(f"{url}/{forward['id']}", headers=user_a.headers)
    assert older.json()["error"]["code"] == "plan_shift_not_latest"
    assert client.delete(f"{url}/{back['id']}", headers=user_a.headers).status_code == 204
    assert sequence_of(client, user_a, program["id"]) == 7
    # A workout after a shift fixes it; an open one blocks shifting.
    workout = start(client, user_a, program["id"])
    assert workout["planned"]["sequence"] == 7
    status, body = shift(client, user_a, program["id"], "forward")
    assert (status, body["error"]["code"]) == (409, "workout_open")
    finish(client, user_a, workout["id"])
    undo = client.delete(f"{url}/{forward['id']}", headers=user_a.headers)
    assert undo.json()["error"]["code"] == "plan_shift_not_latest"
    missing = client.delete(f"{url}/{uuid.uuid4()}", headers=user_a.headers)
    assert missing.json()["error"]["code"] == "plan_shift_not_found"


@pytest.mark.parametrize(("gap", "weeks"), [(7, 0), (8, 1), (14, 1), (15, 2), (28, 2), (29, 4)])
def test_a_break_offers_to_go_back(
    client: TestClient, user_a: SignedInUser, db_session: Session, gap: int, weeks: int
) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 60)
    today = local_today()
    # Thirty counted workouts, the last one `gap` days ago.
    for row in range(30):
        status, body = log_past(
            client, user_a, program["id"], today - timedelta(days=gap + 29 - row)
        )
        assert status == 201, body

    offer = today_of(client, user_a)["break_offer"]

    if not weeks:
        assert offer is None
        status, body = shift(client, user_a, program["id"], "accept_break")
        assert (status, body["error"]["code"]) == (409, "no_break_offer")
        return
    assert offer == {"days": gap, "weeks": weeks, "workouts": weeks * 7}
    status, answer = shift(client, user_a, program["id"], "accept_break")
    assert status == 201, answer
    assert (answer["kind"], answer["workouts"], answer["break_days"]) == (
        "break",
        -min(weeks * 7, 30),
        gap,
    )
    assert sequence_of(client, user_a, program["id"]) == 30 - min(weeks * 7, 30)
    # Answered: asked no more.
    assert today_of(client, user_a)["break_offer"] is None


def test_decline_a_break_and_undo_the_answer(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 20)
    log_past(client, user_a, program["id"], local_today() - timedelta(days=10))

    # Never further back than the first workout.
    assert today_of(client, user_a)["break_offer"]["workouts"] == 1
    status, answer = shift(client, user_a, program["id"], "decline_break")
    assert (answer["workouts"], answer["break_days"]) == (0, 10)
    assert sequence_of(client, user_a, program["id"]) == 1
    assert today_of(client, user_a)["break_offer"] is None
    # Undone, the offer comes back; a started workout hides it.
    client.delete(f"{PROGRAMS}/{program['id']}/shifts/{answer['id']}", headers=user_a.headers)
    assert today_of(client, user_a)["break_offer"] is not None
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 1)
    assert today_of(client, user_a)["break_offer"] is None


def test_shifts_are_personal(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    status, own = shift(client, user_a, program["id"], "forward")
    url = f"{PROGRAMS}/{program['id']}/shifts"

    assert shift(client, user_b, program["id"], "back")[0] == 404
    assert client.get(url, headers=user_b.headers).status_code == 404
    assert client.delete(f"{url}/{own['id']}", headers=user_b.headers).status_code == 404
    # Another member's calendar, marks and past workouts do not touch A's program.
    today = local_today()
    assert days(client, user_b, today, today) == []
    # (B's time zone is UTC, behind A's: A's yesterday has come for B too.)
    yesterday = today - timedelta(days=1)
    assert mark(client, user_b, yesterday, yesterday, "rest")[1] == {"changed": 0}
    assert log_past(client, user_b, program["id"], today)[0] == 404
    assert db_session.scalars(select(PlanShift)).one().user_id == user_a.user.id
    # A's archived program cannot be shifted.
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    status, body = shift(client, user_a, program["id"], "forward")
    assert (status, body["error"]["code"]) == (409, "program_archived")
