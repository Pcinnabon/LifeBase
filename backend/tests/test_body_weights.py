"""Body weight per local day: record, replace, list, delete, the goal and a period's
summary; personal. Made-up data."""

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SignedInUser

WEIGHTS = "/api/v1/body-weights"
GOAL = "/api/v1/body-weight-goal"
STATS = "/api/v1/stats/body-weight"
ME = "/api/v1/auth/me"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def test_record_and_replace_a_weight(client: TestClient, user_a: SignedInUser) -> None:
    first = client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 70.456}, headers=user_a.headers)
    assert first.status_code == 200
    assert first.json() == {"date": "2026-01-05", "weight_kg": 70.46}

    client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 69.9}, headers=user_a.headers)
    client.put(f"{WEIGHTS}/2026-01-07", json={"weight_kg": 69.5}, headers=user_a.headers)

    page = client.get(WEIGHTS, headers=user_a.headers).json()
    assert page["total"] == 2
    assert page["items"] == [
        {"date": "2026-01-07", "weight_kg": 69.5},
        {"date": "2026-01-05", "weight_kg": 69.9},
    ]
    second_page = client.get(WEIGHTS, params={"offset": 1}, headers=user_a.headers).json()
    assert [item["date"] for item in second_page["items"]] == ["2026-01-05"]


def test_today_counts_in_the_members_time_zone(client: TestClient, user_a: SignedInUser) -> None:
    zone = "Pacific/Kiritimati"
    client.patch("/api/v1/auth/me", json={"timezone": zone}, headers=user_a.headers)
    today = datetime.now(ZoneInfo(zone)).date()

    ok = client.put(f"{WEIGHTS}/{today}", json={"weight_kg": 70}, headers=user_a.headers)
    tomorrow = today + timedelta(days=1)
    future = client.put(f"{WEIGHTS}/{tomorrow}", json={"weight_kg": 70}, headers=user_a.headers)

    assert ok.status_code == 200
    assert future.status_code == 422
    assert future.json() == {"error": {"code": "body_weight_future_date"}}


@pytest.mark.parametrize("body", [{"weight_kg": 19.9}, {"weight_kg": 501}, {}, {"kg": 70}])
def test_invalid_weights_are_rejected(
    client: TestClient, user_a: SignedInUser, body: dict[str, object]
) -> None:
    response = client.put(f"{WEIGHTS}/2026-01-05", json=body, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_delete_a_weight(client: TestClient, user_a: SignedInUser) -> None:
    client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 70}, headers=user_a.headers)

    assert client.delete(f"{WEIGHTS}/2026-01-05", headers=user_a.headers).status_code == 204

    assert client.get(WEIGHTS, headers=user_a.headers).json()["total"] == 0
    missing = client.delete(f"{WEIGHTS}/2026-01-05", headers=user_a.headers)
    assert (missing.status_code, missing.json()) == (404, {"error": {"code": "not_found"}})


def _sections(client: TestClient, user: SignedInUser) -> tuple[list[str], list[str]]:
    me = client.get(ME, headers=user.headers).json()
    return me["enabled_sections"], me["completed_section_setups"]


@pytest.mark.parametrize("path", [f"{WEIGHTS}/2026-01-05", GOAL])
def test_a_record_turns_the_section_on(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, path: str
) -> None:
    client.patch(ME, json={"enabled_sections": ["workouts"]}, headers=user_a.headers)

    assert client.put(path, json={"weight_kg": 70}, headers=user_a.headers).status_code == 200

    assert _sections(client, user_a) == (["workouts", "health"], ["health"])
    assert _sections(client, user_b) == ([], [])
    # Turned off by hand it stays off, with everything in it, until the next record.
    client.patch(ME, json={"enabled_sections": []}, headers=user_a.headers)
    assert client.get(STATS, headers=user_a.headers).status_code == 200
    assert _sections(client, user_a) == ([], ["health"])
    client.put(path, json={"weight_kg": 71}, headers=user_a.headers)
    assert _sections(client, user_a) == (["health"], ["health"])


def test_a_refused_weight_turns_nothing_on(client: TestClient, user_a: SignedInUser) -> None:
    client.put(f"{WEIGHTS}/2999-01-01", json={"weight_kg": 70}, headers=user_a.headers)

    assert _sections(client, user_a) == ([], [])


def test_move_a_record_to_another_day(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 70}, headers=user_a.headers)
    client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 90}, headers=user_b.headers)
    move = {"weight_kg": 70.5, "moved_from": "2026-01-05"}

    # Twice: the answer to the first request may have been lost.
    for _ in range(2):
        moved = client.put(f"{WEIGHTS}/2026-01-03", json=move, headers=user_a.headers)
        assert moved.json() == {"date": "2026-01-03", "weight_kg": 70.5}

    assert client.get(WEIGHTS, headers=user_a.headers).json()["items"] == [
        {"date": "2026-01-03", "weight_kg": 70.5}
    ]
    # Only the member's own record leaves its day.
    assert client.get(WEIGHTS, headers=user_b.headers).json()["items"] == [
        {"date": "2026-01-05", "weight_kg": 90.0}
    ]


def test_moving_to_the_same_day_or_to_the_future_keeps_the_record(
    client: TestClient, user_a: SignedInUser
) -> None:
    body = {"weight_kg": 70, "moved_from": "2026-01-05"}
    client.put(f"{WEIGHTS}/2026-01-05", json=body, headers=user_a.headers)
    future = client.put(f"{WEIGHTS}/2999-01-01", json=body, headers=user_a.headers)

    assert future.status_code == 422
    assert client.get(WEIGHTS, headers=user_a.headers).json()["items"] == [
        {"date": "2026-01-05", "weight_kg": 70.0}
    ]


