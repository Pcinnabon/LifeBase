"""Errands in the plan of the day: one record, two places to see and to mark it. Made-up
data only."""

from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event
from sqlalchemy.orm import Session

from app.models import Errand, PlanItem, Section
from app.services.friends import befriend
from app.services.planner.errands import ERRANDS
from app.services.profile import set_enabled_sections
from tests.conftest import SignedInUser
from tests.test_planner_section_items import TODAY, TOMORROW, Member

YESTERDAY = TODAY - timedelta(days=1)


class Person(Member):
    """A member with errands."""

    def errand(self, title: str = "Call", **values: Any) -> Any:
        return self.call("POST", "personal/errands", {"title": title, **values})

    def shown(self, errand_id: str) -> Any:
        return self.call("GET", f"personal/errands/{errand_id}")

    def act(self, errand_id: str, what: str, body: Any = None) -> Any:
        return self.call("POST", f"personal/errands/{errand_id}/{what}", body)

    def plan(self, title: str, day: Any = TODAY) -> Any:
        """The item of a day by its name, with an hour or without."""
        plan = self.call("GET", f"plan/day?day={day}")
        found = [one for one in [*plan["timed"], *plan["untimed"]] if one["title"] == title]
        return found[0] if found else None

    def write(self, title: str = "Call", **values: Any) -> Any:
        return self.call("POST", "plan/items", {"title": title, **values})

    def item(self, item: Any, method: str = "GET", what: str = "", body: Any = None) -> Any:
        return self.call(method, f"plan/items/{item['id']}{what}", body)


def errand_of(item: Any) -> str:
    return str(item["source_ref"]).removeprefix("errand:")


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


def test_an_errand_stands_on_its_day(me: Person) -> None:
    made = me.errand(date=str(TODAY), time="18:30", notes="About the car", importance="high")
    me.errand("Wardrobe")

    item = me.plan("Call")

    assert (item["start"], item["note"], item["importance"]) == ("18:30", "About the car", "high")
    assert (item["source_section"], item["kind"], item["editable"]) == ("personal", "task", True)
    assert item["link"] == f"/personal/errands/{made['id']}"
    assert list(me.someday()) == ["Wardrobe"]
    # What changes in the section changes here, the day included.
    me.call(
        "PATCH",
        f"personal/errands/{made['id']}",
        {"title": "Write", "date": str(TOMORROW), "time": None},
    )
    assert me.plan("Call") is None
    moved = me.plan("Write", TOMORROW)
    assert (moved["id"], moved["start"]) == (item["id"], None)
    me.call("DELETE", f"personal/errands/{made['id']}")
    assert me.plan("Write", TOMORROW) is None


def test_what_is_written_in_the_plan_is_an_errand(me: Person) -> None:
    item = me.write(day=str(TODAY), start="18:30", duration_min=45, window="evening", place="city")
    errand = me.shown(errand_of(item))
    assert (errand["title"], errand["date"], errand["time"]) == ("Call", str(TODAY), "18:30")

    me.item(item, "PATCH", body={"title": "Write", "importance": "high", "day": str(TOMORROW)})
    errand = me.shown(errand["id"])
    assert (errand["title"], errand["importance"]) == ("Write", "high")
    assert (errand["date"], errand["time"]) == (str(TOMORROW), "18:30")
    me.item(item, "POST", "/postpone", {"to": "someday"})
    assert me.shown(errand["id"])["date"] is None
    # What only the plan knows stays.
    kept = me.someday()["Write"]
    assert (kept["duration_min"], kept["window"], kept["place"]) == (45, "evening", "city")

    me.item(item, "DELETE")
    assert me.call("GET", "personal/errands")["items"] == []


def test_done_and_back_from_both_sides(me: Person) -> None:
    made = me.errand(date=str(TODAY))
    item = me.plan("Call")

    me.item(item, "POST", "/done")
    assert me.shown(made["id"])["status"] == "done"
    me.act(made["id"], "reopen")
    assert me.plan("Call")["status"] == "planned"
    me.act(made["id"], "done")
    assert me.plan("Call")["status"] == "done"
    me.item(item, "POST", "/reopen")
    assert me.shown(made["id"])["status"] == "open"
    me.item(item, "POST", "/skip")
    assert me.shown(made["id"])["status"] == "skipped"
    me.item(item, "POST", "/reopen")
    assert me.shown(made["id"])["status"] == "open"


