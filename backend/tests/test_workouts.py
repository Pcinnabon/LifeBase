"""Logged workouts: starting, another choice, ticking sets off, the 70% rule, finishing on
its own after the day, reopening, the member's today; personal. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import WorkoutSession, WorkoutSet, WorkoutStatus
from app.services.workouts import _status_for
from tests.conftest import SignedInUser
from tests.training import (
    PROGRAMS,
    SESSIONS,
    TODAY,
    change,
    counted,
    document,
    finish,
    get_program,
    local_today,
    log_past,
    move_to_yesterday,
    program_of,
    routine,
    start,
    tick,
    today_of,
    try_start,
)


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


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
def test_a_workout_counts_from_70_percent_of_required_sets(
    done: int, total: int, status: str
) -> None:
    sets = [
        WorkoutSet(exercise_index=0, set_index=i, counts=True, done=i < done) for i in range(total)
    ]
    # A stage that does not count changes nothing, done or not.
    warmup = [WorkoutSet(exercise_index=1, set_index=i, counts=False, done=i < 5) for i in range(9)]

    assert _status_for(WorkoutSession(sets=[*sets, *warmup])) == status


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
    assert workout["program_name"] == "Demo program"
    plan = workout["workout"]
    assert (plan["workout_name"], plan["letter_index"]) == ("Upper", 0)
    assert (plan["number"], plan["total"]) == (1, 12)
    assert (workout["done_sets"], workout["total_sets"]) == (0, 4)
    # Two exercises of the warm-up, then the two of the main part with two sets each.
    assert [(item["stage"], item["exercise"], item["set"]) for item in workout["marks"]] == [
        (0, 0, 0),
        (0, 1, 0),
        (1, 0, 0),
        (1, 0, 1),
        (1, 1, 0),
        (1, 1, 1),
    ]
    assert (workout["open"], workout["status"]) == (True, None)
    # The same start sent again is the same workout; another one today is refused.
    assert (again.status_code, again.json()["id"]) == (200, workout["id"])
    assert (other.status_code, other.json()) == (409, {"error": {"code": "workout_exists"}})


def test_a_counted_workout_gives_the_turn_to_the_next(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])

    ticked = tick(client, user_a, workout, 3)
    finished = finish(client, user_a, workout["id"])

    assert ticked["done_sets"] == 3
    assert (finished["status"], finished["open"], finished["reopenable"]) == ("done", False, True)
    assert finished["finished_at"] is not None
    today = today_of(client, user_a)
    assert today["session"]["id"] == workout["id"]
    assert today["choices"][0]["workout_name"] == "Lower"
    after = get_program(client, user_a, program["id"])
    assert after["progress"] == {"done": 1, "total": 12, "number": 2, "over": False}
    # Today's workout is done, so the coming ones start tomorrow.
    assert after["coming"][0]["date"] == (local_today() + timedelta(days=1)).isoformat()
    assert after["coming"][0]["workout_name"] == "Lower"


def test_a_partial_workout_is_repeated(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 2)

    finished = finish(client, user_a, workout["id"])
    move_to_yesterday(db_session, workout["id"], still_open=False)
    repeated = start(client, user_a, program["id"])["workout"]

    assert finished["status"] == "partial"
    assert (repeated["workout_name"], repeated["letter_index"]) == ("Upper", 0)
    assert (repeated["sequence"], repeated["number"]) == (0, 1)


def test_the_program_goes_round_again(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, document(total_workouts=2), days_ago=3)
    for day in (3, 2):
        log_past(client, user_a, program["id"], local_today() - timedelta(days=day))

    today = today_of(client, user_a)

    assert today["progress"] == {"done": 2, "total": 2, "number": 1, "over": True}
    # The turns go on: Upper comes with its other variant.
    plan = start(client, user_a, program["id"])["workout"]
    assert (plan["workout_name"], plan["letter_index"], plan["number"]) == ("Upper", 1, 1)


# ---- Another choice ----


def test_another_workout_instead_of_the_next_one(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    choices = today_of(client, user_a)["choices"]
    assert [(item["workout_name"], item["letter_index"]) for item in choices] == [
        ("Upper", 0),
        ("Lower", None),
        ("Upper", 1),
    ]
    assert all(item["minutes"] > 0 for item in choices)

    chosen = start(client, user_a, program["id"], workout_index=1)
    tick(client, user_a, chosen, 4)
    finish(client, user_a, chosen["id"])

    assert chosen["workout"]["workout_name"] == "Lower"
    # The program goes on from the chosen one: after Lower comes Upper B.
    following = today_of(client, user_a)["choices"][0]
    assert (following["workout_name"], following["letter_index"]) == ("Upper", 1)
    assert following["number"] == 2


def test_the_short_version(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, routine())
    full, short = today_of(client, user_a)["choices"]
    assert (full["short"], short["short"]) == (False, True)

    workout = start(client, user_a, program["id"], variant_index=short["variant_index"])
    tick(client, user_a, workout, 3)

    assert (workout["total_sets"], workout["workout"]["short"]) == (3, True)
    assert finish(client, user_a, workout["id"])["status"] == "done"


@pytest.mark.parametrize("choice", [{"workout_index": 2}, {"variant_index": 2}])
def test_no_such_choice(client: TestClient, user_a: SignedInUser, choice: dict[str, int]) -> None:
    program = program_of(client, user_a)

    assert try_start(client, user_a, program["id"], **choice) == (
        422,
        {"error": {"code": "workout_choice_invalid"}},
    )
    workout = start(client, user_a, program["id"])
    refused = client.patch(
        f"{SESSIONS}/{workout['id']}", json={"variant_index": 7}, headers=user_a.headers
    )
    assert refused.json() == {"error": {"code": "workout_choice_invalid"}}
    assert today_of(client, user_a)["session"]["workout"] == workout["workout"]


def test_the_short_version_in_the_middle_of_a_workout(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, routine())
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 5)
    url = f"{SESSIONS}/{workout['id']}"

    short = client.patch(url, json={"variant_index": 1}, headers=user_a.headers).json()
    full = client.patch(url, json={"variant_index": 0}, headers=user_a.headers).json()

    # The exercises that stay keep their ticks.
    assert (short["workout"]["short"], short["done_sets"], short["total_sets"]) == (True, 3, 3)
    assert (full["workout"]["short"], full["done_sets"], full["total_sets"]) == (False, 3, 10)


def test_an_exercise_edited_during_a_workout(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=3)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 4)
    edited = document()
    main = edited["workouts"][0]["variants"][0]["stages"][1]["exercises"]
    main[0]["sets"] = [{"count": 3, "reps": 12}]
    main[1]["name"] = "Side plank"

    change(client, user_a, program["id"], document=edited)
    before = today_of(client, user_a)["session"]
    again = client.patch(
        f"{SESSIONS}/{workout['id']}", json={"variant_index": 0}, headers=user_a.headers
    ).json()

    # The open workout keeps its plan until it is asked to follow the program.
    assert before["workout"] == workout["workout"]
    exercises = again["workout"]["stages"][1]["exercises"]
    assert [item["name"] for item in exercises] == ["Push-ups", "Side plank"]
    # Two of three sets of the edited exercise are done, none of the new one.
    assert [item["done"] for item in counted(again)] == [True, True, False, False, False]
    assert again["workout"]["number"] == 1


# ---- After the day, reopening, deleting ----


def test_an_open_workout_finishes_after_its_day(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 3)
    move_to_yesterday(db_session, workout["id"], still_open=True)

    today = today_of(client, user_a)

    closed = client.get(f"{SESSIONS}/{workout['id']}", headers=user_a.headers).json()
    assert (closed["open"], closed["status"]) == (False, "done")
    assert today["session"] is None
    assert today["choices"][0]["workout_name"] == "Lower"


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

    assert (reopened["open"], reopened["status"]) == (True, None)
    # Reopened yesterday's workout is today's, so no second one starts today.
    assert today_of(client, user_a)["session"]["id"] == workout["id"]
    assert try_start(client, user_a, program["id"])[0] == 409
    unticked = client.put(
        f"{SESSIONS}/{workout['id']}/sets",
        json={"sets": [{"stage": 1, "exercise": 1, "set": 1, "done": False}]},
        headers=user_a.headers,
    ).json()
    assert unticked["done_sets"] == 3
    assert finish(client, user_a, workout["id"])["status"] == "done"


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
        json={"sets": [{"stage": 1, "exercise": 0, "set": 0, "done": True}]},
        headers=user_a.headers,
    )
    variant = client.patch(url, json={"variant_index": 1}, headers=user_a.headers)
    note = client.patch(url, json={"note": " Felt strong "}, headers=user_a.headers)

    assert (sets.status_code, sets.json()) == (409, {"error": {"code": "workout_finished"}})
    assert variant.json() == {"error": {"code": "workout_finished"}}
    assert note.json()["note"] == "Felt strong"


@pytest.mark.parametrize(
    "wrong",
    [
        {"stage": 1, "exercise": 0, "set": 5},
        {"stage": 1, "exercise": 2, "set": 0},
        {"stage": 2, "exercise": 0, "set": 0},
    ],
)
def test_wrong_marks_change_nothing(
    client: TestClient, user_a: SignedInUser, wrong: dict[str, int]
) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    url = f"{SESSIONS}/{workout['id']}"
    right = {"stage": 1, "exercise": 0, "set": 0, "done": True}

    response = client.put(
        f"{url}/sets", json={"sets": [right, {**wrong, "done": True}]}, headers=user_a.headers
    )

    assert response.status_code == 422
    assert response.json() == {"error": {"code": "workout_item_not_found"}}
    # Not even the right mark next to it.
    assert client.get(url, headers=user_a.headers).json()["done_sets"] == 0


def test_a_mark_names_its_stage(client: TestClient, user_a: SignedInUser) -> None:
    workout = start(client, user_a, program_of(client, user_a)["id"])

    response = client.put(
        f"{SESSIONS}/{workout['id']}/sets",
        json={"sets": [{"exercise": 0, "set": 0, "done": True}]},
        headers=user_a.headers,
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_the_warm_up_does_not_count(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    marks = [{**item, "done": True} for item in workout["marks"] if item["stage"] == 0]

    ticked = client.put(
        f"{SESSIONS}/{workout['id']}/sets", json={"sets": marks}, headers=user_a.headers
    ).json()

    assert sum(item["done"] for item in ticked["marks"]) == 2
    assert (ticked["done_sets"], ticked["total_sets"]) == (0, 4)
    assert finish(client, user_a, workout["id"])["status"] == "partial"


# ---- Today and the lists ----


def test_today_outside_the_programs_days(client: TestClient, user_a: SignedInUser) -> None:
    tomorrow = local_today().isoweekday() % 7 + 1
    program = program_of(client, user_a, weekdays=[tomorrow])

    today = client.get(TODAY, headers=user_a.headers).json()

    assert today["date"] == local_today().isoformat()
    item = today["programs"][0]
    assert (item["name"], item["scheduled"], item["weekdays"]) == (
        "Demo program",
        False,
        [tomorrow],
    )
    assert item["session"] is None
    assert item["next_date"] == (local_today() + timedelta(days=1)).isoformat()
    # A workout can still be done today: the one whose turn it is.
    assert start(client, user_a, program["id"])["workout"]["sequence"] == 0


def test_archived_and_missing_programs(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    client.post(f"{PROGRAMS}/{program['id']}/archive", headers=user_a.headers)

    assert try_start(client, user_a, program["id"]) == (
        409,
        {"error": {"code": "program_archived"}},
    )
    assert try_start(client, user_a, str(uuid.uuid4()))[0] == 404
    assert client.get(TODAY, headers=user_a.headers).json()["programs"] == []


def test_list_workouts(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    program = program_of(client, user_a)
    other = program_of(client, user_a)
    first = start(client, user_a, program["id"])
    finish(client, user_a, first["id"])
    move_to_yesterday(db_session, first["id"], still_open=False)
    second = start(client, user_a, program["id"])
    start(client, user_a, other["id"])

    def listed(**params: Any) -> dict[str, Any]:
        response = client.get(SESSIONS, params=params, headers=user_a.headers)
        data: dict[str, Any] = response.json()
        return data

    yesterday = (local_today() - timedelta(days=1)).isoformat()
    recent = listed(**{"from": local_today().isoformat(), "limit": 1})
    assert listed()["total"] == 3
    assert [item["id"] for item in listed(program_id=program["id"])["items"]] == [
        second["id"],
        first["id"],
    ]
    assert [item["id"] for item in listed(to=yesterday)["items"]] == [first["id"]]
    assert (recent["total"], len(recent["items"])) == (2, 1)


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
    marks = {"sets": [{"stage": 1, "exercise": 0, "set": 0, "done": True}]}
    not_found = {"error": {"code": "workout_not_found"}}

    for method, path, body in [
        ("GET", url, None),
        ("PUT", f"{url}/sets", marks),
        ("PATCH", url, {"finished": True}),
        ("PATCH", url, {"variant_index": 1}),
        ("DELETE", url, None),
    ]:
        response = client.request(method, path, json=body, headers=user_b.headers)
        assert (response.status_code, response.json()) == (404, not_found), (method, path)
    assert try_start(client, user_b, program["id"], workout_index=1)[0] == 404
    own = program_of(client, user_b, document("Their own"))
    taken_id = client.post(
        SESSIONS, json={"id": workout["id"], "program_id": own["id"]}, headers=user_b.headers
    )
    assert taken_id.status_code == 409
    for params in ({}, {"program_id": program["id"]}):
        listed = client.get(SESSIONS, params=params, headers=user_b.headers).json()
        assert (listed["items"], listed["total"]) == ([], 0)
    today = client.get(TODAY, headers=user_b.headers).json()["programs"]
    assert [item["name"] for item in today] == ["Their own"]
    # User A's workout is untouched.
    assert client.get(url, headers=user_a.headers).json() == workout
