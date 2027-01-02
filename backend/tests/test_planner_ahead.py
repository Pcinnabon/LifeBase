"""Errands that only take up their hours, and the next times of those that repeat, in the plan
of the day. The clock stands still; made-up data only."""

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Section
from app.services.friends import befriend
from app.services.profile import set_enabled_sections
from tests.conftest import SignedInUser
from tests.test_planner import CLOCKS
from tests.test_planner_errands import Person, errand_of

# A Friday.
TODAY = date(2026, 1, 9)
TOMORROW = TODAY + timedelta(days=1)
MONDAY = TODAY + timedelta(days=3)


@pytest.fixture(autouse=True)
def clock(monkeypatch: pytest.MonkeyPatch) -> Callable[[int, date], None]:
    """Nine in the morning; `clock(20, TOMORROW)` moves it."""

    def _set(hour: int, day: date = TODAY) -> None:
        now = datetime(day.year, day.month, day.day, hour, tzinfo=UTC)
        for module in CLOCKS:
            monkeypatch.setattr(module, "utc_now", lambda: now)

    _set(9)
    return _set


@pytest.fixture
def me(make_client: Callable[[], TestClient], user_a: SignedInUser, db_session: Session) -> Person:
    return Person(make_client(), user_a, db_session)


@pytest.fixture
def friend(
    make_client: Callable[[], TestClient],
    user_a: SignedInUser,
    user_b: SignedInUser,
    db_session: Session,
) -> Person:
    befriend(db_session, user_a.user.id, user_b.user)
    db_session.commit()
    return Person(make_client(), user_b, db_session)


@pytest.fixture
def eve(sign_in: Callable[..., SignedInUser]) -> SignedInUser:
    return sign_in("eve@example.test")


def titles_of(rows: Any) -> list[str]:
    return [row["title"] for row in rows]


def ahead(me: Person, day: Any) -> Any:
    return me.call("GET", f"plan/day?day={day}")["ahead"]


# ---- What only takes up its hours ----


WORK: dict[str, Any] = {
    "title": "Work",
    "date": str(TODAY),
    "time": "10:00",
    "end": "19:00",
    "busy": True,
    "repeat": {"unit": "week", "weekdays": [1, 2, 3, 4, 5]},
}


def test_an_end_is_the_length_of_the_item(me: Person) -> None:
    made = me.errand(date=str(TODAY), time="18:00", end="19:30")
    item = me.plan("Call", TODAY)
    assert (item["duration_min"], item["kind"]) == (90, "task")

    # Another length in the plan is another end there, and moving keeps it.
    me.item(item, "PATCH", body={"duration_min": 60, "start": "20:00"})
    errand = me.shown(made["id"])
    assert (errand["time"], errand["end"]) == ("20:00", "21:00")
    me.call("PATCH", f"personal/errands/{made['id']}", {"busy": True})
    assert me.plan("Call", TODAY)["kind"] == "work"
    # Without an hour it is an ordinary errand again.
    me.item(item, "PATCH", body={"start": None})
    errand = me.shown(made["id"])
    assert (errand["time"], errand["end"], errand["busy"]) == (None, None, False)
    assert me.plan("Call", TODAY)["kind"] == "task"


def test_an_older_client_says_that_it_is_work(me: Person) -> None:
    item = me.write("Meeting", day=str(TODAY), start="18:00", duration_min=45, kind="work")
    errand = me.shown(errand_of(item))
    assert (item["kind"], errand["end"], errand["busy"]) == ("work", "18:45", True)

    me.item(item, "PATCH", body={"kind": "task"})
    assert (me.plan("Meeting", TODAY)["kind"], me.shown(errand["id"])["busy"]) == ("task", False)
    me.item(item, "PATCH", body={"kind": "work"})
    assert me.shown(errand["id"])["busy"] is True
    # Without an hour there is nothing to take up.
    assert me.plan("Idea", TOMORROW) is None
    me.write("Idea", day=str(TOMORROW), kind="work")
    assert me.plan("Idea", TOMORROW)["kind"] == "task"


# ---- What repeats, on the days to come ----