def test_the_last_day_and_the_day_of_the_plan(me: Person) -> None:
    due = TODAY + timedelta(days=5)
    made = me.errand(date=str(due), deadline=True)
    # It waits among the ones without a day.
    item = me.someday()["Call"]
    assert (item["day"], item["due_day"]) == (None, str(due))

    me.item(item, "PATCH", body={"day": str(TOMORROW), "start": "10:00"})
    assert me.plan("Call", TOMORROW)["start"] == "10:00"
    errand = me.shown(made["id"])
    assert (errand["date"], errand["deadline"]) == (str(due), True)

    # Without the last day the errand has the day it stands on.
    me.item(item, "PATCH", body={"due_day": None})
    errand = me.shown(made["id"])
    assert (errand["date"], errand["time"]) == (str(TOMORROW), "10:00")
    assert errand["deadline"] is False
    me.item(item, "PATCH", body={"due_day": str(due)})
    again = me.plan("Call", TOMORROW)
    assert (again["start"], again["due_day"]) == ("10:00", str(due))

    today = me.errand("Rent", date=str(TODAY), deadline=True)
    assert me.plan("Rent")["due_day"] == today["date"]
    written = me.write("Form", day=str(TODAY), start="09:00", due_day=str(due))
    assert (written["day"], written["due_day"]) == (str(TODAY), str(due))


def test_the_hour_of_the_last_day(me: Person) -> None:
    due = TODAY + timedelta(days=5)
    made = me.errand(date=str(due), time="18:00", deadline=True)
    item = me.someday()["Call"]
    assert (item["start"], item["due_day"], item["due_time"]) == (None, str(due), "18:00")

    # A day of the plan does not touch it, and neither does another last day.
    me.item(item, "PATCH", body={"day": str(TOMORROW), "start": "10:00"})
    assert me.plan("Call", TOMORROW)["due_time"] == "18:00"
    me.item(item, "PATCH", body={"due_day": str(due + timedelta(days=1))})
    errand = me.shown(made["id"])
    assert (errand["date"], errand["time"]) == (str(due + timedelta(days=1)), "18:00")
    # Without a last day there is no hour of it either.
    me.item(item, "PATCH", body={"due_day": None})
    assert me.plan("Call", TOMORROW)["due_time"] is None


def test_the_checklist_of_an_errand(me: Person, friend: Person) -> None:
    made = me.errand(date=str(TODAY), steps=["Tickets", "Passport"])
    me.errand("Plain", date=str(TODAY))

    def ticked(person: Person, title: str = "Call") -> tuple[int, int]:
        item = person.plan(title)
        return item["checklist_done"], item["checklist_total"]

    assert (ticked(me), ticked(me, "Plain")) == ((0, 2), (0, 0))
    first = me.shown(made["id"])["steps"][0]["id"]
    me.call("PUT", f"personal/errands/{made['id']}/steps/{first}", {"done": True})
    assert ticked(me) == (1, 2)
    # Whoever does the errand sees the list too.
    me.item(me.plan("Call"), "PATCH", body={"assignee_id": str(friend.user.user.id)})
    assert ticked(friend) == (1, 2)


def test_steps_move_in_the_section_too(me: Person) -> None:
    dinner = me.write("Dinner", day=str(TODAY), start="19:00")
    step = me.write("Buy cream", parent_id=dinner["id"])
    me.item(dinner, "PATCH", body={"day": str(TOMORROW), "start": "19:00"})
    # Read again, so that the section has its say.
    assert me.plan("Buy cream") is None
    assert me.plan("Buy cream", TOMORROW)["id"] == step["id"]
    assert me.shown(errand_of(step))["date"] == str(TOMORROW)


def test_many_errands_come_in_at_once(me: Person) -> None:
    for index in range(30):
        me.errand(f"Errand {index}", date=str(TODAY))
    asked: list[str] = []

    def note(_c: Any, _cursor: Any, statement: str, *_rest: Any) -> None:
        asked.append(statement)

    event.listen(Engine, "before_cursor_execute", note)
    try:
        plan = me.call("GET", "plan/day")
    finally:
        event.remove(Engine, "before_cursor_execute", note)
    assert plan["total"] == 30
    assert len([one for one in asked if one.startswith("INSERT INTO plan_items")]) == 1


