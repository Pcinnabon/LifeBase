"""What the workout tests share: made-up programs and short ways through the API."""

import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Program, WorkoutSession
from tests.conftest import SignedInUser

PROGRAMS = "/api/v1/programs"
SESSIONS = "/api/v1/sessions"
TODAY = "/api/v1/workouts/today"
CALENDAR = "/api/v1/workouts/calendar"
EVERY_DAY = [1, 2, 3, 4, 5, 6, 7]


def zone_for(now: datetime) -> str:
    """A zone whose date is not the UTC date and whose midnight is an hour away or more.

    The tests take moments such as "half an hour ago" and expect them to be today, which
    fails around midnight of one fixed zone. The far west is still on yesterday until
    noon UTC, the far east is already on tomorrow from 10:00 UTC.
    """
    return "Etc/GMT+12" if now.astimezone(UTC).hour < 11 else "Pacific/Kiritimati"


ZONE = zone_for(datetime.now(UTC))


def exercise(name: str, *sets: dict[str, Any], **extra: Any) -> dict[str, Any]:
    return {"name": name, **extra, "sets": list(sets)}


def document(name: str = "Demo program", **extra: Any) -> dict[str, Any]:
    """Two workouts in turn. "Upper" has variants A and B, "Lower" one variant. Four
    counted sets in each, after a warm-up of two that do not count."""
    warmup = {
        "name": "Warm-up",
        "required": False,
        "exercises": [
            exercise("Arm circles", {"reps": 10}, per_side=True),
            exercise("Light push-ups", {"reps": 5}),
        ],
    }
    push_ups = exercise(
        "Push-ups", {"count": 2, "reps": 8, "reps_max": 12}, hint="Slowly", rest_seconds=60
    )
    plank = exercise("Plank", {"count": 2, "duration_seconds": 20}, rest_seconds=45)
    dips = exercise("Dips", {"reps": 8}, {"to_failure": True}, rest_seconds=60)
    squats = exercise("Squats", {"count": 4, "reps": 10, "weight_kg": 8}, rest_seconds=60)
    return {
        "format": "lifebase.program",
        "version": 2,
        "name": name,
        "days_per_week": 3,
        "total_workouts": 12,
        "workouts": [
            {
                "name": "Upper",
                "variants": [
                    {"stages": [warmup, {"name": "Main", "exercises": [push_ups, plank]}]},
                    {"stages": [warmup, {"name": "Main", "exercises": [dips, plank]}]},
                ],
            },
            {
                "name": "Lower",
                "variants": [
                    {"stages": [warmup, {"name": "Main", "exercises": [squats]}]},
                ],
            },
        ],
        **extra,
    }


def routine(name: str = "Morning routine", *, short: bool = True) -> dict[str, Any]:
    """One workout without an end: ten exercises of one set, or three in a hurry."""
    full = [exercise(f"Exercise {number}", {"reps": 10}) for number in range(10)]
    variants: list[dict[str, Any]] = [{"stages": [{"exercises": full}]}]
    if short:
        variants.append({"short": True, "stages": [{"exercises": full[:3]}]})
    return {
        "format": "lifebase.program",
        "version": 2,
        "name": name,
        "workouts": [{"name": name, "variants": variants}],
    }


def local_today() -> date:
    return datetime.now(ZoneInfo(ZONE)).date()


def live_in_zone(client: TestClient, user: SignedInUser) -> None:
    """The member's today is `local_today` from now on."""
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user.headers)


def program_of(
    client: TestClient,
    user: SignedInUser,
    program: dict[str, Any] | None = None,
    *,
    weekdays: list[int] | None = None,
    days_ago: int = 0,
) -> dict[str, Any]:
    """Starts a program, on every day of the week unless told otherwise."""
    live_in_zone(client, user)
    body = {
        "document": program or document(),
        "weekdays": weekdays or EVERY_DAY,
        "start_date": (local_today() - timedelta(days=days_ago)).isoformat(),
    }
    response = client.post(PROGRAMS, json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def get_program(client: TestClient, user: SignedInUser, program_id: str) -> dict[str, Any]:
    response = client.get(f"{PROGRAMS}/{program_id}", headers=user.headers)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def change(
    client: TestClient, user: SignedInUser, program_id: str, **body: Any
) -> tuple[int, dict[str, Any]]:
    response = client.patch(f"{PROGRAMS}/{program_id}", json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def start(client: TestClient, user: SignedInUser, program_id: str, **extra: Any) -> dict[str, Any]:
    status, data = try_start(client, user, program_id, **extra)
    assert status == 201, data
    return data


def try_start(
    client: TestClient, user: SignedInUser, program_id: str, **extra: Any
) -> tuple[int, dict[str, Any]]:
    body = {"id": str(uuid.uuid4()), "program_id": program_id, **extra}
    response = client.post(SESSIONS, json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def counted(workout: dict[str, Any]) -> list[dict[str, Any]]:
    """The sets that decide whether the workout counts."""
    required = [stage["required"] for stage in workout["workout"]["stages"]]
    return [mark for mark in workout["marks"] if required[mark["stage"]]]


def tick(
    client: TestClient, user: SignedInUser, workout: dict[str, Any], count: int
) -> dict[str, Any]:
    """Ticks the first `count` counted sets off."""
    marks = [{**item, "done": True} for item in counted(workout)[:count]]
    response = client.put(
        f"{SESSIONS}/{workout['id']}/sets", json={"sets": marks}, headers=user.headers
    )
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def finish(client: TestClient, user: SignedInUser, workout_id: str) -> dict[str, Any]:
    response = client.patch(
        f"{SESSIONS}/{workout_id}", json={"finished": True}, headers=user.headers
    )
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def log_past(
    client: TestClient, user: SignedInUser, program_id: str, day: date, **extra: Any
) -> tuple[int, dict[str, Any]]:
    return try_start(client, user, program_id, day=day.isoformat(), **extra)


def mark(
    client: TestClient,
    user: SignedInUser,
    first: date,
    last: date,
    status: str | None,
    **extra: Any,
) -> tuple[int, dict[str, Any]]:
    """Gives the days without a workout a reason, or clears it."""
    body = {"from": first.isoformat(), "to": last.isoformat(), "status": status, **extra}
    response = client.post(f"{SESSIONS}/bulk-status", json=body, headers=user.headers)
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


def today_of(client: TestClient, user: SignedInUser, index: int = 0) -> dict[str, Any]:
    data: dict[str, Any] = client.get(TODAY, headers=user.headers).json()["programs"][index]
    return data


def move_to_yesterday(db_session: Session, workout_id: str, *, still_open: bool) -> None:
    """Pretends the workout was logged yesterday (open or finished)."""
    row = db_session.get(WorkoutSession, uuid.UUID(workout_id))
    assert row is not None
    row.date = local_today() - timedelta(days=1)
    if still_open:
        row.open_on = row.date
    db_session.commit()


def move_versions(db_session: Session, program_id: str, days_back: int) -> None:
    """Pretends that everything done to the program today was done earlier: its versions
    and their borders move into the past."""
    row = db_session.get(Program, uuid.UUID(program_id), populate_existing=True)
    assert row is not None
    for version in row.versions:
        version.first_day -= timedelta(days=days_back)
        if version.last_day is not None:
            version.last_day -= timedelta(days=days_back)
    db_session.commit()
