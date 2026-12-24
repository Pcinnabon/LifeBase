"""Workout programs: start, change by versions, archive, restore, delete; limits; every
member reaches only their own. Made-up data."""

import uuid
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Program, ProgramVersion
from tests.conftest import SignedInUser
from tests.former import former_program
from tests.training import (
    EVERY_DAY,
    PROGRAMS,
    change,
    days,
    document,
    finish,
    get_program,
    local_today,
    log_past,
    mark,
    move_versions,
    program_of,
    routine,
    start,
    tick,
    today_of,
    try_start,
)

NOT_FOUND = {"error": {"code": "program_not_found"}}


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def post(
    client: TestClient, user: SignedInUser, path: str, **body: Any
) -> tuple[int, dict[str, Any]]:
    response = client.post(f"{PROGRAMS}{path}", json=body, headers=user.headers)
    data: dict[str, Any] = response.json()
    return response.status_code, data


def names(client: TestClient, user: SignedInUser, **params: Any) -> list[tuple[str, str]]:
    page = client.get(PROGRAMS, params=params, headers=user.headers).json()
    return [(item["name"], item["status"]) for item in page["items"]]


def versions(db_session: Session, program: dict[str, Any]) -> list[tuple[date, date | None]]:
    row = db_session.get(Program, uuid.UUID(program["id"]), populate_existing=True)
    assert row is not None
    return [(version.first_day, version.last_day) for version in row.versions]


def ago(count: int) -> date:
    return local_today() - timedelta(days=count)


# ---- Starting and listing ----


def test_no_programs_at_first(client: TestClient, user_a: SignedInUser) -> None:
    page = client.get(PROGRAMS, headers=user_a.headers).json()

    assert page == {"items": [], "total": 0, "limit": 50, "offset": 0}


def test_start_a_program(client: TestClient, user_a: SignedInUser) -> None:
    program_of(client, user_a, routine())  # sets the time zone
    status, program = post(client, user_a, "", document=document(), weekdays=[5, 1, 3])

    today = local_today().isoformat()
    assert status == 201
    assert (program["status"], program["weekdays"]) == ("active", [1, 3, 5])
    # No start date given: today in the member's time zone.
    assert (program["start_date"], program["version_from"]) == (today, today)
    assert program["archived_at"] is None
    assert program["document"]["workouts"][0]["variants"][0]["short"] is False
    assert len(program["minutes"][0]) == 2
    assert program["progress"] == {"done": 0, "total": 12, "number": 1, "over": False}
    # The next turn of every workout.
    assert [(item["workout_name"], item["letter_index"]) for item in program["coming"]] == [
        ("Upper", 0),
        ("Lower", None),
    ]
    assert all(
        date.fromisoformat(item["date"]).isoweekday() in (1, 3, 5) for item in program["coming"]
    )
    assert program["has_former_phases"] is False
    assert get_program(client, user_a, program["id"]) == program
    summary = client.get(PROGRAMS, headers=user_a.headers).json()["items"][0]
    assert (summary["id"], summary["name"], summary["workouts"]) == (
        program["id"],
        "Demo program",
        2,
    )
    assert summary["progress"] == program["progress"]
    assert summary["streak"] == {"current": 0, "best": 0}


