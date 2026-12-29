"""Reminders through the API: what is open, the settings, the answers. Personal, with
made-up kinds next to the real ones."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    ReminderAnswer,
    ReminderImportance,
    ReminderRepeat,
    ReminderSetting,
    Section,
    User,
    UserSection,
    WatchlistMember,
    WatchlistRole,
)
from app.models.common import utc_now
from app.routers import reminders as router
from app.services.reminders import registry, service
from app.services.reminders.kinds import (
    ByRecords,
    ReminderKind,
    ReminderRecord,
    Repeating,
    SinceLast,
    Waiting,
)
from tests.conftest import SignedInUser

REMINDERS = "/api/v1/reminders"
TODAY = f"{REMINDERS}/today"
ME = "/api/v1/auth/me"


@dataclass
class Facts:
    """What the made-up section knows, per member."""

    today: date = date(2026, 3, 10)
    receipt: dict[str, date] = field(default_factory=dict)
    statement: dict[str, date] = field(default_factory=dict)
    waiting: dict[str, int] = field(default_factory=dict)
    foods: dict[str, list[ReminderRecord]] = field(default_factory=dict)
    errands: dict[str, list[ReminderRecord]] = field(default_factory=dict)
    ready: bool = True


@pytest.fixture
def facts(monkeypatch: pytest.MonkeyPatch) -> Facts:
    """Kinds of every trigger in the section Workouts, and a day the test chooses."""
    known = Facts()

    def last_receipt(_session: Session, user: User) -> date | None:
        return known.receipt.get(user.email)

    def last_statement(_session: Session, user: User) -> date | None:
        return known.statement.get(user.email)

    def questions(_session: Session, user: User) -> int:
        return known.waiting.get(user.email, 0)

    def foods(_session: Session, user: User, _today: date) -> list[ReminderRecord]:
        return known.foods.get(user.email, [])

    def errands(_session: Session, user: User, _today: date) -> list[ReminderRecord]:
        return known.errands.get(user.email, [])

    section = Section.WORKOUTS
    kinds = (
        ReminderKind("demo.receipts", section, SinceLast(days=7, last=last_receipt)),
        ReminderKind(
            "demo.statement", section, Repeating(repeat=ReminderRepeat.MONTHLY, last=last_statement)
        ),
        ReminderKind(
            "demo.questions", section, Waiting(count=questions), importance=ReminderImportance.LOW
        ),
        ReminderKind("demo.food", section, ByRecords(records=foods, days_before=1)),
        ReminderKind("demo.errand", section, ByRecords(records=errands)),
        ReminderKind(
            "demo.quiet",
            section,
            SinceLast(days=1, last=last_receipt, never=True),
            enabled=False,
            ready=lambda _session, _user: known.ready,
        ),
    )
    monkeypatch.setattr(service, "all_kinds", lambda: (*registry.all_kinds(), *kinds))
    for module in (service, router):
        monkeypatch.setattr(module, "user_today", lambda _user: known.today)
    return known


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def turn_on(
    client: TestClient, db: Session, user: SignedInUser, *sections: str, days_ago: int = 400
) -> None:
    client.patch(ME, json={"enabled_sections": [*sections]}, headers=user.headers)
    # The section has been on for long: its dates count.
    db.expire_all()
    for row in db.scalars(select(UserSection).where(UserSection.user_id == user.user.id)):
        row.created_at = utc_now().replace(year=2026, month=3, day=10) - timedelta(days=days_ago)
    db.commit()


def shown(client: TestClient, user: SignedInUser) -> list[str]:
    page = client.get(TODAY, headers=user.headers).json()
    assert page["total"] == len(page["items"])
    return [f"{one['kind']}{one['ref'] and ' ' + one['ref']}" for one in page["items"]]


def setting(client: TestClient, user: SignedInUser, kind: str) -> dict[str, Any]:
    items = client.get(REMINDERS, headers=user.headers).json()["items"]
    found: dict[str, Any] = next(one for one in items if one["kind"] == kind)
    return found


def change(client: TestClient, user: SignedInUser, kind: str, **values: object) -> dict[str, Any]:
    response = client.patch(f"{REMINDERS}/{kind}", json=values, headers=user.headers)
    assert response.status_code == 200, response.text
    body: dict[str, Any] = response.json()
    return body


def answer(
    client: TestClient, user: SignedInUser, kind: str, reply: str, **values: object
) -> str | None:
    response = client.put(
        f"{REMINDERS}/{kind}/answer", json={"answer": reply, **values}, headers=user.headers
    )
    assert response.status_code == 200, response.text
    until: str | None = response.json()["hidden_until"]
    return until


def join(db: Session, user: SignedInUser, watchlist: str) -> None:
    db.add(
        WatchlistMember(
            watchlist_id=uuid.UUID(watchlist), user_id=user.user.id, role=WatchlistRole.MEMBER
        )
    )
    db.commit()


@pytest.fixture
def member(
    client: TestClient, db_session: Session, user_a: SignedInUser, facts: Facts
) -> SignedInUser:
    """User A with the made-up section on and nothing to be reminded of."""
    turn_on(client, db_session, user_a, "workouts")
    facts.statement["user-a@example.test"] = facts.today
    return user_a


A, B = "user-a@example.test", "user-b@example.test"


def test_a_while_since_the_last_one(client: TestClient, member: SignedInUser, facts: Facts) -> None:
    # Nothing was ever done: there is nothing to miss yet.
    assert shown(client, member) == []

    facts.receipt[A] = date(2026, 3, 4)
    assert shown(client, member) == []
    assert setting(client, member, "demo.receipts")["next_on"] == "2026-03-11"

    facts.today = date(2026, 3, 12)
    [one] = client.get(TODAY, headers=member.headers).json()["items"]
    assert one == {
        "kind": "demo.receipts",
        "section": "workouts",
        "trigger": "since_last",
        "importance": "normal",
        "ref": "",
        "title": None,
        "due_on": "2026-03-11",
        "last_on": "2026-03-04",
        "count": None,
    }
    # The fact closes it, nobody ticks it.
    facts.receipt[A] = facts.today
    assert shown(client, member) == []


def test_the_member_sets_how_many_days(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    facts.receipt[A] = date(2026, 3, 7)
    assert change(client, member, "demo.receipts", days=3)["open"] is True
    assert shown(client, member) == ["demo.receipts"]
    assert change(client, member, "demo.receipts", days=30)["next_on"] == "2026-04-06"
    assert shown(client, member) == []


def test_a_repeating_one_comes_on_the_members_dates(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    changed = change(client, member, "demo.statement", repeat="biweekly", starts_on="2026-03-16")
    assert changed["next_on"] == "2026-03-16"
    assert (changed["repeat"], changed["starts_on"], changed["open"]) == (
        "biweekly",
        "2026-03-16",
        False,
    )
    facts.today = date(2026, 3, 16)
    assert shown(client, member) == ["demo.statement"]
    # It stays until the statement is there.
    facts.today = date(2026, 3, 20)
    [one] = client.get(TODAY, headers=member.headers).json()["items"]
    assert (one["due_on"], one["last_on"]) == ("2026-03-16", "2026-03-10")
    facts.statement[A] = facts.today
    assert shown(client, member) == []
    # Two dates missed are still one reminder, about the latest.
    facts.today = date(2026, 4, 28)
    [one] = client.get(TODAY, headers=member.headers).json()["items"]
    assert one["due_on"] == "2026-04-27"
    assert setting(client, member, "demo.statement")["next_on"] == "2026-05-11"


def test_a_repeating_one_does_not_ask_about_the_time_before_the_section(
    client: TestClient, db_session: Session, user_a: SignedInUser, facts: Facts
) -> None:
    turn_on(client, db_session, user_a, "workouts", days_ago=5)
    assert shown(client, user_a) == []
    assert setting(client, user_a, "demo.statement")["next_on"] == "2026-04-01"
    facts.today = date(2026, 4, 1)
    assert shown(client, user_a) == ["demo.statement"]


def test_something_waits(client: TestClient, member: SignedInUser, facts: Facts) -> None:
    facts.waiting[A] = 3
    [one] = client.get(TODAY, headers=member.headers).json()["items"]
    assert (one["kind"], one["count"], one["due_on"]) == ("demo.questions", 3, None)
    assert answer(client, member, "demo.questions", "skip") == "2026-03-17"
    assert setting(client, member, "demo.questions")["next_on"] == "2026-03-17"
    facts.waiting[A] = 0
    assert setting(client, member, "demo.questions")["next_on"] is None


def test_records_and_the_order(client: TestClient, member: SignedInUser, facts: Facts) -> None:
    made = date(2026, 3, 1)
    facts.receipt[A] = made
    facts.waiting[A] = 1
    facts.foods[A] = [
        ReminderRecord("stock:milk", "Milk", made, date(2026, 3, 11)),
        ReminderRecord("stock:rice", "Rice", made, date(2026, 3, 25)),
    ]
    facts.errands[A] = [
        ReminderRecord("errand:1", "Meters", made, facts.today, ReminderImportance.HIGH),
        ReminderRecord("errand:2", "Shelf", made, None, ReminderImportance.HIGH),
    ]
    assert shown(client, member) == [
        "demo.errand errand:1",
        "demo.errand errand:2",
        "demo.receipts",
        "demo.food stock:milk",
        "demo.questions",
    ]
    page = client.get(TODAY, params={"limit": 2, "offset": 1}, headers=member.headers).json()
    assert [one["title"] for one in page["items"]] == ["Shelf", None]
    assert (page["total"], page["today"]) == (5, "2026-03-10")

    change(client, member, "demo.food", days=20)
    assert "demo.food stock:rice" in shown(client, member)


def test_later_hides_until_the_chosen_day_and_can_be_undone(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    facts.receipt[A] = date(2026, 3, 1)
    assert answer(client, member, "demo.receipts", "later") == "2026-03-11"
    assert answer(client, member, "demo.receipts", "later", days=3) == "2026-03-13"
    assert shown(client, member) == []
    assert setting(client, member, "demo.receipts")["next_on"] == "2026-03-13"

    undo = client.delete(f"{REMINDERS}/demo.receipts/answer", headers=member.headers)
    assert undo.status_code == 204
    assert shown(client, member) == ["demo.receipts"]

    answer(client, member, "demo.receipts", "later", days=3)
    facts.today = date(2026, 3, 13)
    assert shown(client, member) == ["demo.receipts"]


def test_not_this_time(client: TestClient, member: SignedInUser, facts: Facts) -> None:
    facts.receipt[A] = date(2026, 3, 1)
    assert answer(client, member, "demo.receipts", "skip") == "2026-03-17"
    facts.statement.clear()
    assert answer(client, member, "demo.statement", "skip") == "2026-04-01"
    assert shown(client, member) == []
    facts.today = date(2026, 4, 1)
    assert shown(client, member) == ["demo.receipts", "demo.statement"]


def test_never_about_this_record(
    client: TestClient, db_session: Session, member: SignedInUser, facts: Facts
) -> None:
    made = date(2026, 3, 9)
    one, two = (ReminderRecord(f"errand:{n}", "Demo", made) for n in (1, 2))
    facts.errands[A] = [one, two]
    assert answer(client, member, "demo.errand", "mute", ref="errand:1") is None
    assert shown(client, member) == ["demo.errand errand:2"]
    facts.today = date(2027, 3, 10)
    assert "demo.errand errand:1" not in shown(client, member)
    # An answer about a record that is gone goes with the next one.
    facts.errands[A] = [two]
    answer(client, member, "demo.errand", "later", ref="errand:2")
    assert [row.ref for row in db_session.scalars(select(ReminderAnswer))] == ["errand:2"]


def test_any_reminder_can_be_switched_off(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    made = date(2026, 3, 9)
    facts.receipt[A] = date(2026, 3, 1)
    facts.statement.clear()
    facts.waiting[A] = 1
    facts.foods[A] = [ReminderRecord("stock:milk", "Milk", made, facts.today)]
    facts.errands[A] = [ReminderRecord("errand:1", "Demo", made)]
    assert len(shown(client, member)) == 5
    for item in client.get(REMINDERS, headers=member.headers).json()["items"]:
        off = change(client, member, item["kind"], enabled=False)
        assert (off["enabled"], off["open"], off["next_on"]) == (False, False, None)
    assert shown(client, member) == []


def test_switched_on_again_it_keeps_its_settings_and_forgets_the_time_between(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    facts.statement.clear()
    change(client, member, "demo.statement", repeat="weekly", starts_on="2026-03-10")
    change(client, member, "demo.statement", enabled=False)
    # By mistake: the same day it is as it was.
    assert change(client, member, "demo.statement", enabled=True)["open"] is True
    change(client, member, "demo.statement", enabled=False)
    facts.today = date(2026, 3, 26)
    back = change(client, member, "demo.statement", enabled=True)
    assert (back["repeat"], back["open"], back["next_on"]) == ("weekly", False, "2026-03-31")


def test_another_rule_takes_back_later(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    facts.receipt[A] = date(2026, 3, 1)
    answer(client, member, "demo.receipts", "later", days=20)
    assert change(client, member, "demo.receipts", days=5)["open"] is True


def test_the_member_sets_what_is_more_important(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    facts.receipt[A] = date(2026, 3, 1)
    facts.waiting[A] = 2
    facts.errands[A] = [ReminderRecord("errand:1", "Demo", date(2026, 3, 9))]
    assert shown(client, member) == ["demo.receipts", "demo.errand errand:1", "demo.questions"]
    assert setting(client, member, "demo.questions")["importance"] == "low"
    # Every record has its own.
    assert setting(client, member, "demo.errand")["importance"] is None

    assert change(client, member, "demo.questions", importance="high")["importance"] == "high"
    change(client, member, "demo.receipts", importance="low")
    assert shown(client, member) == ["demo.questions", "demo.errand errand:1", "demo.receipts"]
    [first, *_] = client.get(TODAY, headers=member.headers).json()["items"]
    assert first["importance"] == "high"


def test_changed_compares_values(client: TestClient, member: SignedInUser) -> None:
    def changed(kind: str, **values: object) -> bool:
        found: bool = change(client, member, kind, **values)["changed"]
        return found

    before = setting(client, member, "demo.receipts")
    assert before["changed"] is False
    assert before["defaults"] == {"days": 7, "repeat": None, "importance": "normal"}
    assert changed("demo.receipts", days=5) is True
    assert changed("demo.receipts", days=7) is False
    assert changed("demo.receipts", importance="high") is True
    assert changed("demo.receipts", importance="normal") is False
    # The switch is apart.
    assert changed("demo.receipts", enabled=False) is False
    # The same rhythm from another day.
    assert changed("demo.statement", starts_on="2026-03-20") is True
    assert changed("demo.food", days=3) is True
    assert setting(client, member, "demo.food")["defaults"]["importance"] is None


def test_reset_brings_the_defaults_back(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    def reset(kind: str) -> dict[str, Any]:
        response = client.post(f"{REMINDERS}/{kind}/reset", headers=member.headers)
        assert response.status_code == 200, response.text
        body: dict[str, Any] = response.json()
        return body

    untouched = setting(client, member, "demo.receipts")
    assert reset("demo.receipts") == untouched
    change(client, member, "demo.receipts", days=30, importance="low")
    assert reset("demo.receipts") == untouched

    statement = setting(client, member, "demo.statement")
    change(client, member, "demo.statement", repeat="weekly", starts_on="2026-03-20")
    assert reset("demo.statement") == statement

    # The switch stays, "later" does not.
    facts.receipt[A] = date(2026, 3, 1)
    answer(client, member, "demo.receipts", "later")
    change(client, member, "demo.receipts", enabled=False)
    assert reset("demo.receipts")["enabled"] is False
    assert change(client, member, "demo.receipts", enabled=True)["open"] is True


def test_reset_does_not_ask_about_the_dates_before(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    facts.statement.clear()
    change(client, member, "demo.statement", repeat="weekly", starts_on="2026-03-10")
    facts.today = date(2026, 3, 12)
    reset = client.post(f"{REMINDERS}/demo.statement/reset", headers=member.headers).json()
    # Monthly on the 1st again, and the 1st of March is over.
    assert (reset["changed"], reset["open"], reset["next_on"]) == (False, False, "2026-04-01")


def test_a_kind_may_start_switched_off(
    client: TestClient, member: SignedInUser, facts: Facts
) -> None:
    assert setting(client, member, "demo.quiet")["enabled"] is False
    # Another setting does not switch it on.
    assert change(client, member, "demo.quiet", days=2)["enabled"] is False
    assert change(client, member, "demo.quiet", enabled=True)["open"] is True
    assert shown(client, member) == ["demo.quiet"]


def test_an_empty_section_is_silent(client: TestClient, member: SignedInUser, facts: Facts) -> None:
    facts.ready = False
    changed = change(client, member, "demo.quiet", enabled=True)
    assert (changed["enabled"], changed["open"], changed["next_on"]) == (True, False, None)
    assert shown(client, member) == []


def test_a_section_that_is_off_is_silent_and_keeps_its_settings(
    client: TestClient, db_session: Session, member: SignedInUser, facts: Facts
) -> None:
    facts.receipt[A] = date(2026, 3, 1)
    change(client, member, "demo.receipts", days=5)
    turn_on(client, db_session, member)
    assert shown(client, member) == []
    assert client.get(REMINDERS, headers=member.headers).json()["total"] == 0
    turn_on(client, db_session, member, "workouts")
    assert setting(client, member, "demo.receipts")["days"] == 5


@pytest.mark.parametrize(
    ("kind", "body"),
    [
        ("demo.receipts", {"days": 0}),
        ("demo.receipts", {"repeat": "weekly"}),
        ("demo.receipts", {"starts_on": "2026-03-20"}),
        ("demo.statement", {"days": 3}),
        ("demo.statement", {"repeat": "daily"}),
        ("demo.statement", {"starts_on": "2026-03-09"}),
        ("demo.questions", {"days": 3}),
        ("demo.errand", {"days": 3}),
        ("demo.errand", {"importance": "high"}),
        ("demo.food", {"importance": "low"}),
        ("demo.food", {"days": 31}),
    ],
)
def test_a_setting_the_kind_does_not_have(
    client: TestClient, member: SignedInUser, kind: str, body: dict[str, object]
) -> None:
    before = setting(client, member, kind)
    response = client.patch(f"{REMINDERS}/{kind}", json=body, headers=member.headers)
    assert response.status_code == 422
    assert response.json() == {"error": {"code": "reminder_change_invalid"}}
    assert setting(client, member, kind) == before


@pytest.mark.parametrize(
    "body",
    [{"days": 366}, {"days": -1}, {"repeat": "hourly"}, {"importance": "urgent"}, {"on": True}],
)
def test_wrong_values_are_rejected(
    client: TestClient, member: SignedInUser, body: dict[str, object]
) -> None:
    response = client.patch(f"{REMINDERS}/demo.receipts", json=body, headers=member.headers)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


@pytest.mark.parametrize(
    ("kind", "body", "status", "code"),
    [
        ("demo.none", {"answer": "later"}, 404, "reminder_not_found"),
        ("demo.errand", {"answer": "mute", "ref": "errand:9"}, 404, "reminder_not_found"),
        ("demo.errand", {"answer": "skip", "ref": "errand:1"}, 422, "reminder_change_invalid"),
        ("demo.receipts", {"answer": "later", "ref": "errand:1"}, 404, "reminder_not_found"),
        ("demo.receipts", {"answer": "mute"}, 422, "reminder_change_invalid"),
        ("demo.receipts", {"answer": "later", "days": 31}, 422, "validation_error"),
    ],
)
def test_answers_that_do_not_fit(
    client: TestClient,
    member: SignedInUser,
    facts: Facts,
    kind: str,
    body: dict[str, object],
    status: int,
    code: str,
) -> None:
    facts.errands[A] = [ReminderRecord("errand:1", "Demo", facts.today)]
    response = client.put(f"{REMINDERS}/{kind}/answer", json=body, headers=member.headers)
    assert (response.status_code, response.json()["error"]["code"]) == (status, code)


def test_unknown_kinds(client: TestClient, member: SignedInUser) -> None:
    change = client.patch(f"{REMINDERS}/demo.none", json={}, headers=member.headers)
    undo = client.delete(f"{REMINDERS}/demo.none/answer", headers=member.headers)
    reset = client.post(f"{REMINDERS}/demo.none/reset", headers=member.headers)
    assert (change.status_code, undo.status_code, reset.status_code) == (404, 404, 404)


def test_reminders_are_personal(
    client: TestClient,
    db_session: Session,
    member: SignedInUser,
    user_b: SignedInUser,
    facts: Facts,
) -> None:
    turn_on(client, db_session, user_b, "workouts")
    shared = ReminderRecord("errand:1", "Demo", date(2026, 3, 9))
    facts.statement[B] = facts.today
    for email in (A, B):
        facts.receipt[email] = date(2026, 3, 1)
        facts.errands[email] = [shared]
    both = ["demo.receipts", "demo.errand errand:1"]
    assert shown(client, member) == shown(client, user_b) == both

    change(client, user_b, "demo.receipts", enabled=False)
    answer(client, user_b, "demo.errand", "mute", ref="errand:1")
    assert shown(client, user_b) == []
    assert shown(client, member) == both
    # A takes back nothing of B's.
    client.delete(
        f"{REMINDERS}/demo.errand/answer", params={"ref": "errand:1"}, headers=member.headers
    )
    assert shown(client, user_b) == []


def test_answers_are_personal(
    client: TestClient,
    db_session: Session,
    member: SignedInUser,
    user_b: SignedInUser,
    facts: Facts,
) -> None:
    turn_on(client, db_session, user_b, "workouts")
    facts.statement[B] = facts.today
    for email, ref in ((A, "errand:1"), (B, "errand:2")):
        facts.receipt[email] = date(2026, 3, 1)
        facts.errands[email] = [ReminderRecord(ref, "Demo", date(2026, 3, 9))]
    answer(client, member, "demo.errand", "mute", ref="errand:1")
    answer(client, member, "demo.receipts", "later", days=5)
    mine = [client.get(path, headers=member.headers).json() for path in (REMINDERS, TODAY)]

    # B answers about the same kinds, and forgets the answers about records that are gone.
    answer(client, user_b, "demo.errand", "later", ref="errand:2")
    assert answer(client, user_b, "demo.receipts", "later", days=1) == "2026-03-11"
    client.post(f"{REMINDERS}/demo.receipts/reset", headers=user_b.headers)
    assert shown(client, user_b) == ["demo.receipts"]
    assert [client.get(path, headers=member.headers).json() for path in (REMINDERS, TODAY)] == mine
    assert shown(client, member) == []


def test_settings_are_personal(
    client: TestClient, db_session: Session, member: SignedInUser, user_b: SignedInUser
) -> None:
    turn_on(client, db_session, user_b, "workouts")
    untouched = client.get(REMINDERS, headers=user_b.headers).json()
    change(client, member, "demo.receipts", days=30, importance="high", enabled=False)
    mine = client.get(REMINDERS, headers=member.headers).json()
    # B sees none of it, and what B does leaves it as it is.
    assert client.get(REMINDERS, headers=user_b.headers).json() == untouched
    change(client, user_b, "demo.receipts", days=3, importance="low", enabled=True)
    client.post(f"{REMINDERS}/demo.receipts/reset", headers=user_b.headers)
    assert client.get(REMINDERS, headers=member.headers).json() == mine
    rows = db_session.scalars(select(ReminderSetting)).all()
    assert {row.user_id: row.days for row in rows} == {member.user.id: 30, user_b.user.id: None}


def test_health_reminds_of_the_weight(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    turn_on(client, db_session, user_a, "health")
    assert shown(client, user_a) == ["health.weight"]
    today = client.get(TODAY, headers=user_a.headers).json()["today"]
    weight = f"/api/v1/body-weights/{today}"
    client.put(weight, json={"weight_kg": 70}, headers=user_b.headers)
    assert shown(client, user_a) == ["health.weight"]
    client.put(weight, json={"weight_kg": 70}, headers=user_a.headers)
    assert shown(client, user_a) == []


def test_the_weight_comes_every_day_or_more_rarely(
    client: TestClient, db_session: Session, user_a: SignedInUser, facts: Facts
) -> None:
    turn_on(client, db_session, user_a, "health")
    weight = "/api/v1/body-weights/2026-03-10"
    client.put(weight, json={"weight_kg": 70}, headers=user_a.headers)
    now = setting(client, user_a, "health.weight")
    assert (now["trigger"], now["repeat"]) == ("repeating", "daily")
    assert (now["open"], now["next_on"]) == (False, "2026-03-11")
    assert now["repeats"] == ["daily", "weekly", "biweekly", "monthly"]
    facts.today = date(2026, 3, 11)
    [one] = client.get(TODAY, headers=user_a.headers).json()["items"]
    assert (one["due_on"], one["last_on"]) == ("2026-03-11", "2026-03-10")

    weekly = change(client, user_a, "health.weight", repeat="weekly", starts_on="2026-03-16")
    assert (weekly["open"], weekly["next_on"]) == (False, "2026-03-16")
    daily = change(client, user_a, "health.weight", repeat="daily", starts_on="2026-03-11")
    assert daily["open"] is True
    # Every day is the same from any date: it has none, and nothing to bring back.
    assert (weekly["starts_on"], weekly["changed"]) == ("2026-03-16", True)
    assert (daily["starts_on"], daily["changed"]) == (None, False)
    assert daily["defaults"] == {"days": None, "repeat": "daily", "importance": "high"}


def test_watchlists_remind_of_titles_without_a_rating(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    turn_on(client, db_session, user_a, "watchlist")
    turn_on(client, db_session, user_b, "watchlist")
    mine = client.post("/api/v1/watchlists", json={"name": "Demo"}, headers=user_a.headers)
    entry = client.post(
        "/api/v1/titles",
        json={
            "watchlist_id": mine.json()["id"],
            "title": "Demo",
            "kind": "movie",
            "status": "done",
        },
        headers=user_a.headers,
    )
    assert entry.status_code == 201, entry.text
    [one] = client.get(TODAY, headers=user_a.headers).json()["items"]
    assert (one["kind"], one["count"]) == ("watchlist.unrated", 1)
    # Not a member: nothing of this watchlist.
    assert shown(client, user_b) == []
    rating = f"/api/v1/titles/{entry.json()['id']}/rating"
    # The rating of another member is not A's.
    join(db_session, user_b, mine.json()["id"])
    client.put(rating, json={"rating": 5}, headers=user_b.headers)
    assert shown(client, user_b) == []
    assert shown(client, user_a) == ["watchlist.unrated"]
    client.put(rating, json={"rating": 8}, headers=user_a.headers)
    assert shown(client, user_a) == []


def test_watchlists_remind_of_what_was_started(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    for user in (user_a, user_b):
        turn_on(client, db_session, user, "watchlist")
    lists = {}
    for user in (user_a, user_b):
        made = client.post("/api/v1/watchlists", json={"name": "Demo"}, headers=user.headers)
        lists[user.user.id] = made.json()["id"]
    titles: list[str] = []
    for status in ("now", "now", "pause", "want"):
        entry = client.post(
            "/api/v1/titles",
            json={
                "watchlist_id": lists[user_a.user.id],
                "title": f"Demo {len(titles)}",
                "kind": "movie",
                "status": status,
            },
            headers=user_a.headers,
        )
        assert entry.status_code == 201, entry.text
        titles.append(entry.json()["id"])
    [one] = client.get(TODAY, headers=user_a.headers).json()["items"]
    assert (one["kind"], one["count"]) == ("watchlist.watching", 2)
    assert one["importance"] == "normal"
    # Not a member: nothing of this watchlist, until B joins it.
    assert shown(client, user_b) == []
    join(db_session, user_b, lists[user_a.user.id])
    assert shown(client, user_b) == ["watchlist.watching"]
    # Put off by B, it stays with A.
    answer(client, user_b, "watchlist.watching", "later")
    assert (shown(client, user_a), shown(client, user_b)) == (["watchlist.watching"], [])
    for title in titles[:2]:
        client.delete(f"/api/v1/titles/{title}", headers=user_a.headers)
    assert shown(client, user_a) == []


def test_the_sections_together_keep_their_order(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    turn_on(client, db_session, user_a, "watchlist", "health")
    mine = client.post("/api/v1/watchlists", json={"name": "Demo"}, headers=user_a.headers)
    for status in ("done", "now"):
        client.post(
            "/api/v1/titles",
            json={
                "watchlist_id": mine.json()["id"],
                "title": f"Demo {status}",
                "kind": "movie",
                "status": status,
            },
            headers=user_a.headers,
        )
    assert shown(client, user_a) == ["health.weight", "watchlist.watching", "watchlist.unrated"]
    change(client, user_a, "watchlist.unrated", importance="high")
    change(client, user_a, "health.weight", importance="low")
    assert shown(client, user_a) == ["watchlist.unrated", "watchlist.watching", "health.weight"]


def test_every_kind_is_named_after_its_section() -> None:
    ids = [kind.id for kind in registry.all_kinds()]
    assert len(set(ids)) == len(ids)
    assert all(kind.id.startswith(f"{kind.section}.") for kind in registry.all_kinds())
