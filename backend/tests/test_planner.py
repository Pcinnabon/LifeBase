"""The plan of the day through the API: items, days, the other sections, chains, offers and
handing over. The clock stands still; made-up data only."""

import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import PlanItem, Section
from app.models.planner import PlanKind, PlanSource
from app.services import local_dates
from app.services.planner import contract, items, people, preferences, reminders
from app.services.planner import day as days
from app.services.profile import set_enabled_sections
from tests.conftest import SignedInUser
from tests.training import EVERY_DAY, document

PLAN = "/api/v1/plan"
ITEMS = f"{PLAN}/items"
ZONE = "Asia/Almaty"
# A Friday.
TODAY = date(2026, 1, 9)
TOMORROW = date(2026, 1, 10)
Clock = Callable[[str], None]


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


@pytest.fixture(autouse=True)
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    """Friday noon in Almaty; `clock("20:30")` moves it."""

    def _set(text: str, day: date = TODAY) -> None:
        hour, minute = map(int, text.split(":"))
        now = datetime(day.year, day.month, day.day, hour, minute, tzinfo=ZoneInfo(ZONE))
        for module in (days, items, preferences, people, contract, local_dates):
            monkeypatch.setattr(module, "utc_now", lambda: now.astimezone(UTC))

    _set("12:00")
    return _set


@pytest.fixture
def me(client: TestClient, user_a: SignedInUser) -> SignedInUser:
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user_a.headers)
    return user_a


@pytest.fixture
def other(client: TestClient, user_b: SignedInUser) -> SignedInUser:
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user_b.headers)
    return user_b


def add(client: TestClient, user: SignedInUser, title: str = "Demo", **values: Any) -> Any:
    response = client.post(ITEMS, json={"title": title, **values}, headers=user.headers)
    assert response.status_code == 201, response.text
    return response.json()