def test_the_next_one_of_a_series(me: Person) -> None:
    made = me.errand("Flowers", date=str(TODAY), repeat={"unit": "day"})
    item = me.plan("Flowers")
    assert item["kind"] == "routine"
    me.item(item, "PATCH", body={"duration_min": 10, "place": "home"})

    me.item(item, "POST", "/done")

    following = me.plan("Flowers", TOMORROW)
    assert (following["duration_min"], following["place"]) == (10, "home")
    me.item(item, "POST", "/reopen")
    assert me.plan("Flowers", TOMORROW) is None
    assert me.plan("Flowers")["status"] == "planned"
    # Off the plan, not out of the section: the series goes on.
    me.item(item, "DELETE")
    assert me.plan("Flowers") is None
    assert me.shown(made["id"])["status"] == "open"


def test_a_missed_day_of_a_series_asks_nothing(me: Person) -> None:
    me.errand("Flowers", date=str(YESTERDAY), repeat={"unit": "day"})
    me.errand("Parcel", date=str(YESTERDAY))

    plan = me.call("GET", "plan/day")

    assert [one["title"] for one in plan["questions"]] == ["Parcel"]
    assert me.plan("Flowers")["status"] == "planned"


def test_a_friend_takes_it_or_not(me: Person, friend: Person) -> None:
    made = me.errand(date=str(TODAY), person_id=str(friend.user.user.id))
    # At once in the plan of the friend, though their section is off.
    theirs = friend.plan("Call")
    assert (theirs["mine"], theirs["handover"]) == (False, "given")
    assert [one["title"] for one in me.call("GET", "plan/day")["handed"]] == ["Call"]

    friend.item(theirs, "POST", "/answer", {"take": True})
    assert me.shown(made["id"])["accepted"] is True
    friend.item(theirs, "POST", "/answer", {"take": False, "note": "Away"})
    assert me.shown(made["id"])["declined_by"]["id"] == str(friend.user.user.id)
    back = me.plan("Call")
    assert (back["handover"], back["handover_note"]) == ("declined", "Away")
    assert friend.plan("Call") is None

    # Given from the plan, answered in the section.
    me.item(back, "PATCH", body={"assignee_id": str(friend.user.user.id)})
    friend.act(made["id"], "accept")
    assert friend.plan("Call")["handover"] == "taken"
    assert me.item(back)["assignee"]["user_id"] == str(friend.user.user.id)
    # Whoever has it marks it.
    refused = me.client.post(f"/api/v1/plan/items/{back['id']}/done", headers=me.user.headers)
    assert (refused.status_code, refused.json()["error"]["code"]) == (403, "errand_not_allowed")
    friend.item(theirs, "POST", "/done")
    assert me.shown(made["id"])["closed_by"]["id"] == str(friend.user.user.id)
    me.call("DELETE", f"personal/errands/{made['id']}")
    assert friend.plan("Call") is None


def test_taken_back_leaves_the_friends_plan(me: Person, friend: Person) -> None:
    made = me.errand(date=str(TODAY), person_id=str(friend.user.user.id))
    assert friend.plan("Call")
    me.call("PATCH", f"personal/errands/{made['id']}", {"person_id": None})
    assert friend.plan("Call") is None
    assert me.plan("Call")["handover"] is None


def test_an_item_asked_for_by_itself_is_as_its_errand(me: Person, friend: Person) -> None:
    made = me.errand(date=str(TODAY), person_id=str(friend.user.user.id))
    item = friend.plan("Call")
    address = f"/api/v1/plan/items/{item['id']}"

    def ask(person: Person, method: str = "GET", what: str = "") -> tuple[int, str]:
        answer = person.client.request(method, address + what, headers=person.user.headers)
        body = answer.json()
        return answer.status_code, body["error"]["code"] if "error" in body else body["title"]

    # Nobody opens the plan in between: taken back, given again, deleted.
    me.call("PATCH", f"personal/errands/{made['id']}", {"person_id": None, "title": "Secret"})
    assert ask(friend) == ask(friend, "POST", "/done") == (404, "plan_item_not_found")
    assert ask(me) == (200, "Secret")
    me.item(item, "PATCH", body={"assignee_id": str(friend.user.user.id)})
    assert me.shown(made["id"])["person"]["id"] == str(friend.user.user.id)
    me.call("DELETE", f"personal/errands/{made['id']}")
    for person in (me, friend):
        assert ask(person) == ask(person, "POST", "/done") == (404, "plan_item_not_found")