def test_repeats_are_on_every_day_to_come(me: Person) -> None:
    made = me.errand(**WORK)
    assert me.plan("Work", TODAY)["kind"] == "work"
    assert ahead(me, TODAY) == []

    plan = me.call("GET", f"plan/day?day={MONDAY}")
    [one] = plan["ahead"]
    assert (one["title"], one["start"], one["duration_min"]) == ("Work", "10:00", 540)
    assert (one["day"], one["kind"]) == (str(MONDAY), "work")
    assert one["link"] == f"/personal/errands/{made['id']}"
    # It takes up its time, and is nothing that could be marked yet.
    assert [(gap["start"], gap["end"]) for gap in plan["gaps"]] == [
        ("08:00", "10:00"),
        ("19:00", "23:00"),
    ]
    assert (plan["timed"], plan["total"]) == ([], 0)
    unknown = me.client.get(f"/api/v1/plan/items/{one['id']}", headers=me.user.headers)
    assert unknown.status_code == 404
    me.write("Long", day=str(MONDAY), duration_min=200)
    draft = me.call("POST", f"plan/day/{MONDAY}/draft")
    assert [row["start"] for row in draft["placed"]] == ["19:15"]

    month = me.call("GET", f"plan/calendar?from={TODAY}&to={MONDAY + timedelta(days=6)}")
    days = [day["day"] for day in month["days"] if titles_of(day["ahead"]) == ["Work"]]
    assert days == [str(MONDAY + timedelta(days=index)) for index in range(5)]


def test_work_ends_by_itself(me: Person, clock: Callable[..., None]) -> None:
    made = me.errand(**WORK)
    clock(18)
    assert me.shown(made["id"])["status"] == "open"
    assert me.call("GET", "plan/day")["questions"] == []

    clock(20)
    plan = me.call("GET", "plan/day")
    assert (titles_of(plan["timed"]), plan["questions"]) == (["Work"], [])
    assert me.shown(made["id"])["status"] == "done"
    # Nobody did it: it is not among what is done.
    assert me.call("GET", "personal/errands?view=closed")["items"] == []
    assert me.call("GET", "personal/errands?view=done_today")["items"] == []
    [next_one] = me.call("GET", "personal/errands")["items"]
    assert (next_one["date"], next_one["time"], next_one["end"]) == (str(MONDAY), "10:00", "19:00")
    assert (next_one["busy"], next_one["late"]) == (True, False)
    assert ahead(me, MONDAY) == []
    assert titles_of(ahead(me, MONDAY + timedelta(days=1))) == ["Work"]

    # Nobody looked for a week and a half: the days between leave nothing behind.
    clock(20, MONDAY + timedelta(days=9))
    [next_one] = me.call("GET", "personal/errands")["items"]
    assert next_one["date"] == str(MONDAY + timedelta(days=10))


def test_repeats_follow_what_the_series_says(me: Person) -> None:
    until = TODAY + timedelta(days=4)
    made = me.errand(
        "Pills", date=str(TODAY), time="09:00", repeat={"unit": "day", "until": str(until)}
    )
    item = me.plan("Pills", TODAY)
    me.item(item, "PATCH", body={"duration_min": 5, "window": "morning"})
    [next_one] = ahead(me, TOMORROW)
    assert (next_one["kind"], next_one["duration_min"], next_one["window"]) == (
        "routine",
        5,
        "morning",
    )
    # Only this one is moved: the day it goes to has no second one, the next days do.
    me.item(item, "PATCH", body={"day": str(TOMORROW), "start": "11:00"})
    assert (ahead(me, TOMORROW), me.plan("Pills", TOMORROW)["start"]) == ([], "11:00")
    assert ahead(me, TODAY + timedelta(days=2))[0]["start"] == "09:00"
    assert titles_of(ahead(me, until)) == ["Pills"]
    assert ahead(me, until + timedelta(days=1)) == []
    # What is done so many days after the last time has no days to name.
    me.errand("Filter", date=str(TODAY), repeat={"unit": "after_done", "every": 1})
    assert titles_of(ahead(me, until)) == ["Pills"]
    me.call("PATCH", f"personal/errands/{made['id']}", {"repeat": None})
    assert ahead(me, until) == []


def test_a_deadline_repeats_without_an_hour(me: Person) -> None:
    me.errand("Rent", date=str(TODAY), time="18:00", deadline=True, repeat={"unit": "day"})
    [one] = ahead(me, TOMORROW)
    assert (one["start"], one["due_day"], one["due_time"]) == (None, str(TOMORROW), "18:00")


def test_repeats_are_shown_to_whoever_does_them(
    me: Person, friend: Person, db_session: Session
) -> None:
    daily = {"date": str(TODAY), "time": "09:00", "repeat": {"unit": "day"}}
    given = me.errand("Dog", person_id=str(friend.user.user.id), **daily)
    me.errand("Secret", **daily)

    # Asked, but not agreed yet.
    assert ahead(friend, TOMORROW) == []
    friend.act(given["id"], "accept")
    [one] = ahead(friend, TOMORROW)
    assert (one["title"], one["mine"]) == ("Dog", False)
    assert one["owner"]["user_id"] == str(me.user.user.id)
    assert titles_of(ahead(me, TOMORROW)) == ["Secret"]
    friend.act(given["id"], "decline")
    assert ahead(friend, TOMORROW) == []
    assert titles_of(ahead(me, TOMORROW)) == ["Dog", "Secret"]
    # Without the section the plan has nothing of it.
    set_enabled_sections(db_session, me.user.user, [Section.HEALTH])
    db_session.commit()
    assert ahead(me, TOMORROW) == []