def read(client: TestClient, user: SignedInUser, day: date | None = None) -> Any:
    response = client.get(
        f"{PLAN}/day", params={"day": str(day)} if day else {}, headers=user.headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def titles(rows: list[dict[str, Any]]) -> list[str]:
    return [row["title"] for row in rows]


def code(response: Any) -> str:
    return str(response.json()["error"]["code"])


def on(day: date) -> str:
    return str(day)


# ---- Items ----


def test_an_item_with_an_hour_and_without(client: TestClient, me: SignedInUser) -> None:
    add(client, me, "Call", day=on(TODAY), start="20:30", duration_min=10)
    add(client, me, "Wardrobe", day=on(TODAY))
    add(client, me, "Dentist", importance="high")

    plan = read(client, me)

    assert (plan["day"], plan["now"], plan["done"], plan["total"]) == (on(TODAY), "12:00", 0, 2)
    [timed] = plan["timed"]
    assert (timed["title"], timed["start"]) == ("Call", "20:30")
    # Stored in UTC, five hours earlier.
    assert timed["start_at"] == "2026-01-09T15:30:00Z"
    assert titles(plan["untimed"]) == ["Wardrobe"]
    someday = client.get(ITEMS, headers=me.headers).json()
    assert (titles(someday["items"]), someday["total"]) == (["Dentist"], 1)
    profile = client.get("/api/v1/auth/me", headers=me.headers).json()
    assert "planner" in profile["enabled_sections"]


def test_after_midnight_is_the_next_local_day(client: TestClient, me: SignedInUser) -> None:
    add(client, me, "Late", day=on(TOMORROW), start="00:30")

    assert titles(read(client, me, TOMORROW)["timed"]) == ["Late"]
    assert read(client, me)["timed"] == []


@pytest.mark.parametrize(
    "body",
    [
        {"title": " "},
        {"title": "x", "start": "10:00"},
        {"title": "x", "day": "2026-01-09", "start": "25:00"},
        {"title": "x", "duration_min": 0},
        {"title": "x", "source_section": "workouts"},
    ],
)
def test_wrong_items_are_rejected(client: TestClient, me: SignedInUser, body: Any) -> None:
    response = client.post(ITEMS, json=body, headers=me.headers)

    assert response.status_code == 422
    assert code(response) == "validation_error"


def test_change_and_move_an_item(client: TestClient, me: SignedInUser) -> None:
    item = add(client, me, day=on(TODAY), start="18:00")
    address = f"{ITEMS}/{item['id']}"

    changed = client.patch(
        address, json={"title": "New", "day": on(TOMORROW)}, headers=me.headers
    ).json()
    # A new day keeps the hour.
    assert (changed["title"], changed["day"], changed["start"]) == ("New", on(TOMORROW), "18:00")
    loose = client.patch(address, json={"start": None}, headers=me.headers).json()
    assert (loose["day"], loose["start"]) == (on(TOMORROW), None)
    someday = client.patch(address, json={"day": None}, headers=me.headers).json()
    assert someday["day"] is None
    assert client.get(address, headers=me.headers).json() == someday


def test_the_limit_of_open_items(
    client: TestClient, me: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_PLAN_ITEMS_PER_USER", "1")
    get_settings.cache_clear()
    add(client, me)

    response = client.post(ITEMS, json={"title": "Second"}, headers=me.headers)

    assert (response.status_code, code(response)) == (409, "plan_item_limit_reached")


def test_done_and_back(client: TestClient, me: SignedInUser) -> None:
    item = add(client, me, day=on(TODAY))
    address = f"{ITEMS}/{item['id']}"

    for _ in range(2):  # A repeated tap changes nothing.
        done = client.post(f"{address}/done", headers=me.headers).json()
        assert (done["item"]["status"], done["started"]) == ("done", [])
    assert read(client, me)["done"] == 1
    assert client.post(f"{address}/reopen", headers=me.headers).json()["status"] == "planned"

    assert client.post(f"{address}/skip", headers=me.headers).json()["status"] == "skipped"
    # Not this time: it does not count.
    assert (read(client, me)["done"], read(client, me)["total"]) == (0, 0)
    assert client.post(f"{address}/skip", headers=me.headers).json()["status"] == "skipped"


def test_delete_an_errand(client: TestClient, me: SignedInUser) -> None:
    item = add(client, me, day=on(TODAY))

    assert client.delete(f"{ITEMS}/{item['id']}", headers=me.headers).status_code == 204
    assert client.get(f"{ITEMS}/{item['id']}", headers=me.headers).status_code == 404


# ---- The day ----


def test_free_time_and_what_fits(client: TestClient, me: SignedInUser) -> None:
    add(client, me, "Movie", day=on(TODAY), start="21:00", duration_min=120, kind="event")
    add(client, me, "Wardrobe", duration_min=60)
    add(client, me, "Call at work", day=on(TODAY), start="15:00", kind="reminder")

    plan = read(client, me)

    # Work until 19:00, a movie from 21:00; noon is inside work, a reminder takes no time.
    assert plan["work"] == {"start": "10:00", "end": "19:00"}
    [gap] = plan["gaps"]
    assert (gap["start"], gap["end"], gap["minutes"]) == ("19:00", "21:00", 120)
    assert (gap["fits_title"], gap["fits_start"]) == ("Wardrobe", "19:15")
    # Saturday is free, a past day has no free time.
    weekend = read(client, me, TOMORROW)
    assert (weekend["work"], weekend["now"]) == (None, None)
    assert [gap["start"] for gap in weekend["gaps"]] == ["08:00"]
    assert read(client, me, TODAY - timedelta(days=1))["gaps"] == []


def test_questions_about_what_is_over(client: TestClient, me: SignedInUser, clock: Clock) -> None:
    add(client, me, "Over", day=on(TODAY), start="10:00")
    add(client, me, "Going on", day=on(TODAY), start="11:45")
    add(client, me, "Yesterday", day=on(TODAY - timedelta(days=1)))
    add(client, me, "Today", day=on(TODAY))
    add(client, me, "Meeting", day=on(TODAY), start="09:00", kind="work")

    assert titles(read(client, me)["questions"]) == ["Over", "Yesterday"] or titles(
        read(client, me)["questions"]
    ) == ["Yesterday", "Over"]
    assert read(client, me, TOMORROW)["questions"] == []


def test_the_reminder_counts_past_days_only(
    client: TestClient, me: SignedInUser, db_session: Session
) -> None:
    add(client, me, "Yesterday", day=on(TODAY - timedelta(days=1)))
    add(client, me, "Over", day=on(TODAY), start="10:00")
    db_session.refresh(me.user)

    assert reminders.unsettled(db_session, me.user) == 1


def test_postpone(client: TestClient, me: SignedInUser, clock: Clock) -> None:
    item = add(client, me, day=on(TODAY), start="09:00", window="morning")
    address = f"{ITEMS}/{item['id']}/postpone"

    later = client.post(address, json={"to": "later"}, headers=me.headers).json()
    # The morning is over: the first free time after work.
    assert (later["day"], later["start"]) == (on(TODAY), "19:15")
    tomorrow = client.post(address, json={"to": "tomorrow"}, headers=me.headers).json()
    assert (tomorrow["day"], tomorrow["start"]) == (on(TOMORROW), "19:15")
    assert client.post(address, json={"to": "someday"}, headers=me.headers).json()["day"] is None
    clock("22:50")
    full = client.post(address, json={"to": "later"}, headers=me.headers)
    assert (full.status_code, code(full)) == (409, "plan_no_free_time")
    clock("23:30")
    late = client.post(address, json={"to": "later"}, headers=me.headers)
    assert code(late) == "plan_no_free_time"


def test_a_draft_changes_nothing_until_it_is_accepted(client: TestClient, me: SignedInUser) -> None:
    add(client, me, "Long", day=on(TODAY), duration_min=600)
    add(client, me, "Short", day=on(TODAY), duration_min=30)
    add(client, me, "Due", due_day=on(TOMORROW), duration_min=30)
    add(client, me, "Whenever")

    draft = client.post(f"{PLAN}/day/{TODAY}/draft", headers=me.headers).json()

    assert [(row["item"]["title"], row["start"]) for row in draft["placed"]] == [
        ("Short", "19:15"),
        ("Due", "20:00"),
    ]
    assert titles(draft["left"]) == ["Long"]
    assert read(client, me)["timed"] == []

    kept = [{"item_id": draft["placed"][1]["item"]["id"], "start": "20:15"}]
    plan = client.put(
        f"{PLAN}/day/{TODAY}/arrangement", json={"placed": kept}, headers=me.headers
    ).json()
    assert [(row["title"], row["start"]) for row in plan["timed"]] == [("Due", "20:15")]


def test_the_draft_of_a_day_that_is_over(
    client: TestClient, me: SignedInUser, clock: Clock
) -> None:
    past = client.post(f"{PLAN}/day/{TODAY - timedelta(days=1)}/draft", headers=me.headers)
    assert (past.status_code, code(past)) == (409, "plan_past_day")
    clock("23:30")
    add(client, me, "Too late", day=on(TODAY))
    tonight = client.post(f"{PLAN}/day/{TODAY}/draft", headers=me.headers).json()
    assert (tonight["placed"], titles(tonight["left"])) == ([], ["Too late"])


def test_the_calendar(client: TestClient, me: SignedInUser) -> None:
    add(client, me, "Friday", day=on(TODAY), start="20:00")
    add(client, me, "Saturday", day=on(TOMORROW))

    def ask(first: date, last: date) -> Any:
        return client.get(
            f"{PLAN}/calendar", params={"from": on(first), "to": on(last)}, headers=me.headers
        )

    month = ask(TODAY, TODAY + timedelta(days=41)).json()
    assert (month["today"], len(month["days"])) == (on(TODAY), 42)
    assert [titles(day["items"]) for day in month["days"][:3]] == [["Friday"], ["Saturday"], []]
    assert ask(TODAY, TODAY + timedelta(days=42)).status_code == 422
    assert ask(TODAY, TODAY - timedelta(days=1)).status_code == 422


def test_hours(client: TestClient, me: SignedInUser) -> None:
    hours = client.get(f"{PLAN}/hours", headers=me.headers).json()
    assert hours == {
        "day_start": "08:00",
        "day_end": "23:00",
        "work_start": "10:00",
        "work_end": "19:00",
        "work_days": [1, 2, 3, 4, 5],
    }

    mine = {**hours, "day_end": "24:00", "work_days": [6, 5, 6]}
    saved = client.put(f"{PLAN}/hours", json=mine, headers=me.headers).json()
    assert (saved["day_end"], saved["work_days"]) == ("24:00", [5, 6])
    assert read(client, me)["gaps"][-1]["end"] == "24:00"
    for wrong in ({"day_start": "23:30", "day_end": "23:00"}, {"work_end": "09:00"}):
        response = client.put(f"{PLAN}/hours", json={**hours, **wrong}, headers=me.headers)
        assert response.status_code == 422


# ---- The other sections ----


def start_program(client: TestClient, user: SignedInUser, **values: Any) -> str:
    client.patch(
        "/api/v1/auth/me", json={"enabled_sections": ["workouts", "planner"]}, headers=user.headers
    )
    body = {"document": document(), "weekdays": EVERY_DAY, **values}
    response = client.post("/api/v1/programs", json=body, headers=user.headers)
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def test_workouts_stand_in_the_plan(client: TestClient, me: SignedInUser) -> None:
    program = start_program(client, me)

    [workout] = read(client, me)["untimed"]

    assert (workout["title"], workout["note"]) == ("Demo program", "Upper")
    assert (workout["source_section"], workout["kind"]) == ("workouts", "routine")
    assert workout["source_ref"] == f"{program}:{TODAY}"
    assert (workout["fixed_day"], workout["completion"]) == (True, "section")
    assert (workout["link"], workout["editable"]) == ("/workouts", False)
    address = f"{ITEMS}/{workout['id']}"
    # Its hour is chosen here, its day and its sets are the section's.
    assert client.patch(address, json={"start": "20:00"}, headers=me.headers).status_code == 200
    moved = client.patch(address, json={"day": on(TOMORROW)}, headers=me.headers)
    assert (moved.status_code, code(moved)) == (409, "plan_day_fixed")
    done = client.post(f"{address}/done", headers=me.headers)
    assert (done.status_code, code(done)) == (409, "plan_done_in_section")
    named = client.patch(address, json={"title": "Mine"}, headers=me.headers)
    assert (named.status_code, code(named)) == (409, "plan_field_not_editable")
    # The next workout of the program takes the same hour.
    [next_one] = read(client, me, TOMORROW)["timed"]
    assert (next_one["note"], next_one["start"]) == ("Lower", "20:00")


def test_a_logged_workout_closes_its_item(client: TestClient, me: SignedInUser) -> None:
    program = start_program(client, me)
    [item] = read(client, me)["untimed"]

    past = client.post(
        "/api/v1/sessions",
        json={"id": str(uuid.uuid4()), "program_id": program},
        headers=me.headers,
    )
    assert past.status_code == 201, past.text
    assert read(client, me)["untimed"][0]["status"] == "planned"
    finished = client.patch(
        f"/api/v1/sessions/{past.json()['id']}", json={"finished": True}, headers=me.headers
    )
    assert finished.status_code == 200, finished.text

    assert read(client, me)["untimed"][0]["status"] == "done"
    reopened = client.post(f"{ITEMS}/{item['id']}/reopen", headers=me.headers)
    assert code(reopened) == "plan_done_in_section"


def test_a_workout_leaves_with_its_program(client: TestClient, me: SignedInUser) -> None:
    program = start_program(client, me)
    [item] = read(client, me)["untimed"]
    # Taken off the plan it does not come back by itself.
    client.delete(f"{ITEMS}/{item['id']}", headers=me.headers)
    assert read(client, me)["untimed"] == []
    assert len(read(client, me, TOMORROW)["untimed"]) == 1

    client.post(f"/api/v1/programs/{program}/archive", headers=me.headers)

    assert read(client, me, TOMORROW)["untimed"] == []


def film(client: TestClient, user: SignedInUser, **values: Any) -> dict[str, Any]:
    watchlist = client.post(
        "/api/v1/watchlists", json={"name": "Demo list"}, headers=user.headers
    ).json()
    body = {"watchlist_id": watchlist["id"], "title": "Demo film", "kind": "movie", **values}
    response = client.post("/api/v1/titles", json=body, headers=user.headers)
    result: dict[str, Any] = response.json()
    return result


def plan_film(client: TestClient, user: SignedInUser, title_id: str, **values: Any) -> Any:
    body = {"title_id": title_id, "day": on(TODAY), "start": "21:00", **values}
    return client.post(f"{PLAN}/titles", json=body, headers=user.headers)


def test_a_movie_is_watched_in_its_list_too(client: TestClient, me: SignedInUser) -> None:
    title = film(client, me)
    item = plan_film(client, me, title["id"]).json()
    assert (item["source_section"], item["kind"], item["duration_min"]) == (
        "watchlist",
        "event",
        120,
    )
    assert item["link"] == f"/watchlist/{title['watchlist_id']}/titles/{title['id']}"

    def status() -> Any:
        found = client.get(f"/api/v1/titles/{title['id']}", headers=me.headers).json()
        return found["status"], found["watched_on"]

    client.post(f"{ITEMS}/{item['id']}/done", headers=me.headers)
    assert status() == ("done", on(TODAY))
    client.post(f"{ITEMS}/{item['id']}/reopen", headers=me.headers)
    assert status() == ("want", None)
    # Planned again, it moves: there is one item for a movie.
    moved = plan_film(client, me, title["id"], day=on(TOMORROW)).json()
    assert (moved["id"], moved["day"]) == (item["id"], on(TOMORROW))


def test_a_movie_marked_in_its_list_closes_the_item(client: TestClient, me: SignedInUser) -> None:
    title = film(client, me)
    plan_film(client, me, title["id"])

    client.patch(f"/api/v1/titles/{title['id']}", json={"status": "done"}, headers=me.headers)
    assert read(client, me)["timed"][0]["status"] == "done"

    second = film(client, me)
    plan_film(client, me, second["id"], start="19:00")
    client.delete(f"/api/v1/titles/{second['id']}", headers=me.headers)
    assert len(read(client, me)["timed"]) == 1


def test_an_evening_with_a_series_is_not_the_whole_series(
    client: TestClient, me: SignedInUser
) -> None:
    title = film(client, me, kind="series")
    item = plan_film(client, me, title["id"]).json()
    assert item["duration_min"] == 45

    client.post(f"{ITEMS}/{item['id']}/done", headers=me.headers)

    found = client.get(f"/api/v1/titles/{title['id']}", headers=me.headers).json()
    assert found["status"] == "want"
    again = plan_film(client, me, title["id"], day=on(TOMORROW)).json()
    assert again["id"] != item["id"]


def publish(db: Session, user: SignedInUser, ref: str = "trip-1", **values: Any) -> PlanItem:
    db.refresh(user.user)
    entry = contract.Entry(**{"title": "Shopping", "kind": PlanKind.EVENT, "day": TODAY, **values})
    item = contract.publish(db, user.user, PlanSource.STORAGE, ref, entry)
    db.commit()
    return item


def test_the_contract_updates_and_never_doubles(
    client: TestClient, me: SignedInUser, db_session: Session
) -> None:
    first = publish(db_session, me)
    publish(db_session, me, title="Shopping, 14 products")
    assert titles(read(client, me)["untimed"]) == ["Shopping, 14 products"]
    address = f"{ITEMS}/{first.id}"

    # The hour the member chose stays when the section publishes again.
    client.patch(address, json={"start": "19:30"}, headers=me.headers)
    db_session.expire_all()
    publish(db_session, me, day=TOMORROW)
    assert read(client, me)["timed"][0]["start"] == "19:30"

    client.delete(address, headers=me.headers)
    db_session.expire_all()
    publish(db_session, me)
    assert read(client, me)["timed"] == []

    publish(db_session, me, ref="trip-2")
    contract.withdraw(db_session, me.user, PlanSource.STORAGE, "trip-2")
    contract.withdraw(db_session, me.user, PlanSource.STORAGE, "no such trip")
    db_session.commit()
    assert read(client, me)["untimed"] == []

    publish(db_session, me, ref="trip-3")
    contract.finish(db_session, me.user, PlanSource.STORAGE, "trip-3")
    db_session.commit()
    assert read(client, me)["untimed"][0]["status"] == "done"


# ---- Chains ----


def test_receipts_come_after_shopping(
    client: TestClient, me: SignedInUser, db_session: Session
) -> None:
    [chain] = client.get(f"{PLAN}/chains", headers=me.headers).json()["items"]
    assert (chain["after_section"], chain["after_kind"]) == ("storage", "event")
    trip = publish(db_session, me)

    done = client.post(f"{ITEMS}/{trip.id}/done", headers=me.headers).json()

    [receipts] = done["started"]
    assert (receipts["title"], receipts["source_section"]) == ("Scan the receipts", "expenses")
    assert (receipts["day"], receipts["note"]) == (on(TODAY), "Shopping")
    # The mark was a mistake: what it started goes too.
    client.post(f"{ITEMS}/{trip.id}/reopen", headers=me.headers)
    assert titles(read(client, me)["untimed"]) == ["Shopping"]

    client.put(
        f"{PLAN}/chains/{chain['id']}",
        json={**{k: v for k, v in chain.items() if k != "id"}, "enabled": False},
        headers=me.headers,
    )
    done = client.post(f"{ITEMS}/{trip.id}/done", headers=me.headers).json()
    assert done["started"] == []


def test_own_chains(
    client: TestClient,
    me: SignedInUser,
    other: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    body = {"after_section": "errands", "section": "errands", "title": "Rest"}
    chain = client.post(f"{PLAN}/chains", json=body, headers=me.headers)
    assert chain.status_code == 201
    address = f"{PLAN}/chains/{chain.json()['id']}"

    item = add(client, me, "Cleaning", day=on(TODAY))
    [rest] = client.post(f"{ITEMS}/{item['id']}/done", headers=me.headers).json()["started"]
    # A chain does not feed itself.
    again = client.post(f"{ITEMS}/{rest['id']}/done", headers=me.headers).json()
    assert again["started"] == []
    # What it started is done already: taking the first mark back leaves it.
    client.post(f"{ITEMS}/{item['id']}/reopen", headers=me.headers)
    assert client.get(f"{ITEMS}/{rest['id']}", headers=me.headers).status_code == 200

    assert client.put(address, json=body, headers=other.headers).status_code == 404
    assert client.delete(address, headers=other.headers).status_code == 404
    monkeypatch.setenv("MAX_PLAN_CHAINS_PER_USER", "2")
    get_settings.cache_clear()
    full = client.post(f"{PLAN}/chains", json=body, headers=me.headers)
    assert (full.status_code, code(full)) == (409, "plan_chain_limit_reached")
    assert client.delete(address, headers=me.headers).status_code == 204


# ---- Offers ----


def offer(db: Session, user: SignedInUser, ref: str = "low-milk", **values: Any) -> str:
    db.refresh(user.user)
    start = datetime(2026, 1, 9, 14, 30, tzinfo=UTC)
    entry = contract.Entry(title="Shopping", kind=PlanKind.EVENT, start_at=start, duration_min=50)
    row = contract.suggest(db, user.user, PlanSource.STORAGE, ref, entry, **values)
    db.commit()
    return str(row.id)


def test_take_an_offer(client: TestClient, me: SignedInUser, db_session: Session) -> None:
    first = offer(db_session, me)
    assert offer(db_session, me) == first
    [shown] = read(client, me)["suggestions"]
    assert (shown["title"], shown["day"], shown["start"]) == ("Shopping", on(TODAY), "19:30")

    item = client.post(f"{PLAN}/suggestions/{first}/accept", json={}, headers=me.headers).json()

    assert (item["start"], item["source_section"]) == ("19:30", "storage")
    assert read(client, me)["suggestions"] == []
    again = client.post(f"{PLAN}/suggestions/{first}/accept", json={}, headers=me.headers)
    assert (again.status_code, code(again)) == (404, "plan_suggestion_not_found")


def test_an_offer_at_another_time_and_declined(
    client: TestClient, me: SignedInUser, db_session: Session
) -> None:
    moved = client.post(
        f"{PLAN}/suggestions/{offer(db_session, me)}/accept",
        json={"day": on(TOMORROW), "start": "14:00"},
        headers=me.headers,
    ).json()
    assert (moved["day"], moved["start"]) == (on(TOMORROW), "14:00")

    second = f"{PLAN}/suggestions/{offer(db_session, me, 'low-bread')}/reject"
    assert client.post(second, headers=me.headers).status_code == 204
    assert client.post(second, headers=me.headers).status_code == 404
    # The answer stands: the same offer does not come again.
    offer(db_session, me, "low-bread")
    offer(db_session, me, "old", expires_at=datetime(2026, 1, 1, tzinfo=UTC))
    assert read(client, me)["suggestions"] == []


# ---- Handing over ----


def link(client: TestClient, one: SignedInUser, two: SignedInUser) -> None:
    """They share a watchlist, one asks, the other agrees."""
    watchlist = client.post("/api/v1/watchlists", json={"name": "Ours"}, headers=one.headers).json()
    token = client.post(f"/api/v1/watchlists/{watchlist['id']}/invites", headers=one.headers).json()
    client.post(f"/api/v1/invites/{token['token']}/accept", headers=two.headers)
    asked = client.post(
        f"{PLAN}/people", json={"user_id": str(two.user.id)}, headers=one.headers
    ).json()
    assert (asked["agreed"], asked["asked_by_me"]) == (False, True)
    agreed = client.post(f"{PLAN}/people/{one.user.id}/agree", headers=two.headers).json()
    assert (agreed["agreed"], agreed["person"]["user_id"]) == (True, str(one.user.id))


def test_dinner_waits_for_shopping(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
    link(client, me, other)
    dinner = add(client, me, "Dinner", day=on(TODAY), start="19:00", kind="event")

    step = add(
        client,
        me,
        "Buy products",
        parent_id=dinner["id"],
        assignee_id=str(other.user.id),
        due_before_min=60,
    )

    assert (step["due_day"], step["due_time"], step["handover"]) == (on(TODAY), "18:00", "given")
    plan = read(client, me)
    assert (plan["timed"][0]["waits_for"], titles(plan["handed"])) == (1, ["Buy products"])
    # The other person has it at once, without what it is for.
    [theirs] = read(client, other)["untimed"]
    assert (theirs["title"], theirs["mine"], theirs["due_time"]) == ("Buy products", False, "18:00")
    assert (theirs["parent_id"], theirs["source_ref"], theirs["link"]) == (None, None, None)
    assert theirs["owner"]["display_name"] == "User A"
    assert client.get(f"{ITEMS}/{dinner['id']}", headers=other.headers).status_code == 404
    # The due time moves together with dinner.
    client.patch(f"{ITEMS}/{dinner['id']}", json={"start": "20:00"}, headers=me.headers)
    assert read(client, other)["untimed"][0]["due_time"] == "19:00"

    done = client.post(f"{ITEMS}/{step['id']}/done", headers=other.headers).json()
    assert (done["item"]["status"], done["item"]["handover"]) == ("done", "taken")
    assert read(client, me)["timed"][0]["waits_for"] == 0


def test_the_other_person_only_answers(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
    link(client, me, other)
    item = add(client, me, "Trip", day=on(TODAY), assignee_id=str(other.user.id))
    address = f"{ITEMS}/{item['id']}"

    for response in (
        client.patch(address, json={"title": "Mine now"}, headers=other.headers),
        client.patch(address, json={"start": "20:00"}, headers=other.headers),
        client.patch(address, json={"assignee_id": None}, headers=other.headers),
        client.post(f"{address}/skip", headers=other.headers),
        client.post(f"{address}/postpone", json={"to": "later"}, headers=other.headers),
        client.delete(address, headers=other.headers),
        client.post(f"{address}/answer", json={"take": True}, headers=me.headers),
        client.post(ITEMS, json={"title": "Step", "parent_id": item["id"]}, headers=other.headers),
    ):
        assert (response.status_code, code(response)) == (403, "plan_not_owner")

    assert (
        client.post(f"{address}/answer", json={"take": True}, headers=other.headers).status_code
        == 204
    )
    assert client.get(address, headers=me.headers).json()["handover"] == "taken"
    client.post(
        f"{address}/answer", json={"take": False, "note": "Away today"}, headers=other.headers
    )
    # Back in the owner's plan, with the reason.
    [back] = read(client, me)["untimed"]
    assert (back["handover"], back["handover_note"]) == ("declined", "Away today")
    assert read(client, other)["untimed"] == []
    assert client.get(address, headers=other.headers).status_code == 404
    # Asked again, then taken back.
    client.patch(address, json={"assignee_id": str(other.user.id)}, headers=me.headers)
    assert len(read(client, other)["untimed"]) == 1
    client.patch(address, json={"assignee_id": None}, headers=me.headers)
    assert read(client, other)["untimed"] == []


def test_nobody_puts_items_into_a_strangers_plan(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
    person = str(other.user.id)
    stranger = client.post(f"{PLAN}/people", json={"user_id": person}, headers=me.headers)
    assert (stranger.status_code, code(stranger)) == (404, "person_not_found")
    for address in (f"{PLAN}/people/{person}/agree", f"{PLAN}/people/{person}"):
        method = client.post if address.endswith("agree") else client.delete
        missing = method(address, headers=me.headers)
        assert (missing.status_code, code(missing)) == (404, "plan_person_not_linked")

    watchlist = client.post("/api/v1/watchlists", json={"name": "Ours"}, headers=me.headers).json()
    token = client.post(f"/api/v1/watchlists/{watchlist['id']}/invites", headers=me.headers).json()
    client.post(f"/api/v1/invites/{token['token']}/accept", headers=other.headers)
    known = client.get(f"{PLAN}/people/known", headers=me.headers).json()
    assert [row["user_id"] for row in known["items"]] == [person]
    client.post(f"{PLAN}/people", json={"user_id": person}, headers=me.headers)
    # Asked, not agreed: only the asked one may agree.
    body = {"title": "Trip", "assignee_id": person}
    early = client.post(ITEMS, json=body, headers=me.headers)
    assert (early.status_code, code(early)) == (404, "plan_person_not_linked")
    own = client.post(f"{PLAN}/people/{person}/agree", headers=me.headers)
    assert own.status_code == 404
    # Asking back is an answer.
    back = client.post(
        f"{PLAN}/people", json={"user_id": str(me.user.id)}, headers=other.headers
    ).json()
    assert back["agreed"] is True
    assert client.get(f"{PLAN}/people/known", headers=me.headers).json()["total"] == 0


def test_parting_gives_everything_back(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
    link(client, me, other)
    add(client, me, "Trip", day=on(TODAY), assignee_id=str(other.user.id))

    assert client.delete(f"{PLAN}/people/{me.user.id}", headers=other.headers).status_code == 204

    assert client.get(f"{PLAN}/people", headers=me.headers).json()["items"] == []
    [back] = read(client, me)["untimed"]
    assert (back["assignee"], back["handover"]) == (None, None)


def test_steps(client: TestClient, me: SignedInUser) -> None:
    trip = add(client, me, "Trip", day=on(TODAY), start="19:00")
    step = add(client, me, "Pack", parent_id=trip["id"])
    assert step["day"] == on(TODAY)

    deeper = client.post(ITEMS, json={"title": "Bag", "parent_id": step["id"]}, headers=me.headers)
    assert (deeper.status_code, code(deeper)) == (409, "plan_step_of_step")
    client.patch(f"{ITEMS}/{trip['id']}", json={"day": on(TOMORROW)}, headers=me.headers)
    assert client.get(f"{ITEMS}/{step['id']}", headers=me.headers).json()["day"] == on(TOMORROW)
    client.delete(f"{ITEMS}/{trip['id']}", headers=me.headers)
    assert client.get(f"{ITEMS}/{step['id']}", headers=me.headers).status_code == 404


# ---- Isolation ----


def test_another_member_sees_and_changes_nothing(
    client: TestClient, me: SignedInUser, other: SignedInUser, db_session: Session
) -> None:
    item = add(client, me, "Secret", day=on(TODAY))
    add(client, me, "Secret, some day")
    title = film(client, me)
    suggestion = offer(db_session, me)
    address = f"{ITEMS}/{item['id']}"

    requests = [
        client.get(address, headers=other.headers),
        client.patch(address, json={"title": "Mine"}, headers=other.headers),
        client.delete(address, headers=other.headers),
        client.post(f"{address}/done", headers=other.headers),
        client.post(f"{address}/reopen", headers=other.headers),
        client.post(f"{address}/skip", headers=other.headers),
        client.post(f"{address}/postpone", json={"to": "later"}, headers=other.headers),
        client.post(f"{address}/answer", json={"take": True}, headers=other.headers),
        client.post(ITEMS, json={"title": "x", "parent_id": item["id"]}, headers=other.headers),
        client.put(
            f"{PLAN}/day/{TODAY}/arrangement",
            json={"placed": [{"item_id": item["id"], "start": "20:00"}]},
            headers=other.headers,
        ),
        client.post(f"{PLAN}/suggestions/{suggestion}/accept", json={}, headers=other.headers),
        client.post(f"{PLAN}/suggestions/{suggestion}/reject", headers=other.headers),
        plan_film(client, other, title["id"]),
    ]
    assert {response.status_code for response in requests} == {404}

    theirs = read(client, other)
    assert (theirs["total"], theirs["questions"], theirs["suggestions"]) == (0, [], [])
    assert client.get(ITEMS, headers=other.headers).json()["total"] == 0
    draft = client.post(f"{PLAN}/day/{TODAY}/draft", headers=other.headers).json()
    assert (draft["placed"], draft["left"]) == ([], [])
    calendar = client.get(
        f"{PLAN}/calendar",
        params={"from": on(TODAY), "to": on(TODAY)},
        headers=other.headers,
    ).json()
    assert calendar["days"][0]["items"] == []
    assert client.get(address, headers=me.headers).json() == item


def test_a_section_turned_off_brings_nothing(
    client: TestClient, me: SignedInUser, db_session: Session
) -> None:
    start_program(client, me)
    assert len(read(client, me)["untimed"]) == 1
    db_session.refresh(me.user)
    set_enabled_sections(db_session, me.user, [Section.PLANNER])
    db_session.commit()

    assert read(client, me)["untimed"] == []