def test_what_a_former_friend_did_is_not_shown_to_them(me: Person, friend: Person) -> None:
    dinner = me.write("Dinner", day=str(TODAY), start="19:00")
    body = {"parent_id": dinner["id"], "assignee_id": str(friend.user.user.id)}
    step = me.write("Buy cream", due_before_min=60, **body)
    assert friend.item(step, "POST", "/done")["item"]["status"] == "done"
    # Done, it does not tell where dinner moves.
    me.item(dinner, "PATCH", body={"start": "20:00"})
    assert friend.item(step)["due_time"] is None
    assert me.item(step)["due_time"] == "19:00"

    me.call("DELETE", f"friends/{friend.user.user.id}")
    assert me.plan("Buy cream")["assignee"] is None
    assert friend.plan("Buy cream") is None
    address = f"/api/v1/plan/items/{step['id']}"
    assert friend.client.get(address, headers=friend.user.headers).status_code == 404


def test_steps_are_errands_too(me: Person, friend: Person) -> None:
    dinner = me.write("Dinner", day=str(TODAY), start="19:00")
    body = {"parent_id": dinner["id"], "assignee_id": str(friend.user.user.id)}
    me.write("Buy cream", due_before_min=60, **body)
    assert [
        one["title"] for one in friend.call("GET", "personal/errands?whose=asked")["items"]
    ] == ["Buy cream"]
    assert me.plan("Dinner")["waits_for"] == 1
    me.item(dinner, "DELETE")
    assert me.call("GET", "personal/errands")["items"] == []
    assert friend.plan("Buy cream") is None


def test_the_section_turned_off_and_on(me: Person) -> None:
    me.errand(date=str(TODAY))
    assert me.plan("Call")
    me.turn_on()
    assert me.plan("Call") is None
    me.turn_on(Section.PERSONAL)
    assert me.plan("Call")


def test_a_stranger_gets_nothing(me: Person, friend: Person) -> None:
    me.errand("Secret", date=str(TODAY))
    assert me.plan("Secret")
    set_enabled_sections(friend.session, friend.user.user, [Section.PERSONAL])
    friend.session.commit()
    assert friend.plan("Secret") is None
    assert friend.someday() == {}


def test_a_leaving_member_gives_everything_back(me: Person, friend: Person) -> None:
    item = me.write(day=str(TODAY), assignee_id=str(friend.user.user.id))
    email = friend.user.user.email
    friend.call("POST", "auth/me/deletion", {"confirm_email": email})
    back = me.plan("Call")
    assert (back["id"], back["assignee"], back["handover"]) == (item["id"], None, None)


def test_the_owner_leaves_and_comes_back(me: Person, friend: Person) -> None:
    """What they gave stays with the friend until the account is gone, as in Errands."""
    me.write(day=str(TODAY), assignee_id=str(friend.user.user.id))
    me.call("POST", "auth/me/deletion", {"confirm_email": me.user.user.email})
    assert friend.plan("Call")["handover"] == "given"


def test_two_pages_that_ask_at_once(me: Person, monkeypatch: pytest.MonkeyPatch) -> None:
    """The other one has brought the same errand in between."""
    # The first visit is over: nothing else is written while the plan is read.
    me.call("GET", "plan/day")
    made = me.errand(date=str(TODAY))
    bring, calls = ERRANDS._bring, []

    def first_here(session: Session, errand: Errand, item: PlanItem | None, ticks: Any) -> PlanItem:
        calls.append(item)
        if len(calls) == 1:
            with Session(session.get_bind()) as other:
                bring(other, other.get_one(Errand, errand.id), None, ticks)
                other.commit()
        return bring(session, errand, item, ticks)

    monkeypatch.setattr(ERRANDS, "_bring", first_here)
    assert me.plan("Call")["source_ref"] == f"errand:{made['id']}"
    assert (calls[0] is None, len(calls)) == (True, 2)


def test_a_chain_brings_an_errand(me: Person, db_session: Session) -> None:
    body = {"after_section": "personal", "section": "personal", "title": "Rest"}
    me.call("POST", "plan/chains", body)
    item = me.write("Cleaning", day=str(TODAY))
    for _ in range(2):
        [rest] = me.item(item, "POST", "/done")["started"]
        assert me.shown(errand_of(rest))["title"] == "Rest"
        me.item(item, "POST", "/reopen")
        assert db_session.query(Errand).count() == 1
