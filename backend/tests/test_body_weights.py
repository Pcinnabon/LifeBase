"""Body weight per local day: record, replace, list, delete; personal. Made-up data."""

from collections.abc import Callable
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SignedInUser

WEIGHTS = "/api/v1/body-weights"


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
