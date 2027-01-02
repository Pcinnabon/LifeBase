"""The section Personal: errands, series, labels, templates and sharing. Made-up data only."""

import json
import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ErrandSeries, Section, User
from app.services.errands.reminders import errands_to_answer, errands_to_do
from tests.conftest import SignedInUser

API = "/api/v1/personal"
ERRANDS = f"{API}/errands"
# A Friday, 09:00 in Almaty.
NOW = datetime(2026, 12, 25, 4, 0, tzinfo=UTC)


class Clock:
    """The moment every part of the section reads."""

    def __init__(self) -> None:
        self.now = NOW

    def day(self, text: str, hour: int = 4) -> None:
        self.now = datetime.combine(date.fromisoformat(text), NOW.time(), UTC).replace(hour=hour)


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    clock = Clock()
    for module in ("local_dates", "errands.errands", "errands.repeats"):
        monkeypatch.setattr(f"app.services.{module}.utc_now", lambda: clock.now)
    return clock


@pytest.fixture
def client(make_client: Callable[[], TestClient], db_session: Session) -> TestClient:
    return make_client()


@pytest.fixture
def ann(sign_in: Callable[..., SignedInUser], clock: Clock) -> SignedInUser:
    return sign_in("ann@example.test", "Ann", timezone="Asia/Almaty")


@pytest.fixture
def bob(sign_in: Callable[..., SignedInUser]) -> SignedInUser:
    return sign_in("bob@example.test", "Bob", timezone="Asia/Almaty")


@pytest.fixture
def eve(sign_in: Callable[..., SignedInUser]) -> SignedInUser:
    return sign_in("eve@example.test", "Eve", timezone="Asia/Almaty")


@pytest.fixture
def friends(client: TestClient, ann: SignedInUser, bob: SignedInUser) -> None:
    """Ann has asked Bob and he has accepted."""
    for one, other in ((ann, bob), (bob, ann)):
        answer = client.put(f"/api/v1/friends/{other.user.id}", headers=one.headers)
        assert answer.status_code == 200, answer.text


def add(client: TestClient, user: SignedInUser, title: str = "Call", **values: Any) -> Any:
    answer = client.post(ERRANDS, json={"title": title, **values}, headers=user.headers)
    assert answer.status_code == 201, answer.text
    return answer.json()


def act(client: TestClient, user: SignedInUser, errand_id: str, what: str, body: Any = None) -> Any:
    answer = client.post(f"{ERRANDS}/{errand_id}/{what}", json=body, headers=user.headers)
    assert answer.status_code in (200, 204), answer.text
    return answer.json() if answer.content else None


