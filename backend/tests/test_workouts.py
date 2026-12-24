"""Logged workouts: the plan, starting, ticking sets off, the 70% rule, finishing on its
own after the day, reopening, the member's today; personal. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import WorkoutSession, WorkoutSet, WorkoutStatus
from app.schemas.programs import ProgramDefinition
from app.services.workouts import _status_for, planned_workout
from tests.conftest import SignedInUser
from tests.test_programs import definition

PROGRAMS = "/api/v1/programs"
SESSIONS = "/api/v1/sessions"
TODAY = "/api/v1/workouts/today"
ZONE = "Pacific/Kiritimati"
EVERY_DAY = [1, 2, 3, 4, 5, 6, 7]


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def local_today() -> date:
    return datetime.now(ZoneInfo(ZONE)).date()


def program_of(
    client: TestClient,
    user: SignedInUser,
    *,
    every_day: bool = True,
    document: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Starts a program; with `every_day` it is scheduled on every day of the week."""
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user.headers)
    body = document or definition()
    if every_day:
        body = {**body, "workouts_per_week": 7}
    weekdays = EVERY_DAY if every_day else [local_today().isoweekday() % 7 + 1]
    if not every_day:
        body = {**body, "workouts_per_week": 1}
    response = client.post(
        PROGRAMS, json={"definition": body, "weekdays": weekdays}, headers=user.headers
    )
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def start(client: TestClient, user: SignedInUser, program_id: str) -> dict[str, Any]:
    body = {"id": str(uuid.uuid4()), "program_id": program_id}
    response = client.post(SESSIONS, json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    data: dict[str, Any] = response.json()
    return data


def tick(
    client: TestClient, user: SignedInUser, workout: dict[str, Any], count: int
) -> dict[str, Any]:
    """Ticks the first `count` sets off."""
    marks = [{**item, "done": True} for item in workout["sets"][:count]]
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


def move_to_yesterday(db_session: Session, workout_id: str, *, still_open: bool) -> None:
    """Pretends the workout was logged yesterday (open or finished)."""
    row = db_session.get(WorkoutSession, uuid.UUID(workout_id))
    assert row is not None
    yesterday = local_today() - timedelta(days=1)
    row.date = yesterday
    if still_open:
        row.open_on = yesterday
    db_session.commit()


# ---- The plan ----


def test_the_plan_follows_day_types_variants_and_phases() -> None:
    program = ProgramDefinition.model_validate(definition())
    places = [planned_workout(program, sequence) for sequence in range(19)]

    # Day types take turns workout by workout: A, B, A, B, ...
    assert [place.day_type_name for place in places[:4]] == ["Day A", "Day B", "Day A", "Day B"]
    # Three workouts a week: the fourth workout opens week 2, where variants switch.
    assert [(place.week, place.workout_in_week) for place in places[:4]] == [
        (1, 1),
        (1, 2),
        (1, 3),
        (2, 1),
    ]
    assert places[0].variant_name == "Classic"
    assert places[4].variant_name == "Wide grip"
    # Phases: weeks 1-2 "Start", weeks 3-6 "Growth", and "Growth" repeats after week 6.
    assert places[5].phase_name == "Start"
    assert places[6].phase_name == "Growth"
    assert places[18].week == 7
    assert places[18].phase_name == "Growth"
    # The load of the phase, and the warmup: the day type's items, then the variant's.
    assert places[0].exercises[0].load.sets == 2
    assert places[6].exercises[0].load.sets == 3
    assert [item.name for item in places[0].warmup] == ["Arm circles", "Light push-ups"]


@pytest.mark.parametrize(
    ("done", "total", "status"),
    [
        (7, 10, WorkoutStatus.DONE),
        (6, 10, WorkoutStatus.PARTIAL),
        (3, 4, WorkoutStatus.DONE),
        (2, 4, WorkoutStatus.PARTIAL),
        (1, 1, WorkoutStatus.DONE),
        (0, 0, WorkoutStatus.PARTIAL),
    ],
)
def test_a_workout_counts_from_70_percent_of_sets(done: int, total: int, status: str) -> None:
    workout = WorkoutSession(
        sets=[WorkoutSet(exercise_index=0, set_index=i, done=i < done) for i in range(total)]
    )

    assert _status_for(workout) == status


# ---- Starting and logging ----


def test_start_todays_workout(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    body = {"id": str(uuid.uuid4()), "program_id": program["id"]}

    first = client.post(SESSIONS, json=body, headers=user_a.headers)
    again = client.post(SESSIONS, json=body, headers=user_a.headers)
    other = client.post(SESSIONS, json={**body, "id": str(uuid.uuid4())}, headers=user_a.headers)

    assert first.status_code == 201
    workout = first.json()
    assert workout["date"] == local_today().isoformat()
    assert workout["planned"]["day_type_name"] == "Day A"
    assert workout["planned"]["variant_name"] == "Classic"
    assert workout["total_sets"] == 4
    assert workout["done_sets"] == 0
    assert workout["sets"][0] == {"exercise": 0, "set": 0, "done": False}
    assert workout["open"] is True
    assert workout["status"] is None
    # The same start sent again is the same workout; another one today is refused.
    assert again.status_code == 200
    assert again.json()["id"] == workout["id"]
    assert other.status_code == 409
    assert other.json() == {"error": {"code": "workout_exists"}}


def test_a_counted_workout_moves_the_plan(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])

    ticked = tick(client, user_a, workout, 3)
    finished = finish(client, user_a, workout["id"])

    assert ticked["done_sets"] == 3
    assert finished["status"] == "done"
    assert finished["open"] is False
    assert finished["finished_at"] is not None
    assert finished["reopenable"] is True
    today = client.get(TODAY, headers=user_a.headers).json()
    assert today["programs"][0]["session"]["id"] == workout["id"]
    assert today["programs"][0]["next_workout"]["day_type_name"] == "Day B"
    position = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert position["position"]["completed_workouts"] == 1
    # Today's workout is done, so the coming ones start tomorrow.
    assert position["upcoming"][0]["date"] == (local_today() + timedelta(days=1)).isoformat()
    assert position["upcoming"][0]["day_type_name"] == "Day B"


def test_a_partial_workout_is_repeated(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 2)

    finished = finish(client, user_a, workout["id"])
    move_to_yesterday(db_session, workout["id"], still_open=False)
    repeated = start(client, user_a, program["id"])

    assert finished["status"] == "partial"
    assert repeated["planned"]["sequence"] == 0
    assert repeated["planned"]["day_type_name"] == "Day A"


def test_an_open_workout_finishes_after_its_day(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 3)
    move_to_yesterday(db_session, workout["id"], still_open=True)

    today = client.get(TODAY, headers=user_a.headers).json()

    closed = client.get(f"{SESSIONS}/{workout['id']}", headers=user_a.headers).json()
    assert closed["open"] is False
    assert closed["status"] == "done"
    assert today["programs"][0]["session"] is None
    assert today["programs"][0]["next_workout"]["day_type_name"] == "Day B"


def test_reopen_the_latest_workout(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 4)
    finish(client, user_a, workout["id"])
    move_to_yesterday(db_session, workout["id"], still_open=False)

    reopened = client.patch(
        f"{SESSIONS}/{workout['id']}", json={"finished": False}, headers=user_a.headers
    ).json()

    assert reopened["open"] is True
    assert reopened["status"] is None
    # Reopened yesterday's workout is today's, so no second one starts today.
    today = client.get(TODAY, headers=user_a.headers).json()
    assert today["programs"][0]["session"]["id"] == workout["id"]
    body = {"id": str(uuid.uuid4()), "program_id": program["id"]}
    assert client.post(SESSIONS, json=body, headers=user_a.headers).status_code == 409
    unticked = client.put(
        f"{SESSIONS}/{workout['id']}/sets",
        json={"sets": [{"exercise": 1, "set": 1, "done": False}]},
        headers=user_a.headers,
    ).json()
    assert finish(client, user_a, workout["id"])["status"] == "done"
    assert unticked["done_sets"] == 3


def test_only_the_latest_workout_reopens_or_goes(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    first = start(client, user_a, program["id"])
    finish(client, user_a, first["id"])
    move_to_yesterday(db_session, first["id"], still_open=False)
    second = start(client, user_a, program["id"])

    reopen = client.patch(
        f"{SESSIONS}/{first['id']}", json={"finished": False}, headers=user_a.headers
    )
    delete = client.delete(f"{SESSIONS}/{first['id']}", headers=user_a.headers)
    old = client.get(f"{SESSIONS}/{first['id']}", headers=user_a.headers).json()

    assert reopen.status_code == 409
    assert reopen.json() == {"error": {"code": "workout_not_latest"}}
    assert delete.status_code == 409
    assert old["reopenable"] is False
    assert client.delete(f"{SESSIONS}/{second['id']}", headers=user_a.headers).status_code == 204
    assert client.get(f"{SESSIONS}/{second['id']}", headers=user_a.headers).status_code == 404


def test_a_finished_workout_does_not_change(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    finish(client, user_a, workout["id"])
    url = f"{SESSIONS}/{workout['id']}"

    sets = client.put(
        f"{url}/sets",
        json={"sets": [{"exercise": 0, "set": 0, "done": True}]},
        headers=user_a.headers,
    )
    warmup = client.patch(url, json={"warmup_done": [0]}, headers=user_a.headers)
    note = client.patch(url, json={"note": " Felt strong "}, headers=user_a.headers)

    assert sets.status_code == 409
    assert sets.json() == {"error": {"code": "workout_finished"}}
    assert warmup.status_code == 409
    assert note.json()["note"] == "Felt strong"


def test_warmup_and_wrong_items(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    url = f"{SESSIONS}/{workout['id']}"

    warmup = client.patch(url, json={"warmup_done": [1, 0, 1]}, headers=user_a.headers)
    no_item = client.patch(url, json={"warmup_done": [2]}, headers=user_a.headers)
    no_set = client.put(
        f"{url}/sets",
        json={
            "sets": [
                {"exercise": 0, "set": 0, "done": True},
                {"exercise": 0, "set": 5, "done": True},
            ]
        },
        headers=user_a.headers,
    )

    assert warmup.json()["warmup_done"] == [0, 1]
    assert no_item.status_code == 422
    assert no_item.json() == {"error": {"code": "workout_item_not_found"}}
    assert no_set.status_code == 422
    # A wrong mark changes nothing, not even the right marks next to it.
    assert client.get(url, headers=user_a.headers).json()["done_sets"] == 0


def test_today_outside_the_programs_days(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, every_day=False)

    today = client.get(TODAY, headers=user_a.headers).json()
    workout = start(client, user_a, program["id"])

    assert today["date"] == local_today().isoformat()
    item = today["programs"][0]
    assert item["scheduled"] is False
    assert item["weekdays"] == program["weekdays"]
    assert item["session"] is None
    assert item["next_date"] == (local_today() + timedelta(days=1)).isoformat()
    # A workout can still be done today: the next one of the plan.
    assert workout["planned"]["sequence"] == 0


def test_archived_and_missing_programs(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)

    archived = client.post(
        SESSIONS,
        json={"id": str(uuid.uuid4()), "program_id": program["id"]},
        headers=user_a.headers,
    )
    missing = client.post(
        SESSIONS,
        json={"id": str(uuid.uuid4()), "program_id": str(uuid.uuid4())},
        headers=user_a.headers,
    )

    assert archived.status_code == 409
    assert archived.json() == {"error": {"code": "program_archived"}}
    assert missing.status_code == 404
    assert client.get(TODAY, headers=user_a.headers).json()["programs"] == []
    stored = client.get(f"{PROGRAMS}/{program['id']}", headers=user_a.headers).json()
    assert stored["upcoming"] == []


def test_list_workouts(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    program = program_of(client, user_a)
    other = program_of(client, user_a)
    first = start(client, user_a, program["id"])
    finish(client, user_a, first["id"])
    move_to_yesterday(db_session, first["id"], still_open=False)
    second = start(client, user_a, program["id"])
    start(client, user_a, other["id"])

    everything = client.get(SESSIONS, headers=user_a.headers).json()
    own = client.get(SESSIONS, params={"program_id": program["id"]}, headers=user_a.headers).json()
    today = local_today().isoformat()
    old = client.get(
        SESSIONS,
        params={"to": (local_today() - timedelta(days=1)).isoformat()},
        headers=user_a.headers,
    ).json()
    recent = client.get(SESSIONS, params={"from": today, "limit": 1}, headers=user_a.headers).json()

    assert everything["total"] == 3
    assert [item["id"] for item in own["items"]] == [second["id"], first["id"]]
    assert [item["id"] for item in old["items"]] == [first["id"]]
    assert recent["total"] == 2
    assert len(recent["items"]) == 1


def test_deleting_a_program_deletes_its_log(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 2)
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)

    client.delete(f"{PROGRAMS}/{program['id']}", headers=user_a.headers)

    db_session.expire_all()
    assert db_session.scalars(select(WorkoutSession)).all() == []
    assert db_session.scalars(select(WorkoutSet)).all() == []


# ---- Isolation ----


def test_members_reach_only_their_own_workouts(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    url = f"{SESSIONS}/{workout['id']}"

    assert client.get(url, headers=user_b.headers).status_code == 404
    assert (
        client.put(
            f"{url}/sets",
            json={"sets": [{"exercise": 0, "set": 0, "done": True}]},
            headers=user_b.headers,
        ).status_code
        == 404
    )
    assert client.patch(url, json={"finished": True}, headers=user_b.headers).status_code == 404
    assert client.delete(url, headers=user_b.headers).status_code == 404
    on_their_program = client.post(
        SESSIONS,
        json={"id": str(uuid.uuid4()), "program_id": program["id"]},
        headers=user_b.headers,
    )
    assert on_their_program.status_code == 404
    own = program_of(client, user_b)
    taken_id = client.post(
        SESSIONS, json={"id": workout["id"], "program_id": own["id"]}, headers=user_b.headers
    )
    assert taken_id.status_code == 409
    assert client.get(SESSIONS, headers=user_b.headers).json()["total"] == 0
    assert [
        item["name"] for item in client.get(TODAY, headers=user_b.headers).json()["programs"]
    ] == ["Demo program"]
    # User A's workout is untouched.
    assert client.get(url, headers=user_a.headers).json()["done_sets"] == 0