def test_weights_are_personal(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 70}, headers=user_a.headers)

    assert client.get(WEIGHTS, headers=user_b.headers).json()["total"] == 0
    assert client.delete(f"{WEIGHTS}/2026-01-05", headers=user_b.headers).status_code == 404
    # B's weight for the same day is B's own and leaves A's as it was.
    client.put(f"{WEIGHTS}/2026-01-05", json={"weight_kg": 90}, headers=user_b.headers)
    assert client.get(WEIGHTS, headers=user_a.headers).json()["items"] == [
        {"date": "2026-01-05", "weight_kg": 70.0}
    ]


def _utc_today() -> date:
    # A member without a time zone counts days in UTC.
    return datetime.now(UTC).date()


def _record(client: TestClient, user: SignedInUser, days_ago: int, kg: float) -> None:
    day = _utc_today() - timedelta(days=days_ago)
    response = client.put(f"{WEIGHTS}/{day}", json={"weight_kg": kg}, headers=user.headers)
    assert response.status_code == 200


def test_set_replace_and_remove_the_goal(client: TestClient, user_a: SignedInUser) -> None:
    missing = client.get(GOAL, headers=user_a.headers)
    assert (missing.status_code, missing.json()) == (404, {"error": {"code": "not_found"}})

    assert client.put(GOAL, json={"weight_kg": 75.555}, headers=user_a.headers).json() == {
        "weight_kg": 75.56
    }
    client.put(GOAL, json={"weight_kg": 74}, headers=user_a.headers)
    assert client.get(GOAL, headers=user_a.headers).json() == {"weight_kg": 74.0}

    assert client.delete(GOAL, headers=user_a.headers).status_code == 204
    assert client.get(GOAL, headers=user_a.headers).status_code == 404
    assert client.delete(GOAL, headers=user_a.headers).status_code == 404


@pytest.mark.parametrize("body", [{"weight_kg": 19}, {"weight_kg": 501}, {}, {"kg": 70}])
def test_invalid_goals_are_rejected(
    client: TestClient, user_a: SignedInUser, body: dict[str, object]
) -> None:
    response = client.put(GOAL, json=body, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_stats_without_weights(client: TestClient, user_a: SignedInUser) -> None:
    stats = client.get(STATS, params={"period": "all"}, headers=user_a.headers).json()

    today = str(_utc_today())
    assert stats == {
        "period": "all",
        "first": today,
        "last": today,
        "points": [],
        "change_kg": None,
        "min_kg": None,
        "max_kg": None,
        "latest": None,
        "previous": None,
        "goal_kg": None,
        "to_goal_kg": None,
    }


def test_stats_of_a_period(client: TestClient, user_a: SignedInUser) -> None:
    _record(client, user_a, 200, 82)
    _record(client, user_a, 29, 80.4)
    _record(client, user_a, 10, 81.1)
    _record(client, user_a, 1, 79.9)
    today = _utc_today()

    month = client.get(STATS, params={"period": "month"}, headers=user_a.headers).json()

    assert month["first"] == str(today - timedelta(days=29))
    assert month["last"] == str(today)
    assert [point["weight_kg"] for point in month["points"]] == [80.4, 81.1, 79.9]
    assert (month["change_kg"], month["min_kg"], month["max_kg"]) == (-0.5, 79.9, 81.1)
    assert month["latest"] == {"date": str(today - timedelta(days=1)), "weight_kg": 79.9}
    assert month["previous"] == {"date": str(today - timedelta(days=10)), "weight_kg": 81.1}
    assert (month["goal_kg"], month["to_goal_kg"]) == (None, None)

    everything = client.get(STATS, params={"period": "all"}, headers=user_a.headers).json()
    assert everything["first"] == str(today - timedelta(days=200))
    assert len(everything["points"]) == 4
    assert everything["change_kg"] == -2.1

    quarter = client.get(STATS, headers=user_a.headers).json()
    assert quarter["period"] == "quarter"
    assert quarter["first"] == str(today - timedelta(days=90))
    year = client.get(STATS, params={"period": "year"}, headers=user_a.headers).json()
    assert year["first"] == str(today - timedelta(days=364))


def test_stats_without_weights_in_the_period_still_show_the_latest(
    client: TestClient, user_a: SignedInUser
) -> None:
    _record(client, user_a, 60, 80)
    client.put(GOAL, json={"weight_kg": 76.5}, headers=user_a.headers)

    month = client.get(STATS, params={"period": "month"}, headers=user_a.headers).json()

    assert (month["points"], month["change_kg"], month["min_kg"]) == ([], None, None)
    assert month["latest"]["weight_kg"] == 80
    assert month["previous"] is None
    assert (month["goal_kg"], month["to_goal_kg"]) == (76.5, -3.5)


def test_stats_reject_an_unknown_period(client: TestClient, user_a: SignedInUser) -> None:
    response = client.get(STATS, params={"period": "week"}, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_goal_and_stats_are_personal(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    _record(client, user_a, 1, 80)
    client.put(GOAL, json={"weight_kg": 75}, headers=user_a.headers)

    assert client.get(GOAL, headers=user_b.headers).status_code == 404
    assert client.delete(GOAL, headers=user_b.headers).status_code == 404
    stats = client.get(STATS, params={"period": "all"}, headers=user_b.headers).json()
    assert (stats["points"], stats["latest"], stats["goal_kg"]) == ([], None, None)
    # B's own goal leaves A's as it was.
    client.put(GOAL, json={"weight_kg": 60}, headers=user_b.headers)
    assert client.get(GOAL, headers=user_a.headers).json() == {"weight_kg": 75.0}