def change(client: TestClient, user: SignedInUser, errand_id: str, **values: Any) -> Any:
    answer = client.patch(f"{ERRANDS}/{errand_id}", json=values, headers=user.headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


def get(client: TestClient, user: SignedInUser, path: str, **params: Any) -> Any:
    answer = client.get(f"{API}/{path}", params=params, headers=user.headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


def titles(client: TestClient, user: SignedInUser, **params: Any) -> list[str]:
    return [one["title"] for one in get(client, user, "errands", **params)["items"]]


def code_of(answer: Any) -> tuple[int, str]:
    return answer.status_code, answer.json()["error"]["code"]


# --- Until what time, and what only takes up its hours ---


def test_an_errand_lasts_until_a_time(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann, date="2026-12-28", time="18:00", end="19:30")
    assert (made["time"], made["end"], made["busy"]) == ("18:00", "19:30", False)

    # Another time keeps the length, and nothing lasts longer than its day.
    assert change(client, ann, made["id"], time="20:00")["end"] == "21:30"
    assert change(client, ann, made["id"], time="23:00")["end"] == "00:00"
    assert change(client, ann, made["id"], time="10:00")["end"] == "11:30"
    assert change(client, ann, made["id"], end="00:00", busy=True)["busy"] is True
    plain = change(client, ann, made["id"], end=None)
    assert (plain["time"], plain["end"], plain["busy"]) == ("10:00", None, False)

    change(client, ann, made["id"], end="12:00", busy=True)
    due = change(client, ann, made["id"], deadline=True)
    assert (due["time"], due["end"], due["busy"]) == ("10:00", None, False)
    for wrong in ({"end": "09:00", "deadline": False}, {"busy": True}, {"time": None, "end": "9"}):
        answer = client.patch(f"{ERRANDS}/{made['id']}", json=wrong, headers=ann.headers)
        assert answer.status_code in (400, 422)
    answer = client.patch(f"{ERRANDS}/{made['id']}", json={"end": "09:00"}, headers=ann.headers)
    assert code_of(answer) == (400, "errand_hours_invalid")


def test_a_series_keeps_its_hours(client: TestClient, ann: SignedInUser) -> None:
    hours = {"time": "10:00", "end": "19:00", "busy": True}
    made = add(client, ann, "Work", date="2026-12-25", repeat={"unit": "day"}, **hours)
    change(client, ann, made["id"], end="20:00")
    following = act(client, ann, made["id"], "skip")["next"]
    assert (following["end"], following["busy"]) == ("19:00", True)
    change(client, ann, following["id"], time="09:00", end="15:00", for_series=True)
    following = act(client, ann, following["id"], "skip")["next"]
    assert (following["time"], following["end"]) == ("09:00", "15:00")


def test_what_takes_up_its_hours_is_no_matter_for_reminders(
    client: TestClient, ann: SignedInUser, db_session: Session
) -> None:
    hours = {"date": "2026-12-25", "time": "10:00", "end": "19:00"}
    add(client, ann, "Work", busy=True, **hours)
    add(client, ann, "Lesson", **hours)
    records = errands_to_do(db_session, ann.user, date(2026, 12, 25))
    assert [record.title for record in records] == ["Lesson"]


# --- One errand ---


def test_errands_stand_by_their_day(client: TestClient, ann: SignedInUser, clock: Clock) -> None:
    assert get(client, ann, "home") == {
        "empty": True,
        "today": 0,
        "late": 0,
        "ahead": 0,
        "ahead_on": None,
        "late_on": None,
        "given": 0,
        "asked": 0,
        "asked_by": None,
        "unlabelled": 0,
    }
    add(client, ann, "Some day")
    add(client, ann, "Later", date="2027-01-02")
    add(client, ann, "In a week", date="2027-01-01", repeat={"unit": "week"})
    add(client, ann, "Today at ten", date="2026-12-25", time="10:00")
    add(client, ann, "Today, important", date="2026-12-25", importance="high")
    add(client, ann, "Yesterday", date="2026-12-24", deadline=True)

    home = get(client, ann, "home")
    assert (home["empty"], home["today"], home["late"]) == (False, 3, 1)
    assert (home["ahead"], home["ahead_on"], home["unlabelled"]) == (2, "2027-01-01", 6)

    today = get(client, ann, "errands", when="today")["items"]
    assert [(one["title"], one["late"]) for one in today] == [
        ("Yesterday", True),
        ("Today at ten", False),
        ("Today, important", False),
    ]
    assert titles(client, ann, when="ahead") == ["In a week", "Later"]
    assert titles(client, ann)[-1] == "Some day"
    assert titles(client, ann, q="today") == ["Today at ten", "Today, important"]
    assert titles(client, ann, importance="high") == ["Today, important"]
    assert titles(client, ann, repeating=True) == ["In a week"]
    assert titles(client, ann, limit=1, offset=1) == ["Today at ten"]


def test_a_time_is_on_the_members_clock(
    client: TestClient, ann: SignedInUser, db_session: Session
) -> None:
    made = add(client, ann, date="2026-12-26", time="00:30")
    assert (made["date"], made["time"], made["late"]) == ("2026-12-26", "00:30", False)
    # The day moves, the time stays; then the other way round.
    assert change(client, ann, made["id"], date="2026-12-28")["time"] == "00:30"
    changed = change(client, ann, made["id"], time=None)
    assert (changed["date"], changed["time"]) == ("2026-12-28", None)
    # No day: no time and no deadline either.
    gone = change(client, ann, made["id"], date=None)
    assert (gone["date"], gone["late"], gone["deadline"]) == (None, False, False)


def test_the_section_turns_on_by_itself(client: TestClient, ann: SignedInUser) -> None:
    add(client, ann)
    me = client.get("/api/v1/auth/me", headers=ann.headers).json()
    assert Section.PERSONAL in me["enabled_sections"]
    assert Section.PERSONAL in me["completed_section_setups"]


def test_sending_again_adds_nothing(
    client: TestClient, ann: SignedInUser, eve: SignedInUser
) -> None:
    errand_id = str(uuid.uuid4())
    add(client, ann, id=errand_id)
    add(client, ann, id=errand_id)
    assert get(client, ann, "errands")["total"] == 1
    body = {"title": "Mine now", "id": errand_id}
    answer = client.post(ERRANDS, json=body, headers=eve.headers)
    assert code_of(answer) == (404, "errand_not_found")


def test_dry_run_stores_nothing(client: TestClient, ann: SignedInUser) -> None:
    body = {"title": "Meters", "repeat": {"unit": "month", "month_day": 20}}
    answer = client.post(f"{ERRANDS}?dry_run=true", json=body, headers=ann.headers)
    assert answer.status_code == 200
    assert answer.json()["date"] == "2027-01-20"
    assert answer.json()["next_dates"][0] == "2027-02-20"
    assert get(client, ann, "home")["empty"] is True
    assert get(client, ann, "errands", repeating=True)["total"] == 0
    me = client.get("/api/v1/auth/me", headers=ann.headers).json()
    assert Section.PERSONAL not in me["enabled_sections"]
    bad = {"title": "Given", "person_id": str(uuid.uuid4())}
    answer = client.post(f"{ERRANDS}?dry_run=true", json=bad, headers=ann.headers)
    assert code_of(answer) == (400, "errand_person_invalid")


@pytest.mark.parametrize(
    "body",
    [
        {"title": " "},
        {"title": "A", "time": "10:00"},
        {"title": "A", "deadline": True},
        {"title": "A", "date": "2026-12-25", "end": "10:00"},
        {"title": "A", "date": "2026-12-25", "time": "10:00", "end": "10:00"},
        {"title": "A", "date": "2026-12-25", "time": "10:00", "end": "11:00", "deadline": True},
        {"title": "A", "date": "2026-12-25", "time": "10:00", "busy": True},
        {"title": "A", "date": "2026-12-25", "time": "25:00"},
        {"title": "A", "importance": "critical"},
        {"title": "A", "repeat": {"unit": "month", "month_day": 0}},
        {"title": "A", "repeat": {"unit": "month", "week": 1}},
        {"title": "A", "repeat": {"unit": "week", "weekdays": [8]}},
        {"title": "A", "color": "red"},
    ],
)
def test_what_cannot_be_an_errand(client: TestClient, ann: SignedInUser, body: Any) -> None:
    answer = client.post(ERRANDS, json=body, headers=ann.headers)
    assert code_of(answer) == (422, "validation_error")


def test_a_field_is_not_cleared_by_null(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann)
    for body in ({"title": None}, {"importance": None}):
        answer = client.patch(f"{ERRANDS}/{made['id']}", json=body, headers=ann.headers)
        assert code_of(answer) == (422, "validation_error")


def test_done_today_stays_until_midnight(
    client: TestClient,
    ann: SignedInUser,
    bob: SignedInUser,
    clock: Clock,
    db_session: Session,
) -> None:
    ann.user.timezone = "Asia/Almaty"
    db_session.commit()
    first = add(client, ann, "Call", date="2026-12-20")
    second = add(client, ann, "Water", repeat={"unit": "day"})
    left = add(client, ann, "Rubbish", date="2026-12-25")
    act(client, ann, first["id"], "done")
    act(client, ann, second["id"], "done")
    act(client, ann, left["id"], "skip")
    # What was late is there too; what was skipped is not done.
    assert sorted(titles(client, ann, view="done_today")) == ["Call", "Water"]
    assert titles(client, bob, view="done_today") == []
    act(client, ann, first["id"], "reopen")
    assert titles(client, ann, view="done_today") == ["Water"]
    # 18:00 UTC is 23:00 in Almaty, and two hours later it is the next day there.
    clock.now = datetime(2026, 12, 25, 18, 0, tzinfo=UTC)
    assert titles(client, ann, view="done_today") == ["Water"]
    clock.now = datetime(2026, 12, 25, 20, 0, tzinfo=UTC)
    assert titles(client, ann, view="done_today") == []


def test_done_skipped_and_back(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann, date="2026-12-25")
    closed = act(client, ann, made["id"], "done")
    assert closed["next"] is None
    assert closed["errand"]["status"] == "done"
    assert closed["errand"]["closed_by"]["display_name"] == "Ann"
    assert titles(client, ann, view="closed") == ["Call"]
    assert get(client, ann, "home")["empty"] is False
    for what, body in (("done", None), ("skip", None), ("move", {"date": "2026-12-30"})):
        answer = client.post(f"{ERRANDS}/{made['id']}/{what}", json=body, headers=ann.headers)
        assert code_of(answer) == (409, "errand_closed")
    answer = client.patch(f"{ERRANDS}/{made['id']}", json={"title": "B"}, headers=ann.headers)
    assert code_of(answer) == (409, "errand_closed")

    assert act(client, ann, made["id"], "reopen")["status"] == "open"
    answer = client.post(f"{ERRANDS}/{made['id']}/reopen", headers=ann.headers)
    assert code_of(answer) == (409, "errand_not_reopenable")
    assert act(client, ann, made["id"], "skip")["errand"]["status"] == "skipped"
    assert client.delete(f"{ERRANDS}/{made['id']}", headers=ann.headers).status_code == 204
    assert client.get(f"{ERRANDS}/{made['id']}", headers=ann.headers).status_code == 404


def test_move(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann)
    moved = act(client, ann, made["id"], "move", {"date": "2026-12-25", "time": "18:00"})
    assert (moved["date"], moved["time"], moved["late"]) == ("2026-12-25", "18:00", False)
    assert act(client, ann, made["id"], "move", {"date": None})["date"] is None


def test_steps(client: TestClient, ann: SignedInUser, eve: SignedInUser) -> None:
    made = add(client, ann, "Clean", steps=["Hoover", "Floor", "Dust"])
    assert (made["steps_done"], made["steps_total"]) == (0, 3)
    path = f"{ERRANDS}/{made['id']}"
    steps = client.get(path, headers=ann.headers).json()["steps"]
    ticked = client.put(f"{path}/steps/{steps[1]['id']}", json={"done": True}, headers=ann.headers)
    assert [one["done"] for one in ticked.json()["steps"]] == [False, True, False]
    # One line goes, one is new, one moves and keeps its tick.
    kept = [{"id": steps[1]["id"], "text": "Wash the floor"}, {"text": "Windows"}]
    changed = change(
        client, ann, made["id"], steps=[*kept, {"id": steps[0]["id"], "text": "Hoover"}]
    )
    assert [(one["text"], one["done"]) for one in changed["steps"]] == [
        ("Wash the floor", True),
        ("Windows", False),
        ("Hoover", False),
    ]
    gone = client.put(f"{path}/steps/{steps[2]['id']}", json={"done": True}, headers=ann.headers)
    assert code_of(gone) == (404, "errand_not_found")
    other = client.put(f"{path}/steps/{steps[0]['id']}", json={"done": True}, headers=eve.headers)
    assert code_of(other) == (404, "errand_not_found")


def test_the_limit(client: TestClient, ann: SignedInUser, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "max_open_errands", 1)
    add(client, ann)
    answer = client.post(ERRANDS, json={"title": "More"}, headers=ann.headers)
    assert code_of(answer) == (409, "errand_limit_reached")


# --- What repeats ---


def test_a_schedule_goes_on(client: TestClient, ann: SignedInUser, clock: Clock) -> None:
    made = add(
        client,
        ann,
        "Clean",
        date="2026-12-25",
        time="11:00",
        steps=["Hoover"],
        repeat={"unit": "week", "weekdays": [7]},
    )
    # The first Sunday from the day given.
    assert (made["date"], made["time"]) == ("2026-12-27", "11:00")
    shown = client.get(f"{ERRANDS}/{made['id']}", headers=ann.headers).json()
    assert shown["next_dates"] == ["2027-01-03", "2027-01-10", "2027-01-17"]
    assert shown["repeat"]["unit"] == "week"
    step = shown["steps"][0]["id"]
    client.put(f"{ERRANDS}/{made['id']}/steps/{step}", json={"done": True}, headers=ann.headers)

    # Moved to Tuesday and done there: the rule stays, the checklist is fresh.
    act(client, ann, made["id"], "move", {"date": "2026-12-29"})
    clock.day("2026-12-29")
    following = act(client, ann, made["id"], "done")["next"]
    assert (following["date"], following["steps_done"]) == ("2027-01-03", 0)
    assert following["time"] == "11:00"
    assert get(client, ann, "errands")["total"] == 1


def test_done_late(client: TestClient, ann: SignedInUser, clock: Clock) -> None:
    made = add(client, ann, date="2026-12-25", repeat={"unit": "week"})
    clock.day("2026-12-28")
    assert act(client, ann, made["id"], "done")["next"]["date"] == "2027-01-01"


def test_a_missed_one_makes_room_for_the_next(
    client: TestClient, ann: SignedInUser, clock: Clock
) -> None:
    made = add(client, ann, "Clean", date="2026-12-27", repeat={"unit": "week"})
    clock.day("2027-01-02")
    assert [one["id"] for one in get(client, ann, "errands")["items"]] == [made["id"]]
    # Three Sundays later there is one errand, not four.
    clock.day("2027-01-19")
    items = get(client, ann, "errands")["items"]
    assert [one["date"] for one in items] == ["2027-01-17"]
    closed = get(client, ann, "errands", view="closed")["items"]
    assert [(one["id"], one["status"]) for one in closed] == [(made["id"], "missed")]
    answer = client.post(f"{ERRANDS}/{made['id']}/reopen", headers=ann.headers)
    assert code_of(answer) == (409, "errand_not_reopenable")


def test_so_many_days_after_it_was_done(
    client: TestClient, ann: SignedInUser, clock: Clock
) -> None:
    made = add(client, ann, "Water the plants", repeat={"unit": "after_done", "every": 5})
    assert made["date"] == "2026-12-25"
    # Nothing comes by itself, however late it is.
    clock.day("2027-01-10")
    assert get(client, ann, "errands")["items"][0]["late"] is True
    assert act(client, ann, made["id"], "done")["next"]["date"] == "2027-01-15"
    shown = client.get(f"{ERRANDS}/{made['id']}", headers=ann.headers).json()
    assert shown["next_dates"] == []


def test_the_last_day_of_a_series(client: TestClient, ann: SignedInUser, clock: Clock) -> None:
    rule = {"unit": "day", "until": "2026-12-26"}
    made = add(client, ann, date="2026-12-25", repeat=rule)
    following = act(client, ann, made["id"], "done")["next"]
    clock.day("2026-12-26")
    assert act(client, ann, following["id"], "done")["next"] is None
    # The missed last one stays: nothing comes after it.
    other = add(client, ann, date="2026-12-26", repeat=rule)
    clock.day("2026-12-30")
    assert [one["id"] for one in get(client, ann, "errands")["items"]] == [other["id"]]
    never = {"title": "Never", "date": "2027-02-01", "repeat": rule}
    answer = client.post(ERRANDS, json=never, headers=ann.headers)
    assert code_of(answer) == (400, "errand_repeat_invalid")


def test_undo_in_a_series(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann, date="2026-12-25", repeat={"unit": "day"})
    following = act(client, ann, made["id"], "done")["next"]
    act(client, ann, made["id"], "reopen")
    assert [one["id"] for one in get(client, ann, "errands")["items"]] == [made["id"]]
    following = act(client, ann, made["id"], "done")["next"]
    act(client, ann, following["id"], "skip")
    answer = client.post(f"{ERRANDS}/{made['id']}/reopen", headers=ann.headers)
    assert code_of(answer) == (409, "errand_not_reopenable")


def test_change_one_or_the_series(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann, "Clean", date="2026-12-25", repeat={"unit": "day"})
    change(client, ann, made["id"], title="Only today")
    second = act(client, ann, made["id"], "done")["next"]
    assert second["title"] == "Clean"
    change(client, ann, second["id"], title="Tidy up", steps=[{"text": "Desk"}], for_series=True)
    third = act(client, ann, second["id"], "done")["next"]
    assert (third["title"], third["steps_total"]) == ("Tidy up", 1)

    # Another rule moves the open one to its first day; the same rule changes nothing.
    rule = {"unit": "week", "weekdays": [3]}
    changed = change(client, ann, third["id"], repeat=rule)
    assert changed["date"] == "2026-12-30"
    assert change(client, ann, third["id"], repeat=rule)["date"] == "2026-12-30"
    # A series has no "some day".
    answer = client.patch(f"{ERRANDS}/{third['id']}", json={"date": None}, headers=ann.headers)
    assert code_of(answer) == (400, "errand_repeat_invalid")
    # Stopped: the open one stays as an ordinary errand.
    assert change(client, ann, third["id"], repeat=None)["repeat"] is None
    assert get(client, ann, "errands", repeating=True)["total"] == 0
    assert act(client, ann, third["id"], "done")["next"] is None
    assert change(client, ann, add(client, ann)["id"], repeat=None)["repeat"] is None


def test_an_errand_starts_to_repeat(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann, "Pay", importance="high")
    changed = change(client, ann, made["id"], repeat={"unit": "month", "month_day": -1})
    assert (changed["date"], changed["repeat"]["month_day"]) == ("2026-12-31", -1)
    assert act(client, ann, made["id"], "done")["next"]["importance"] == "high"


def test_deleting_the_open_one_ends_the_series(client: TestClient, ann: SignedInUser) -> None:
    made = add(client, ann, date="2026-12-25", repeat={"unit": "day"})
    following = act(client, ann, made["id"], "done")["next"]
    client.delete(f"{ERRANDS}/{following['id']}", headers=ann.headers)
    assert get(client, ann, "errands", repeating=True)["total"] == 0
    assert get(client, ann, "errands", view="closed")["total"] == 1


# --- Sharing ---


def test_somebody_else_sees_nothing(
    client: TestClient, ann: SignedInUser, eve: SignedInUser
) -> None:
    made = add(client, ann, date="2026-12-25", repeat={"unit": "day"}, steps=["One"])
    label = client.post(f"{API}/labels", json={"name": "Home"}, headers=ann.headers).json()
    content = {"title": "Clean"}
    template = client.post(
        f"{API}/templates", json={"name": "Clean", "content": content}, headers=ann.headers
    ).json()
    path = f"{ERRANDS}/{made['id']}"
    for answer in (
        client.get(path, headers=eve.headers),
        client.patch(path, json={"title": "Mine"}, headers=eve.headers),
        client.delete(path, headers=eve.headers),
        *(
            client.post(f"{path}/{what}", json=body, headers=eve.headers)
            for what, body in (
                ("done", None),
                ("skip", None),
                ("reopen", None),
                ("accept", None),
                ("decline", None),
                ("move", {"date": None}),
            )
        ),
    ):
        assert code_of(answer) == (404, "errand_not_found")
    for answer in (
        client.patch(f"{API}/labels/{label['id']}", json={"name": "B"}, headers=eve.headers),
        client.delete(f"{API}/labels/{label['id']}", headers=eve.headers),
        client.post(ERRANDS, json={"title": "L", "label_ids": [label["id"]]}, headers=eve.headers),
    ):
        assert code_of(answer) == (404, "errand_label_not_found")
    body = {"name": "B", "content": content}
    for answer in (
        client.put(f"{API}/templates/{template['id']}", json=body, headers=eve.headers),
        client.delete(f"{API}/templates/{template['id']}", headers=eve.headers),
    ):
        assert code_of(answer) == (404, "errand_template_not_found")
    for name in ("errands", "labels", "templates"):
        assert get(client, eve, name)["total"] == 0
    assert get(client, eve, "home")["empty"] is True
    assert get(client, eve, "errands", label_id=label["id"])["total"] == 0
    assert client.get(path, headers=ann.headers).json()["title"] == "Call"


def test_an_errand_for_a_friend(
    client: TestClient,
    ann: SignedInUser,
    bob: SignedInUser,
    eve: SignedInUser,
    friends: None,
    db_session: Session,
) -> None:
    bob_id = str(bob.user.id)
    made = add(client, ann, "Fetch mum", date="2026-12-26", person_id=bob_id, steps=["Car"])
    assert (made["can_close"], made["can_edit"]) == (False, True)
    assert titles(client, ann, whose="given") == ["Fetch mum"]
    assert titles(client, ann, whose="mine") == []
    assert errands_to_answer(db_session, db_session.get_one(User, bob.user.id)) == 1
    # It is not among Bob's errands until he has answered.
    home = get(client, bob, "home")
    assert (home["asked"], home["asked_by"]["display_name"]) == (1, "Ann")
    assert (home["ahead"], home["unlabelled"], home["empty"]) == (0, 0, False)
    assert (titles(client, bob), get(client, ann, "home")["given"]) == ([], 1)
    seen = get(client, bob, "errands", whose="asked")["items"][0]
    assert seen["owner"]["display_name"] == "Ann"
    assert (seen["can_close"], seen["can_edit"], seen["accepted"]) == (True, False, False)

    path = f"{ERRANDS}/{made['id']}"
    for answer in (
        client.patch(path, json={"title": "No"}, headers=bob.headers),
        client.post(f"{path}/move", json={"date": None}, headers=bob.headers),
        client.delete(path, headers=bob.headers),
        client.post(f"{path}/done", headers=ann.headers),
    ):
        assert code_of(answer) == (403, "errand_not_allowed")
    step = client.get(path, headers=bob.headers).json()["steps"][0]["id"]
    ticked = client.put(f"{path}/steps/{step}", json={"done": True}, headers=bob.headers)
    assert ticked.json()["steps_done"] == 1

    # No: it goes back to Ann, who sees who gave it back, and Bob does not see it any more.
    act(client, bob, made["id"], "decline")
    assert titles(client, bob) == []
    back = client.get(path, headers=ann.headers).json()
    assert (back["person"], back["declined_by"]["display_name"]) == (None, "Bob")
    # Given again and accepted; now Bob closes it.
    again = change(client, ann, made["id"], person_id=bob_id)
    assert again["declined_by"] is None
    assert act(client, bob, made["id"], "accept")["accepted"] is True
    assert (titles(client, bob, whose="asked"), titles(client, bob)) == ([], ["Fetch mum"])
    assert act(client, bob, made["id"], "done")["errand"]["status"] == "done"

    for person_id in (str(eve.user.id), str(ann.user.id)):
        body = {"title": "No", "person_id": person_id}
        answer = client.post(ERRANDS, json=body, headers=ann.headers)
        assert code_of(answer) == (400, "errand_person_invalid")
    own = add(client, ann)
    answer = client.post(f"{ERRANDS}/{own['id']}/accept", headers=ann.headers)
    assert code_of(answer) == (403, "errand_not_allowed")


def test_a_series_for_a_friend(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    made = add(
        client,
        ann,
        "Bins",
        date="2026-12-25",
        person_id=str(bob.user.id),
        repeat={"unit": "day"},
    )
    act(client, bob, made["id"], "accept")
    following = act(client, bob, made["id"], "done")["next"]
    # He does not have to accept it every day.
    assert (following["person"]["display_name"], following["accepted"]) == ("Bob", True)
    act(client, bob, following["id"], "decline")
    third = act(client, ann, following["id"], "done")["next"]
    assert (third["person"], third["can_close"]) == (None, True)


def test_friends_who_part_take_back_what_they_gave(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    for_bob = add(client, ann, "For Bob", person_id=str(bob.user.id), repeat={"unit": "day"})
    add(client, bob, "For Ann", person_id=str(ann.user.id))
    done = add(client, ann, "Done", person_id=str(bob.user.id))
    act(client, bob, done["id"], "done")
    assert titles(client, ann, whose="asked") == ["For Ann"]
    assert titles(client, ann) == ["For Bob"]
    path = f"/api/v1/friends/{ann.user.id}"
    assert client.delete(path, headers=bob.headers).status_code == 204
    assert (titles(client, ann), titles(client, bob)) == (["For Bob"], ["For Ann"])
    # Neither this one nor the next is Bob's, and nobody is said to have declined.
    back = client.get(f"{ERRANDS}/{for_bob['id']}", headers=ann.headers).json()
    assert (back["person"], back["declined_by"], back["can_close"]) == (None, None, True)
    assert act(client, ann, for_bob["id"], "done")["next"]["person"] is None
    # What is done stays in the history of both.
    assert titles(client, bob, view="closed") == ["Done"]


def test_what_a_member_was_given_goes_back_when_they_ask_to_delete_their_account(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    for_bob = add(client, ann, "For Bob", person_id=str(bob.user.id), repeat={"unit": "day"})
    act(client, bob, for_bob["id"], "accept")
    waits = add(client, ann, "Waits", person_id=str(bob.user.id))
    add(client, bob, "For Ann", person_id=str(ann.user.id))
    add(client, bob, "Own")
    answer = client.post(
        "/api/v1/auth/me/deletion",
        json={"confirm_email": bob.user.email},
        headers=bob.headers,
    )
    assert answer.status_code == 200, answer.text

    # Ann has both again at once, and nobody is said to have declined.
    assert titles(client, ann, whose="given") == []
    for one in (for_bob, waits):
        back = client.get(f"{ERRANDS}/{one['id']}", headers=ann.headers).json()
        assert (back["person"], back["declined_by"], back["can_close"]) == (None, None, True)
    # The next one of the series is hers as well.
    assert act(client, ann, for_bob["id"], "done")["next"]["person"] is None
    # What Bob gave stays with her: his account can still come back.
    assert titles(client, ann, whose="asked") == ["For Ann"]
    # Nothing new can be given to him meanwhile, though they are still friends.
    body = {"title": "New", "person_id": str(bob.user.id)}
    answer = client.post(ERRANDS, json=body, headers=ann.headers)
    assert code_of(answer) == (400, "errand_person_invalid")
    answer = client.patch(
        f"{ERRANDS}/{waits['id']}", json={"person_id": str(bob.user.id)}, headers=ann.headers
    )
    assert code_of(answer) == (400, "errand_person_invalid")


def part(client: TestClient, one: SignedInUser, other: SignedInUser) -> None:
    answer = client.delete(f"/api/v1/friends/{other.user.id}", headers=one.headers)
    assert answer.status_code == 204, answer.text


def given_series(client: TestClient, owner: SignedInUser, friend: SignedInUser) -> tuple[Any, Any]:
    """A daily errand of the owner the friend has done once, and the next one, theirs as well."""
    first = add(
        client,
        owner,
        "Bins",
        date="2026-12-25",
        notes="Behind the house",
        person_id=str(friend.user.id),
        repeat={"unit": "day"},
        steps=["Paper"],
    )
    act(client, friend, first["id"], "accept")
    return first, act(client, friend, first["id"], "done")["next"]


@pytest.mark.parametrize("how", ["part", "decline", "taken back", "given to another", "leaving"])
def test_a_former_friend_cannot_take_back_what_they_did(
    client: TestClient,
    ann: SignedInUser,
    bob: SignedInUser,
    eve: SignedInUser,
    friends: None,
    how: str,
) -> None:
    """The next errand is Ann's again: it must not go away because Bob undoes an old one."""
    first, following = given_series(client, ann, bob)
    alone = add(client, ann, "Alone", person_id=str(bob.user.id))
    act(client, bob, alone["id"], "done")
    if how == "part":
        part(client, ann, bob)
    elif how == "decline":
        act(client, bob, following["id"], "decline")
    elif how == "taken back":
        change(client, ann, following["id"], person_id=None, for_series=True)
    elif how == "given to another":
        for one, other in ((ann, eve), (eve, ann)):
            client.put(f"/api/v1/friends/{other.user.id}", headers=one.headers)
        change(client, ann, following["id"], person_id=str(eve.user.id), for_series=True)
    else:
        body = {"confirm_email": bob.user.email}
        client.post("/api/v1/auth/me/deletion", json=body, headers=bob.headers)
    change(client, ann, following["id"], title="Therapy", notes="Private", for_series=True)
    path = f"{ERRANDS}/{following['id']}"
    before = client.get(path, headers=ann.headers).json()

    if how != "leaving":
        answer = client.post(f"{ERRANDS}/{first['id']}/reopen", headers=bob.headers)
        assert code_of(answer) == (409, "errand_not_reopenable")
        # Nothing of what was his is open to him any more.
        step = before["steps"][0]["id"]
        requests: list[tuple[str, str, Any]] = [
            ("GET", path, None),
            ("PATCH", path, {"title": "Mine"}),
            ("DELETE", path, None),
            ("PUT", f"{path}/steps/{step}", {"done": True}),
            *(("POST", f"{path}/{what}", None) for what in ("done", "skip", "accept", "decline")),
        ]
        for method, url, body in requests:
            answer = client.request(method, url, json=body, headers=bob.headers)
            assert code_of(answer) == (404, "errand_not_found")
        answer = client.post(f"{ERRANDS}/{alone['id']}/reopen", headers=bob.headers)
        assert answer.status_code == (409 if how == "part" else 200)
        reminded = client.get("/api/v1/reminders/today", headers=bob.headers).text
        assert "Therapy" not in reminded and "Bins" not in reminded
    assert client.get(path, headers=ann.headers).json() == before


def test_a_friend_takes_back_what_is_still_theirs(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    first, following = given_series(client, ann, bob)
    assert act(client, bob, first["id"], "reopen")["status"] == "open"
    answer = client.get(f"{ERRANDS}/{following['id']}", headers=ann.headers)
    assert code_of(answer) == (404, "errand_not_found")


@pytest.mark.parametrize("what", ["done", "skip"])
def test_the_next_errand_is_not_shown_to_whoever_had_only_this_one(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None, what: str
) -> None:
    made = add(client, ann, "Therapy", date="2026-12-25", notes="Private", repeat={"unit": "day"})
    # Only this time, and under another name.
    change(client, ann, made["id"], title="Parcel", notes="", person_id=str(bob.user.id))
    assert act(client, bob, made["id"], what)["next"] is None
    assert titles(client, ann) == ["Therapy"]


def test_a_closed_errand_does_not_tell_how_the_series_goes_on(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    first, following = given_series(client, ann, bob)
    path = f"{ERRANDS}/{first['id']}"
    assert client.get(f"{ERRANDS}/{following['id']}", headers=bob.headers).json()["next_dates"]
    part(client, ann, bob)
    rule = {"unit": "week", "weekdays": [2], "until": "2027-03-01"}
    change(client, ann, following["id"], repeat=rule)
    for one in (
        client.get(path, headers=bob.headers).json(),
        *get(client, bob, "errands", view="closed")["items"],
    ):
        assert (one["title"], one["repeat"], one.get("next_dates", [])) == ("Bins", None, [])
    seen = client.get(path, headers=ann.headers).json()
    assert (seen["repeat"]["unit"], bool(seen["next_dates"])) == ("week", True)


def test_declining_one_errand_leaves_the_series_with_its_friend(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, eve: SignedInUser, friends: None
) -> None:
    for one, other in ((ann, eve), (eve, ann)):
        client.put(f"/api/v1/friends/{other.user.id}", headers=one.headers)
    for_eve = add(
        client, ann, "Bins", date="2026-12-25", person_id=str(eve.user.id), repeat={"unit": "day"}
    )
    # Eve is away, Bob is asked for this one only.
    change(client, ann, for_eve["id"], person_id=str(bob.user.id))
    act(client, bob, for_eve["id"], "decline")
    following = act(client, ann, for_eve["id"], "done")["next"]
    assert following["person"]["display_name"] == "Eve"


@pytest.mark.parametrize("how", ["part", "leaving"])
def test_a_series_forgets_a_friend_also_when_this_errand_is_not_theirs(
    client: TestClient,
    ann: SignedInUser,
    bob: SignedInUser,
    friends: None,
    db_session: Session,
    how: str,
) -> None:
    _, following = given_series(client, ann, bob)
    # This time Ann does it herself; the next one would be his again.
    change(client, ann, following["id"], person_id=None)
    series = db_session.scalars(select(ErrandSeries)).one()
    assert series.content["person_id"] == str(bob.user.id)
    if how == "part":
        part(client, bob, ann)
    else:
        body = {"confirm_email": bob.user.email}
        client.post("/api/v1/auth/me/deletion", json=body, headers=bob.headers)
    db_session.refresh(series)
    assert "person_id" not in series.content
    assert act(client, ann, following["id"], "done")["next"]["person"] is None


def test_the_days_of_a_series_are_those_of_its_owner(
    client: TestClient, sign_in: Callable[..., SignedInUser], clock: Clock
) -> None:
    ann = sign_in("honolulu@example.test", "Ann", timezone="Pacific/Honolulu")
    bob = sign_in("auckland@example.test", "Bob", timezone="Pacific/Auckland")
    for one, other in ((ann, bob), (bob, ann)):
        client.put(f"/api/v1/friends/{other.user.id}", headers=one.headers)
    # 18:00 on the 24th for Ann, 17:00 on the 25th for Bob.
    bob_id = str(bob.user.id)
    daily = add(client, ann, "Bins", date="2026-12-24", person_id=bob_id, repeat={"unit": "day"})
    flowers = add(
        client,
        ann,
        "Flowers",
        date="2026-12-24",
        person_id=bob_id,
        repeat={"unit": "after_done", "every": 5},
    )
    get(client, bob, "errands", whose="asked")
    answer = client.get(f"{ERRANDS}/{daily['id']}", headers=ann.headers)
    assert answer.json()["status"] == "open"
    assert act(client, bob, flowers["id"], "done")["next"]["date"] == "2026-12-29"
    # Her day is over: now it is missed, also when Bob looks first.
    clock.day("2026-12-25", hour=11)
    get(client, bob, "errands", whose="asked")
    answer = client.get(f"{ERRANDS}/{daily['id']}", headers=ann.headers)
    assert answer.json()["status"] == "missed"


def test_what_belongs_to_another_member_cannot_be_put_into_an_errand(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, eve: SignedInUser, friends: None
) -> None:
    label = client.post(f"{API}/labels", json={"name": "Home"}, headers=ann.headers).json()["id"]
    secret = add(client, ann, "Secret", steps=["Hidden"], label_ids=[label])
    hidden = client.get(f"{ERRANDS}/{secret['id']}", headers=ann.headers).json()["steps"][0]
    for_bob = add(client, ann, "For Bob", person_id=str(bob.user.id), label_ids=[label])

    # A friend of Bob is not a friend of Ann.
    for one, other in ((bob, eve), (eve, bob)):
        client.put(f"/api/v1/friends/{other.user.id}", headers=one.headers)
    answer = client.get(f"{ERRANDS}/{for_bob['id']}", headers=eve.headers)
    assert code_of(answer) == (404, "errand_not_found")

    # Bob has one errand of Ann: neither her labels nor the steps of her others.
    for seen in (
        client.get(f"{ERRANDS}/{for_bob['id']}", headers=bob.headers).json(),
        act(client, bob, for_bob["id"], "accept"),
    ):
        assert seen["labels"] == []
    assert get(client, bob, "errands", label_id=label)["total"] == 0
    answer = client.put(
        f"{ERRANDS}/{for_bob['id']}/steps/{hidden['id']}", json={"done": True}, headers=bob.headers
    )
    assert code_of(answer) == (404, "errand_not_found")
    assert act(client, bob, for_bob["id"], "done")["errand"]["labels"] == []

    # Eve writes into her own, with what is Ann's.
    own = add(client, eve, "Own")
    content = {"title": "T", "label_ids": [label]}
    mine = client.post(
        f"{API}/templates", json={"name": "T", "content": {"title": "T"}}, headers=eve.headers
    ).json()["id"]
    refused = (404, "errand_label_not_found")
    stranger = (400, "errand_person_invalid")
    ann_id = str(ann.user.id)
    for method, url, body, expected in (
        ("PATCH", f"{ERRANDS}/{own['id']}", {"label_ids": [label]}, refused),
        ("PATCH", f"{ERRANDS}/{own['id']}", {"person_id": ann_id}, stranger),
        ("POST", f"{API}/templates", {"name": "T2", "content": content}, refused),
        ("PUT", f"{API}/templates/{mine}", {"name": "T", "content": content}, refused),
        ("POST", f"{ERRANDS}/batch", {"errands": [{"title": "B", "label_ids": [label]}]}, refused),
        ("POST", f"{ERRANDS}/batch", {"errands": [{"title": "B", "person_id": ann_id}]}, stranger),
        (
            "POST",
            f"{ERRANDS}/batch",
            {"errands": [{"title": "B", "id": secret["id"]}]},
            (404, "errand_not_found"),
        ),
        (
            "POST",
            f"{ERRANDS}?dry_run=true",
            {"title": "B", "id": secret["id"]},
            (404, "errand_not_found"),
        ),
    ):
        answer = client.request(method, url, json=body, headers=eve.headers)
        assert code_of(answer) == expected, (method, url, body)
    # A step of another errand is only a new line of hers.
    steps = [{"id": hidden["id"], "text": "Changed"}]
    assert change(client, eve, own["id"], steps=steps)["steps"][0]["id"] != hidden["id"]
    seen = client.get(f"{ERRANDS}/{secret['id']}", headers=ann.headers).json()
    assert (seen["title"], seen["steps"]) == ("Secret", [hidden])
    # An assistant hears nothing of Ann either.
    request = client.get(f"{ERRANDS}/assistant-request", headers=eve.headers).text
    assert "Home" not in request and "Ann" not in request
    written = {"title": "A", "person": "Ann", "labels": ["Home"]}
    text = json.dumps({"format": "lifebase.errands", "version": 1, "errands": [written]})
    (found,) = check(client, eve, text)["errands"]
    assert label not in str(found) and ann_id not in str(found)


# --- Labels and templates ---


def test_labels(client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None) -> None:
    def make(user: SignedInUser, **body: Any) -> Any:
        return client.post(f"{API}/labels", json=body, headers=user.headers)

    kitchen = make(ann, name="Küche", icon="home").json()
    car = make(ann, name="Car").json()
    assert (kitchen["icon"], car["icon"]) == ("home", "tag")
    # Letter case does not make another name, outside of ASCII either.
    assert code_of(make(ann, name="KÜCHE")) == (409, "errand_label_exists")
    assert make(bob, name="küche").status_code == 201

    made = add(
        client, ann, "Shop", person_id=str(bob.user.id), label_ids=[kitchen["id"], car["id"]]
    )
    assert [one["name"] for one in made["labels"]] == ["Car", "Küche"]
    # The labels are Ann's: Bob does not see them.
    assert get(client, bob, "errands", whose="asked")["items"][0]["labels"] == []
    act(client, bob, made["id"], "accept")
    assert titles(client, bob, unlabelled=True) == ["Shop"]
    assert (titles(client, ann, unlabelled=True), get(client, ann, "home")["unlabelled"]) == ([], 0)
    change(client, ann, made["id"], label_ids=[car["id"]])
    assert titles(client, ann, label_id=car["id"]) == ["Shop"]
    assert titles(client, ann, label_id=kitchen["id"]) == []

    path = f"{API}/labels/{car['id']}"
    renamed = client.patch(path, json={"name": "Auto", "icon": "car"}, headers=ann.headers)
    assert (renamed.json()["name"], renamed.json()["open_count"]) == ("Auto", 1)
    answer = client.patch(path, json={"name": "küche"}, headers=ann.headers)
    assert code_of(answer) == (409, "errand_label_exists")
    answer = client.patch(path, json={"name": None}, headers=ann.headers)
    assert code_of(answer) == (422, "validation_error")
    assert client.delete(path, headers=ann.headers).status_code == 204
    assert get(client, ann, "labels")["total"] == 1
    assert get(client, ann, "home")["unlabelled"] == 1
    assert client.get(f"{ERRANDS}/{made['id']}", headers=ann.headers).json()["labels"] == []


def test_limits_of_labels_and_templates(
    client: TestClient, ann: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "max_errand_labels", 0)
    monkeypatch.setattr(get_settings(), "max_errand_templates", 0)
    answer = client.post(f"{API}/labels", json={"name": "A"}, headers=ann.headers)
    assert code_of(answer) == (409, "errand_label_limit_reached")
    body = {"name": "A", "content": {"title": "A"}}
    answer = client.post(f"{API}/templates", json=body, headers=ann.headers)
    assert code_of(answer) == (409, "errand_template_limit_reached")


def test_templates(client: TestClient, ann: SignedInUser) -> None:
    label = client.post(f"{API}/labels", json={"name": "Home"}, headers=ann.headers).json()
    content = {
        "title": "Clean the kitchen",
        "steps": ["Oven", "Floor"],
        "label_ids": [label["id"]],
        "importance": "low",
        "repeat": {"unit": "week", "weekdays": [6]},
    }
    body = {"name": "Kitchen", "content": content}
    made = client.post(f"{API}/templates", json=body, headers=ann.headers).json()
    assert made["content"]["steps"] == ["Oven", "Floor"]
    seen = get(client, ann, "templates")["items"][0]
    assert (seen["name"], seen["content"]["label_ids"]) == ("Kitchen", [label["id"]])
    assert seen["content"]["repeat"]["weekdays"] == [6]
    path = f"{API}/templates/{made['id']}"
    body["name"] = "Mine"
    assert client.put(path, json=body, headers=ann.headers).json()["name"] == "Mine"
    content["label_ids"] = [str(uuid.uuid4())]
    answer = client.put(path, json=body, headers=ann.headers)
    assert code_of(answer) == (404, "errand_label_not_found")
    assert client.delete(path, headers=ann.headers).status_code == 204


# --- An assistant ---


def check(client: TestClient, user: SignedInUser, text: str) -> Any:
    answer = client.post(f"{ERRANDS}/check", json={"text": text}, headers=user.headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


ANSWER = """Saturday is 26 December. Here you are:
```json
{"format": "lifebase.errands", "version": 1, "errands": [
  {"title": " Take mum  to the doctor ", "date": "2026-12-26", "time": "9:05", "person": "bob",
   "importance": "High", "labels": ["home", "Trips"], "steps": ["Papers", "", 5]},
  {"title": "Meters", "date": "20.01.2027", "deadline": true,
   "repeat": {"unit": "month", "month_day": 20, "note": "every month"}},
  {"title": "Broken", "date": "Saturday", "time": "10:00", "person": "Carol",
   "repeat": {"unit": "sometimes"}, "importance": "urgent"}
]}
```"""


def test_an_answer_of_an_assistant(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    label = client.post(f"{API}/labels", json={"name": "Home"}, headers=ann.headers).json()
    text = get(client, ann, "errands/assistant-request")["text"]
    assert "2026-12-25 (5/7)" in text
    assert "`Home`" in text and "`Bob`" in text and "{{" not in text

    read = check(client, ann, ANSWER)
    assert read["problem"] is None
    mum, meters, broken = read["errands"]
    assert (mum["errand"]["title"], mum["errand"]["time"]) == ("Take mum to the doctor", "09:05")
    assert mum["errand"]["person_id"] == str(bob.user.id)
    assert mum["errand"]["importance"] == "high"
    assert (mum["errand"]["label_ids"], mum["unknown_labels"]) == ([label["id"]], ["Trips"])
    assert (mum["errand"]["steps"], mum["problems"]) == (["Papers", "5"], [])
    assert (meters["errand"]["date"], meters["errand"]["deadline"]) == ("2027-01-20", True)
    assert meters["errand"]["repeat"]["month_day"] == 20
    assert broken["problems"] == ["date", "repeat", "person"]
    assert (broken["errand"]["date"], broken["errand"]["time"]) == (None, None)
    assert (broken["errand"]["person_id"], broken["errand"]["importance"]) == (None, "normal")

    # Nothing was stored; adding what was looked through is all or nothing.
    assert get(client, ann, "home")["empty"] is True
    bad = [mum["errand"], meters["errand"] | {"label_ids": [str(uuid.uuid4())]}]
    answer = client.post(f"{ERRANDS}/batch", json={"errands": bad}, headers=ann.headers)
    assert code_of(answer) == (404, "errand_label_not_found")
    assert get(client, ann, "home")["empty"] is True
    good = [one["errand"] for one in read["errands"]]
    answer = client.post(f"{ERRANDS}/batch", json={"errands": good}, headers=ann.headers)
    assert (answer.status_code, answer.json()) == (201, {"added": 3})
    assert {one["origin"] for one in get(client, ann, "errands")["items"]} == {"assistant"}


def test_hours_in_an_answer(client: TestClient, ann: SignedInUser) -> None:
    day = {"date": "2026-12-25", "time": "10:00", "busy": True}
    answer = {
        "errands": [
            {"title": "Work", "end": "19:00", **day},
            # Before it starts, without a start, and "by" a time: no end to speak of.
            {"title": "Back", **day, "end": "9:00"},
            {"title": "Loose", "date": "2026-12-25", "end": "19:00", "busy": True},
            {"title": "Due", **day, "end": "19:00", "deadline": True},
            {"title": "Odd", **day, "end": "late"},
        ]
    }
    found = check(client, ann, json.dumps(answer))["errands"]
    hours = [(one["errand"]["end"], one["errand"]["busy"]) for one in found]
    assert hours == [("19:00", True)] + [(None, False)] * 4
    assert [one["problems"] for one in found] == [[], [], [], [], ["time"]]


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("I could not do it", "no_json"),
        ('{"errands": []}', "empty"),
        ('{"receipts": [{"seller": "Shop"}]}', "foreign"),
        ('{"errands": [{"title": "Call"', "cut"),
        ('{"errands": [{"title": "Call" "date": 1}]}', "broken"),
        ('{"errands": [' + ",".join(['{"title": "A"}'] * 101) + "]}", "too_many"),
    ],
)
def test_an_answer_without_errands(
    client: TestClient, ann: SignedInUser, text: str, code: str
) -> None:
    read = check(client, ann, text)
    assert (read["errands"], read["problem"]["code"]) == ([], code)


def test_pieces_of_an_answer(client: TestClient, ann: SignedInUser) -> None:
    text = '[{"title": "Shop", "person": null, "time": "10:00"}] {"title": "Call"}'
    first, second = check(client, ann, text)["errands"]
    assert first["problems"] == ["date"]
    assert (second["errand"]["title"], second["problems"]) == ("Call", [])
    assert "- `person`" in get(client, ann, "errands/assistant-request")["text"]


# --- Reminders ---


def test_what_to_remind_of(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None, db_session: Session
) -> None:
    soon = add(client, ann, "Soon", date="2027-01-20", importance="high")
    some = add(client, ann, "Some day")
    add(client, ann, "Far", date="2027-03-01")
    for_bob = add(client, ann, "For Bob", date="2026-12-25", person_id=str(bob.user.id))
    act(client, ann, add(client, ann, "Done")["id"], "done")
    users = [db_session.get_one(User, one.user.id) for one in (ann, bob)]
    day = date(2026, 12, 25)
    assert {
        (one.ref, one.importance, one.due_on) for one in errands_to_do(db_session, users[0], day)
    } == {
        (f"errand:{soon['id']}", "high", date(2027, 1, 20)),
        (f"errand:{some['id']}", "normal", None),
    }
    # Bob is asked for an answer first and reminded of the errand once he has said yes.
    assert (errands_to_do(db_session, users[1], day), errands_to_answer(db_session, users[1])) == (
        [],
        1,
    )
    act(client, bob, for_bob["id"], "accept")
    assert [one.title for one in errands_to_do(db_session, users[1], day)] == ["For Bob"]
    assert errands_to_answer(db_session, users[1]) == 0


def test_a_series_reminds_on_its_new_day(
    client: TestClient, ann: SignedInUser, db_session: Session, clock: Clock
) -> None:
    made = add(client, ann, "Clean", date="2026-12-27", repeat={"unit": "week"})
    user = db_session.get_one(User, ann.user.id)
    # Nobody has opened the section since; the errand is still the old one.
    (one,) = errands_to_do(db_session, user, date(2027, 1, 12))
    assert (one.ref, one.due_on) == (f"errand:{made['id']}", date(2027, 1, 10))


def test_today_reminds_of_errands(
    client: TestClient, ann: SignedInUser, bob: SignedInUser, friends: None
) -> None:
    add(client, ann, "Meters", date="2026-12-26", importance="high")
    add(client, ann, "Tomorrow", date="2026-12-26")
    add(client, bob, "Cake", person_id=str(ann.user.id))
    answer = client.get("/api/v1/reminders/today", headers=ann.headers).json()
    # "Tomorrow" is of normal importance: its day has not come.
    assert {(one["kind"], one["title"], one["count"]) for one in answer["items"]} == {
        ("personal.errand", "Meters", None),
        ("personal.asked", None, 1),
    }