def both(person: Person, day: date) -> list[str]:
    """What is ahead on a day, by the plan of the day and by the calendar alike."""
    month = person.call("GET", f"plan/calendar?from={day}&to={day}")
    [only] = month["days"]
    found = titles_of(ahead(person, day))
    assert titles_of(only["ahead"]) == found
    return found


def test_a_friend_who_had_it_once_knows_nothing_of_the_next_ones(
    me: Person, friend: Person, clock: Callable[..., None]
) -> None:
    therapy = me.errand(**(WORK | {"title": "Therapy", "notes": "Private"}))
    # Only this time, and under another name.
    once = {"title": "Parcel", "notes": "", "person_id": str(friend.user.user.id)}
    me.call("PATCH", f"personal/errands/{therapy['id']}", once)
    friend.act(therapy["id"], "accept")
    assert (both(friend, MONDAY), both(me, MONDAY)) == ([], ["Therapy"])

    # It is over by itself when the friend looks: the next one is not theirs to see.
    clock(20)
    assert friend.call("GET", "plan/day")["ahead"] == []
    assert friend.call("GET", "personal/errands")["items"] == []
    assert titles_of(me.call("GET", "personal/errands")["items"]) == ["Therapy"]
    assert friend.shown(therapy["id"])["title"] == "Parcel"


@pytest.mark.parametrize("how", ["part", "taken back", "given to another", "stranger"])
def test_the_next_ones_are_seen_only_while_they_are_theirs(
    me: Person,
    friend: Person,
    eve: SignedInUser,
    db_session: Session,
    how: str,
) -> None:
    given = me.errand(**(WORK | {"title": "Dog"}), person_id=str(friend.user.user.id))
    friend.act(given["id"], "accept")
    assert (both(friend, MONDAY), both(me, MONDAY)) == (["Dog"], [])
    stranger = Person(friend.client, eve, db_session)
    assert both(stranger, MONDAY) == []

    if how == "part":
        me.call("DELETE", f"friends/{friend.user.user.id}")
    elif how != "stranger":
        befriend(db_session, me.user.user.id, eve.user)
        db_session.commit()
        person_id = None if how == "taken back" else str(eve.user.id)
        body = {"person_id": person_id, "for_series": True}
        me.call("PATCH", f"personal/errands/{given['id']}", body)
    theirs = ["Dog"] if how == "stranger" else []
    mine = ["Dog"] if how in ("part", "taken back") else []
    assert (both(friend, MONDAY), both(me, MONDAY)) == (theirs, mine)
    assert both(stranger, MONDAY) == []


def test_what_is_over_by_itself_is_not_taken_back(
    me: Person, friend: Person, clock: Callable[..., None]
) -> None:
    given = me.errand(**WORK, person_id=str(friend.user.user.id))
    friend.act(given["id"], "accept")
    item = friend.plan("Work", TODAY)
    clock(20)
    [following] = me.call("GET", "personal/errands")["items"]
    me.call("PATCH", f"personal/errands/{following['id']}", {"title": "Only this Monday"})
    for path in (f"personal/errands/{given['id']}/reopen", f"plan/items/{item['id']}/reopen"):
        answer = friend.client.post(f"/api/v1/{path}", headers=friend.user.headers)
        assert answer.status_code == 409
        assert answer.json()["error"]["code"] == "errand_not_reopenable"
    assert me.shown(following["id"])["title"] == "Only this Monday"


def test_a_friend_who_never_agreed_has_nothing_left_of_it(
    me: Person, friend: Person, clock: Callable[..., None]
) -> None:
    given = me.errand(**WORK, person_id=str(friend.user.user.id))
    assert friend.shown(given["id"])["title"] == "Work"
    clock(20)
    assert len(me.call("GET", "personal/errands")["items"]) == 1
    assert me.shown(given["id"])["status"] == "done"
    answer = friend.client.get(
        f"/api/v1/personal/errands/{given['id']}", headers=friend.user.headers
    )
    assert answer.status_code == 404


def test_what_is_due_by_an_hour_does_not_take_it_up(me: Person) -> None:
    made = me.errand(date=str(TODAY), time="18:00", deadline=True)
    me.item(me.plan("Call", TODAY), "PATCH", body={"kind": "work", "duration_min": 60})
    errand = me.shown(made["id"])
    assert (errand["deadline"], errand["end"], errand["busy"]) == (True, None, False)
    item = me.plan("Call", TODAY)
    assert (item["kind"], item["duration_min"]) == ("task", 60)