def test_a_downloaded_document_starts_the_same_program(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    # The file a member downloads is the document; another person can start it as it is.
    shared = program_of(client, user_a)["document"]

    assert program_of(client, user_b, shared, weekdays=[2, 4])["document"] == shared


def test_exactly_one_document(client: TestClient, user_a: SignedInUser) -> None:
    status, body = post(client, user_a, "", weekdays=[1])

    assert (status, body["error"]["code"]) == (422, "validation_error")


def test_the_list(client: TestClient, user_a: SignedInUser) -> None:
    # For example strength three days a week and a routine every morning.
    for number in range(3):
        program_of(client, user_a, document(f"Program {number}"), weekdays=[1, 3, 5])
    first = client.get(PROGRAMS, headers=user_a.headers).json()["items"][2]
    post(client, user_a, f"/{first['id']}/archive")

    page = client.get(PROGRAMS, params={"limit": 2, "offset": 1}, headers=user_a.headers).json()

    assert page["total"] == 3
    assert [item["name"] for item in page["items"]] == ["Program 1", "Program 0"]
    assert names(client, user_a, status="archived") == [("Program 0", "archived")]
    assert names(client, user_a, status="active") == [
        ("Program 2", "active"),
        ("Program 1", "active"),
    ]


@pytest.mark.parametrize("weekdays", [[1, 1, 3], [0, 1], [8], []])
def test_wrong_days_of_the_week(
    client: TestClient, user_a: SignedInUser, weekdays: list[int]
) -> None:
    status, body = post(client, user_a, "", document=document(), weekdays=weekdays)
    program = program_of(client, user_a, weekdays=[1, 3, 5])
    changed = change(client, user_a, program["id"], weekdays=weekdays)

    code = "program_schedule_mismatch" if weekdays == [1, 1, 3] else "validation_error"
    assert (status, body["error"]["code"]) == (422, code)
    assert (changed[0], changed[1]["error"]["code"]) == (422, code)
    assert get_program(client, user_a, program["id"])["weekdays"] == [1, 3, 5]


# ---- Changes make versions ----


def test_changing_the_days_never_rewrites_the_past(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    """The bug of #310: past days were judged by today's days of the week."""
    program = program_of(client, user_a, routine(), days_ago=9)
    for day in (9, 8, 7, 6):
        assert log_past(client, user_a, program["id"], ago(day))[0] == 201
    before = days(client, user_a, ago(9), ago(1))
    tomorrow = local_today().isoweekday() % 7 + 1

    status, changed = change(client, user_a, program["id"], weekdays=[tomorrow])

    assert status == 200
    assert (changed["weekdays"], changed["version_from"]) == (
        [tomorrow],
        local_today().isoformat(),
    )
    assert changed["start_date"] == program["start_date"]
    assert versions(db_session, program) == [(ago(9), ago(1)), (local_today(), None)]
    # Every past day is the same: four done, five missed. Today is free now.
    assert days(client, user_a, ago(9), ago(1)) == before
    assert [entry["status"] for entry in before] == ["done"] * 4 + ["missed"] * 5
    assert days(client, user_a, local_today(), local_today()) == []
    assert changed["streak"] == {"current": 0, "best": 4}


def test_a_change_on_the_day_it_began_corrects_the_version(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)

    change(client, user_a, program["id"], weekdays=[1, 2])
    status, changed = change(client, user_a, program["id"], document=document("Renamed"))

    assert status == 200
    assert (changed["document"]["name"], changed["weekdays"]) == ("Renamed", [1, 2])
    assert versions(db_session, program) == [(local_today(), None)]


def test_a_change_with_nothing_new_makes_no_version(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=5)

    status, same = change(
        client,
        user_a,
        program["id"],
        weekdays=EVERY_DAY,
        document=program["document"],
        start_date=program["start_date"],
    )

    assert status == 200
    assert same["version_from"] == program["version_from"]
    assert versions(db_session, program) == [(ago(5), None)]


def test_an_edit_goes_on_from_the_same_place(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=3)
    log_past(client, user_a, program["id"], ago(3))
    log_past(client, user_a, program["id"], ago(2))
    edited = document()
    edited["workouts"][0]["variants"][1]["stages"][1]["exercises"][0]["name"] = "Bench press"

    _, changed = change(client, user_a, program["id"], document=edited)

    assert changed["progress"] == {"done": 2, "total": 12, "number": 3, "over": False}
    workout = start(client, user_a, program["id"])["workout"]
    assert (workout["workout_name"], workout["letter_index"], workout["number"]) == ("Upper", 1, 3)
    assert workout["stages"][1]["exercises"][0]["name"] == "Bench press"


def test_a_new_program_counts_from_the_first_workout(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=4)
    for day in (4, 3, 2, 1):
        log_past(client, user_a, program["id"], ago(day))

    _, changed = change(
        client, user_a, program["id"], document=document("Next", total_workouts=8), starts_over=True
    )

    assert changed["progress"] == {"done": 0, "total": 8, "number": 1, "over": False}
    assert changed["streak"] == {"current": 4, "best": 4}
    assert changed["coming"][0]["workout_name"] == "Upper"
    # Starting over the same day once more corrects it; the earlier count stays separate.
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 4)
    finish(client, user_a, workout["id"])
    assert get_program(client, user_a, program["id"])["progress"]["done"] == 1
    _, repeated = change(client, user_a, program["id"], starts_over=True)
    assert repeated["progress"]["done"] == 0
    assert len(versions(db_session, program)) == 3
    # Today's first version had a workout, so it is kept, without days of its own.
    assert versions(db_session, program)[1] == (local_today(), ago(1))


def test_a_later_start_is_a_pause(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=3)
    log_past(client, user_a, program["id"], ago(3))
    back = local_today() + timedelta(days=5)

    status, paused = change(client, user_a, program["id"], start_date=back.isoformat())

    assert status == 200
    assert paused["version_from"] == back.isoformat()
    assert versions(db_session, program) == [(ago(3), ago(1)), (back, None)]
    calendar = days(client, user_a, ago(3), back)
    assert [(entry["day"], entry["status"]) for entry in calendar] == [
        (ago(3).isoformat(), "done"),
        (ago(2).isoformat(), "missed"),
        (ago(1).isoformat(), "missed"),
        (back.isoformat(), "planned"),
    ]
    today = today_of(client, user_a)
    assert (today["scheduled"], today["next_date"]) == (False, back.isoformat())
    # A workout in the pause is still possible, also one logged later.
    assert start(client, user_a, program["id"])["workout"]["workout_name"] == "Lower"
    # The pause can be moved or ended, but not into the past.
    status, refused = change(client, user_a, program["id"], start_date=ago(2).isoformat())
    assert (status, refused["error"]["code"]) == (422, "program_start_in_past")
    status, ended = change(client, user_a, program["id"], start_date=local_today().isoformat())
    assert (status, ended["version_from"]) == (200, local_today().isoformat())


def test_an_unused_program_starts_on_any_day(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=2)
    change(client, user_a, program["id"], weekdays=[1, 2, 3])
    assert len(versions(db_session, program)) == 2

    status, moved = change(client, user_a, program["id"], start_date=ago(30).isoformat())

    assert (status, moved["start_date"], moved["weekdays"]) == (200, ago(30).isoformat(), [1, 2, 3])
    assert versions(db_session, program) == [(ago(30), None)]


def test_wrong_changes(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    wrong: list[dict[str, Any]] = [
        {"weekdays": None},
        {"start_date": None},
        {"status": "x"},
        {"document": {}},
    ]
    for body in wrong:
        status, answer = change(client, user_a, program["id"], **body)
        assert (status, answer["error"]["code"]) == (422, "validation_error")


# ---- The offer after a break ----


def test_a_break_offers_an_easier_program(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=30)
    # Nothing was done yet: there is nothing to come back to.
    assert today_of(client, user_a)["break_days"] is None
    log_past(client, user_a, program["id"], ago(20))
    log_past(client, user_a, program["id"], ago(15))
    assert today_of(client, user_a)["break_days"] == 15

    status, kept = post(client, user_a, f"/{program['id']}/keep")
    assert (status, kept["id"]) == (200, program["id"])
    assert today_of(client, user_a)["break_days"] is None

    # The next break asks again.
    row = db_session.get(Program, uuid.UUID(program["id"]))
    assert row is not None
    row.break_kept_on = ago(16)
    db_session.commit()
    assert today_of(client, user_a)["break_days"] == 15
    # So does a changed program answer it, and a started workout.
    workout = start(client, user_a, program["id"])
    assert today_of(client, user_a)["break_days"] is None
    client.delete(f"/api/v1/sessions/{workout['id']}", headers=user_a.headers)
    change(client, user_a, program["id"], document=document("Easier"))
    assert today_of(client, user_a)["break_days"] is None


def test_two_weeks_are_no_break_and_a_routine_has_none(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, days_ago=30)
    log_past(client, user_a, program["id"], ago(14))
    morning = program_of(client, user_a, routine(), days_ago=30)
    log_past(client, user_a, morning["id"], ago(20))

    assert [today_of(client, user_a, index)["break_days"] for index in (0, 1)] == [None, None]


# ---- The archive ----


def test_archive_a_program(client: TestClient, user_a: SignedInUser, db_session: Session) -> None:
    program = program_of(client, user_a, days_ago=3)
    path = f"/{program['id']}"

    status, archived = post(client, user_a, f"{path}/archive")

    assert (status, archived["status"], archived["coming"]) == (200, "archived", [])
    assert archived["archived_at"] is not None
    assert get_program(client, user_a, program["id"]) == archived
    # The day it goes to the archive is not a missed one.
    assert versions(db_session, program) == [(ago(3), ago(1))]
    assert [entry["status"] for entry in days(client, user_a, ago(3), local_today())] == [
        "missed"
    ] * 3
    # An archived program stays as it is.
    code = {"error": {"code": "program_archived"}}
    assert post(client, user_a, f"{path}/archive") == (409, code)
    assert post(client, user_a, f"{path}/keep") == (409, code)
    assert change(client, user_a, program["id"], weekdays=[2]) == (409, code)


def test_the_last_workout_belongs_to_the_archived_program(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    start(client, user_a, program["id"])

    post(client, user_a, f"/{program['id']}/archive")

    assert versions(db_session, program) == [(local_today(), local_today())]


def test_restore_after_months(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a, days_ago=2)
    log_past(client, user_a, program["id"], ago(2))
    log_past(client, user_a, program["id"], ago(1))
    post(client, user_a, f"/{program['id']}/archive")
    move_versions(db_session, program["id"], 60)
    row = db_session.get(Program, uuid.UUID(program["id"]), populate_existing=True)
    assert row is not None

    # A day in the past is the same as today.
    status, restored = post(
        client, user_a, f"/{program['id']}/restore", start_date=ago(40).isoformat()
    )

    assert (status, restored["status"], restored["archived_at"]) == (200, "active", None)
    assert restored["weekdays"] == EVERY_DAY
    assert (restored["start_date"], restored["version_from"]) == (
        ago(62).isoformat(),
        local_today().isoformat(),
    )
    # Sixty days in the archive are not missed ones, and the place is the same.
    entries = days(client, user_a, ago(59), ago(3))
    assert [entry["status"] for entry in entries] == []
    assert restored["progress"]["number"] == 3
    assert post(client, user_a, f"/{program['id']}/restore") == (
        409,
        {"error": {"code": "program_active"}},
    )


def test_restore_from_the_first_workout_on_other_days(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, days_ago=2)
    log_past(client, user_a, program["id"], ago(2))
    post(client, user_a, f"/{program['id']}/archive")
    path = f"/{program['id']}/restore"

    wrong = post(client, user_a, path, weekdays=[2, 2])
    monday = local_today() + timedelta(days=10)
    _, restored = post(
        client, user_a, path, weekdays=[2, 4], start_date=monday.isoformat(), starts_over=True
    )

    assert wrong == (422, {"error": {"code": "program_schedule_mismatch"}})
    assert (restored["weekdays"], restored["version_from"]) == ([2, 4], monday.isoformat())
    assert restored["progress"] == {"done": 0, "total": 12, "number": 1, "over": False}


def test_delete_an_archived_program(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    active = program_of(client, user_a)
    gone = program_of(client, user_a)
    start(client, user_a, gone["id"])
    post(client, user_a, f"/{gone['id']}/archive")

    refused = client.delete(f"{PROGRAMS}/{active['id']}", headers=user_a.headers)
    assert (refused.status_code, refused.json()) == (409, {"error": {"code": "program_active"}})
    assert client.delete(f"{PROGRAMS}/{gone['id']}", headers=user_a.headers).status_code == 204

    assert client.get(f"{PROGRAMS}/{gone['id']}", headers=user_a.headers).status_code == 404
    left = db_session.scalars(select(ProgramVersion.program_id)).all()
    assert left == [uuid.UUID(active["id"])]


# ---- Limits ----


def test_the_number_of_programs_is_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_PROGRAMS_PER_USER", "2")
    get_settings.cache_clear()
    first = program_of(client, user_a)
    post(client, user_a, f"/{first['id']}/archive")
    program_of(client, user_a)

    # Archived programs count too.
    refused = post(client, user_a, "", document=document(), weekdays=[1])

    assert refused == (409, {"error": {"code": "program_limit_reached"}})


def test_the_number_of_active_programs_is_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_ACTIVE_PROGRAMS_PER_USER", "2")
    get_settings.cache_clear()
    first = program_of(client, user_a)
    # A routine counts like any other program.
    program_of(client, user_a, routine())
    limit = {"error": {"code": "active_program_limit_reached"}}

    assert post(client, user_a, "", document=document(), weekdays=[1]) == (409, limit)
    # Archiving one makes room, and restoring needs it.
    post(client, user_a, f"/{first['id']}/archive")
    assert post(client, user_a, "", document=document(), weekdays=[1])[0] == 201
    assert post(client, user_a, f"/{first['id']}/restore") == (409, limit)
    assert get_program(client, user_a, first["id"])["status"] == "archived"


# ---- Isolation ----


def test_members_reach_only_their_own_programs(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    path = f"{PROGRAMS}/{program['id']}"
    # B's programs live next to A's without touching them.
    program_of(client, user_b)

    for method, suffix, body in [
        ("GET", "", None),
        ("GET", "/former-definition", None),
        ("PATCH", "", {"weekdays": [2]}),
        ("PATCH", "", {"document": document("Taken")}),
        ("POST", "/keep", None),
        ("POST", "/archive", None),
        ("POST", "/restore", {}),
        ("DELETE", "", None),
    ]:
        response = client.request(method, f"{path}{suffix}", json=body, headers=user_b.headers)
        assert (response.status_code, response.json()) == (404, NOT_FOUND), (method, suffix)

    assert get_program(client, user_a, program["id"]) == program
    post(client, user_a, f"/{program['id']}/archive")
    archived = get_program(client, user_a, program["id"])
    for method, suffix in [("POST", "/restore"), ("DELETE", "")]:
        response = client.request(method, f"{path}{suffix}", json={}, headers=user_b.headers)
        assert (response.status_code, response.json()) == (404, NOT_FOUND)
    assert get_program(client, user_a, program["id"]) == archived
    for params in ({}, {"status": "active"}, {"status": "archived"}):
        listed = client.get(PROGRAMS, params=params, headers=user_b.headers).json()["items"]
        assert program["id"] not in [item["id"] for item in listed]
    assert client.get(PROGRAMS, headers=user_b.headers).json()["total"] == 1


def test_the_former_document_is_the_owners(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, db_session: Session
) -> None:
    program = program_of(client, user_a)
    db_session.get_one(Program, uuid.UUID(program["id"])).former_definition = former_program()
    db_session.commit()
    path = f"{PROGRAMS}/{program['id']}/former-definition"

    mine = client.get(path, headers=user_a.headers)
    theirs = client.get(path, headers=user_b.headers)

    assert mine.status_code == 200
    assert [phase["name"] for phase in mine.json()["phases"]] == ["Start", "Growth"]
    assert get_program(client, user_a, program["id"])["has_former_phases"] is True
    assert (theirs.status_code, theirs.json()) == (404, NOT_FOUND)


def test_a_missing_program(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    missing = client.get(f"{PROGRAMS}/{uuid.uuid4()}", headers=user_a.headers)
    # A program that began in format 2 has no former document.
    former = client.get(f"{PROGRAMS}/{program['id']}/former-definition", headers=user_a.headers)

    assert (missing.status_code, former.status_code) == (404, 404)


def test_programs_need_sign_in(client: TestClient) -> None:
    some = f"{PROGRAMS}/{uuid.uuid4()}"
    for method, path in [
        ("GET", PROGRAMS),
        ("POST", PROGRAMS),
        ("POST", f"{PROGRAMS}/check"),
        ("GET", some),
        ("GET", f"{some}/former-definition"),
        ("PATCH", some),
        ("POST", f"{some}/keep"),
        ("POST", f"{some}/archive"),
        ("POST", f"{some}/restore"),
        ("DELETE", some),
    ]:
        assert client.request(method, path).status_code == 401, (method, path)


def test_a_missed_day_of_an_earlier_version(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, days_ago=3)
    log_past(client, user_a, program["id"], ago(3))
    change(client, user_a, program["id"], document=document("Next"), starts_over=True)

    # Yesterday still belongs to the program before the change.
    assert mark(client, user_a, ago(1), ago(1), "skipped_unable")[1] == {"changed": 1}
    status, past = try_start(client, user_a, program["id"], day=ago(2).isoformat())

    assert (status, past["workout"]["number"]) == (201, 2)
    # It does not count for the new one.
    assert get_program(client, user_a, program["id"])["progress"]["done"] == 0
