"""Workout statistics per program and practice over a period; personal. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Program
from app.schemas.stats import StatsBucket
from app.services.workout_stats import period_parts
from tests.conftest import SignedInUser
from tests.test_missed_workouts import log_past, mark, started_days_ago
from tests.test_practices import practice_of
from tests.test_workouts import PROGRAMS, finish, local_today, program_of, start, tick

STATS = "/api/v1/stats/workouts"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def stats(client: TestClient, user: SignedInUser, **params: str) -> dict[str, Any]:
    response = client.get(STATS, params=params, headers=user.headers)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def test_a_programs_period(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 6)
    today = local_today()
    # Done in full five days ago, then a sick day and a rest day; two days with no
    # workout and no reason; today's workout is still open.
    status, logged = log_past(client, user_a, program["id"], today - timedelta(days=5))
    assert status == 201, logged
    mark(client, user_a, today - timedelta(days=4), today - timedelta(days=4), "skipped_sick")
    mark(client, user_a, today - timedelta(days=3), today - timedelta(days=3), "rest")
    mark(client, user_a, today - timedelta(days=2), today - timedelta(days=2), "skipped_lazy")
    mark(client, user_a, today - timedelta(days=2), today - timedelta(days=2), None)
    current = tick(client, user_a, start(client, user_a, program["id"]), 1)

    data = stats(client, user_a, period="month")

    assert (data["period"], data["bucket"]) == ("month", "week")
    assert data["first"] == (today - timedelta(days=29)).isoformat()
    assert data["last"] == today.isoformat()
    [item] = data["programs"]
    assert item["program_id"] == program["id"]
    assert (item["kind"], item["status"], item["target_per_week"]) == ("program", "active", 7)
    assert item["name"]
    assert item["scheduled"] == 7
    assert (item["done"], item["partial"]) == (1, 0)
    # Six days before today, the start's included: one done, five missed.
    assert item["missed"] == {
        "skipped_lazy": 0,
        "skipped_sick": 1,
        "skipped_busy": 0,
        "rest": 1,
        "none": 3,
    }
    # Rest days are left out: 1 of 1 + 4.
    assert item["completion"] == 0.2
    assert item["sets_done"] == logged["total_sets"] + 1
    assert item["sets_total"] == logged["total_sets"] + current["total_sets"]
    assert (item["warmups_planned"], item["warmups_done"]) == (1, 1)
    assert item["streak"]["best"] == 1
    # The weeks add up to the totals and cover the period without gaps.
    parts = item["parts"]
    assert sum(part["scheduled"] for part in parts) == 7
    assert sum(part["done"] for part in parts) == 1
    assert sum(part["missed"] for part in parts) == 5
    assert parts[0]["first"] == data["first"]
    assert parts[-1]["last"] == data["last"]
    for earlier, later in zip(parts, parts[1:], strict=False):
        assert date.fromisoformat(later["first"]) == date.fromisoformat(earlier["last"]) + (
            timedelta(days=1)
        )
        assert date.fromisoformat(later["first"]).isoweekday() == 1


def test_partial_workouts_and_periods(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 400)
    workout = tick(client, user_a, start(client, user_a, program["id"]), 1)
    finish(client, user_a, workout["id"])

    [item] = stats(client, user_a, period="quarter")["programs"]
    assert (item["done"], item["partial"]) == (0, 1)

    year = stats(client, user_a, period="year")
    assert year["bucket"] == "month"
    months = year["programs"][0]["parts"][1:]
    assert all(date.fromisoformat(part["first"]).day == 1 for part in months)
    everything = stats(client, user_a, period="all")
    assert everything["first"] == (local_today() - timedelta(days=400)).isoformat()
    assert everything["programs"][0]["missed"]["none"] == 400
    # The default period is a quarter.
    assert stats(client, user_a)["period"] == "quarter"
    assert client.get(STATS, params={"period": "week"}, headers=user_a.headers).status_code == 422


def test_archived_programs_and_practices(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    old = program_of(client, user_a)
    unused = program_of(client, user_a)
    started_days_ago(db_session, old, 3)
    log_past(client, user_a, old["id"], local_today() - timedelta(days=1))
    for item in (old, unused):
        response = client.post(f"{PROGRAMS}/{item['id']}/archive", headers=user_a.headers)
        assert response.status_code == 200, response.text
    practice = practice_of(client, user_a, weekdays=[1, 3, 5])

    # The archived program with a workout in the period is shown, the unused one is not.
    items = stats(client, user_a, period="month")["programs"]
    assert [(item["program_id"], item["status"]) for item in items] == [
        (old["id"], "archived"),
        (practice["id"], "active"),
    ]
    assert items[0]["done"] == 1
    # Today it was archived: no longer scheduled after today, and today is not missed.
    assert items[0]["missed"]["none"] == 2
    assert items[0]["streak"]["current"] == 0
    assert (items[1]["kind"], items[1]["target_per_week"]) == ("practice", 3)

    # One program, archived and unused too.
    [item] = stats(client, user_a, program_id=unused["id"])["programs"]
    assert (item["program_id"], item["done"], item["completion"]) == (unused["id"], 0, None)


def test_archived_before_today(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    started_days_ago(db_session, program, 10)
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)
    row = db_session.get(Program, uuid.UUID(program["id"]))
    assert row is not None and row.archived_at is not None
    row.archived_at -= timedelta(days=5)
    db_session.commit()

    [item] = stats(client, user_a, program_id=program["id"], period="month")["programs"]
    # Scheduled from the start to the day it was archived; missed before that day.
    assert item["scheduled"] == 6
    assert item["missed"]["none"] == 5


def test_stats_are_personal(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    program = program_of(client, user_a)

    assert stats(client, user_b)["programs"] == []
    response = client.get(STATS, params={"program_id": program["id"]}, headers=user_b.headers)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "program_not_found"
    response = client.get(STATS, params={"program_id": str(uuid.uuid4())}, headers=user_a.headers)
    assert response.status_code == 404


def test_period_parts() -> None:
    weeks = list(period_parts(date(2026, 12, 2), date(2026, 12, 15), StatsBucket.WEEK))
    assert weeks == [
        (date(2026, 12, 2), date(2026, 12, 6)),
        (date(2026, 12, 7), date(2026, 12, 13)),
        (date(2026, 12, 14), date(2026, 12, 15)),
    ]
    months = list(period_parts(date(2026, 11, 20), date(2027, 2, 3), StatsBucket.MONTH))
    assert months == [
        (date(2026, 11, 20), date(2026, 11, 30)),
        (date(2026, 12, 1), date(2026, 12, 31)),
        (date(2027, 1, 1), date(2027, 1, 31)),
        (date(2027, 2, 1), date(2027, 2, 3)),
    ]
