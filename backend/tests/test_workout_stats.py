"""Workout statistics per program over a period; personal. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.schemas.stats import StatsBucket
from app.services.workout_stats import period_parts
from tests.conftest import SignedInUser
from tests.training import (
    PROGRAMS,
    change,
    finish,
    live_in_zone,
    local_today,
    log_past,
    mark,
    program_of,
    routine,
    start,
    tick,
)

STATS = "/api/v1/stats/workouts"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def stats(client: TestClient, user: SignedInUser, **params: str) -> dict[str, Any]:
    response = client.get(STATS, params=params, headers=user.headers)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def test_a_programs_period(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=6)
    today = local_today()

    def ago(count: int) -> date:
        return today - timedelta(days=count)

    # Done in full five days ago, then a day the member could not and one they did not
    # want to; three days with no workout and no reason; today's workout is still open.
    status, logged = log_past(client, user_a, program["id"], ago(5))
    assert status == 201, logged
    mark(client, user_a, ago(4), ago(4), "skipped_unable")
    mark(client, user_a, ago(3), ago(3), "skipped_unwilling")
    mark(client, user_a, ago(2), ago(2), "skipped_unwilling")
    mark(client, user_a, ago(2), ago(2), None)
    current = tick(client, user_a, start(client, user_a, program["id"]), 1)

    data = stats(client, user_a, period="month")

    assert (data["period"], data["bucket"]) == ("month", "week")
    assert data["first"] == (today - timedelta(days=29)).isoformat()
    assert data["last"] == today.isoformat()
    [item] = data["programs"]
    assert item["program_id"] == program["id"]
    assert (item["status"], item["target_per_week"]) == ("active", 7)
    assert item["name"]
    assert item["scheduled"] == 7
    assert (item["done"], item["partial"]) == (1, 0)
    # Six days before today, the start's included: one done, five missed.
    assert item["missed"] == {"skipped_unable": 1, "skipped_unwilling": 1, "none": 3}
    # The day the member could not is left out: 1 of 1 + 4.
    assert item["completion"] == 0.2
    # Only the sets of the stages that count.
    assert (logged["total_sets"], len(logged["marks"])) == (4, 6)
    assert item["sets_done"] == logged["total_sets"] + 1
    assert item["sets_total"] == logged["total_sets"] + current["total_sets"]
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


def test_partial_workouts_and_periods(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=400)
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


def test_the_total_of_the_programs(client: TestClient, user_a: SignedInUser) -> None:
    today = local_today()
    first = program_of(client, user_a, days_ago=2)
    second = program_of(client, user_a, routine(), days_ago=2)
    for program in (first, second):
        log_past(client, user_a, program["id"], today - timedelta(days=2))
    mark(
        client,
        user_a,
        today - timedelta(days=1),
        today - timedelta(days=1),
        "skipped_unable",
        program_id=first["id"],
    )

    total = stats(client, user_a, period="month")["total"]

    # A day for a bar, both programs in it.
    assert total["bucket"] == "day"
    assert len(total["parts"]) == 30
    assert all(part["first"] == part["last"] for part in total["parts"])
    assert [part["done"] for part in total["parts"][-3:]] == [2, 0, 0]
    assert (total["done"], total["partial"]) == (2, 0)
    assert total["missed"] == {"skipped_unable": 1, "skipped_unwilling": 0, "none": 1}
    # The day the member could not is left out: 2 of 2 + 1.
    assert total["completion"] == 0.6667
    assert total["sets_done"] == total["sets_total"] == 14

    # One program alone, and longer periods by months.
    alone = stats(client, user_a, period="quarter", program_id=first["id"])["total"]
    assert (alone["bucket"], len(alone["parts"]), alone["completion"]) == ("day", 91, 1)
    year = stats(client, user_a, period="year")["total"]
    assert (year["bucket"], sum(part["done"] for part in year["parts"])) == ("month", 2)


def test_archived_programs(client: TestClient, user_a: SignedInUser) -> None:
    old = program_of(client, user_a, days_ago=3)
    unused = program_of(client, user_a)
    log_past(client, user_a, old["id"], local_today() - timedelta(days=1))
    for item in (old, unused):
        response = client.post(f"{PROGRAMS}/{item['id']}/archive", headers=user_a.headers)
        assert response.status_code == 200, response.text
    morning = program_of(client, user_a, routine(), weekdays=[1, 3, 5])

    # The archived program with a workout in the period is shown, the unused one is not.
    items = stats(client, user_a, period="month")["programs"]
    assert [(item["program_id"], item["status"]) for item in items] == [
        (old["id"], "archived"),
        (morning["id"], "active"),
    ]
    # The day it was archived is neither scheduled nor missed.
    assert (items[0]["scheduled"], items[0]["done"], items[0]["missed"]["none"]) == (3, 1, 2)
    assert items[0]["streak"]["current"] == 0
    assert items[1]["target_per_week"] == 3

    # One program, archived and unused too.
    [item] = stats(client, user_a, program_id=unused["id"])["programs"]
    assert (item["program_id"], item["done"], item["completion"]) == (unused["id"], 0, None)


def test_new_days_of_the_week_keep_past_statistics(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, days_ago=10)
    log_past(client, user_a, program["id"], local_today() - timedelta(days=10))
    [before] = stats(client, user_a, period="month")["programs"]

    tomorrow = local_today().isoweekday() % 7 + 1
    change(client, user_a, program["id"], weekdays=[tomorrow])

    [after] = stats(client, user_a, period="month")["programs"]
    assert (after["missed"], after["completion"]) == (before["missed"], before["completion"])
    # Only today, which is off the new schedule, is no longer a day of the program.
    assert (before["scheduled"], after["scheduled"]) == (11, 10)
    assert (before["target_per_week"], after["target_per_week"]) == (7, 1)


def test_stats_are_personal(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=40)
    code, _ = log_past(client, user_a, program["id"], local_today() - timedelta(days=40))
    assert code == 201
    live_in_zone(client, user_b)

    assert stats(client, user_b)["programs"] == []
    total = stats(client, user_b)["total"]
    assert (total["done"], total["completion"]) == (0, None)
    assert not any(part["done"] for part in total["parts"])
    everything = stats(client, user_b, period="all")
    assert (everything["programs"], everything["first"]) == ([], local_today().isoformat())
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
    days = list(period_parts(date(2026, 12, 30), date(2027, 1, 1), StatsBucket.DAY))
    assert [first for first, _ in days] == [
        date(2026, 12, 30),
        date(2026, 12, 31),
        date(2027, 1, 1),
    ]
    assert all(first == last for first, last in days)
    months = list(period_parts(date(2026, 11, 20), date(2027, 2, 3), StatsBucket.MONTH))
    assert months == [
        (date(2026, 11, 20), date(2026, 11, 30)),
        (date(2026, 12, 1), date(2026, 12, 31)),
        (date(2027, 1, 1), date(2027, 1, 31)),
        (date(2027, 2, 1), date(2027, 2, 3)),
    ]
