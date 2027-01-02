"""The plan of the day through the API: items, days, the other sections and handing
over. The clock stands still; made-up data only."""

import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import PlanItem
from app.models.planner import PlanAuthor, PlanKind, PlanSource
from app.services import local_dates
from app.services import titles as films
from app.services.errands import errands, repeats
from app.services.friends import befriend
from app.services.planner import contract, items
from app.services.planner import day as days
from app.services.planner.film_names import refresh_names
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
CLOCKS = (days, items, contract, local_dates, errands, repeats, films)


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


@pytest.fixture(autouse=True)
def clock(monkeypatch: pytest.MonkeyPatch) -> Clock:
    """Friday noon in Almaty; `clock("20:30")` moves it."""

    def _set(text: str, day: date = TODAY) -> None:
        hour, minute = map(int, text.split(":"))
        now = datetime(day.year, day.month, day.day, hour, minute, tzinfo=ZoneInfo(ZONE))
        for module in CLOCKS:
            monkeypatch.setattr(module, "utc_now", lambda: now.astimezone(UTC))

    _set("12:00")
    return _set


@pytest.fixture
def me(client: TestClient, user_a: SignedInUser) -> SignedInUser:
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user_a.headers)
    return user_a


@pytest.fixture
def other(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> SignedInUser:
    """A friend of `me`."""
    client.patch("/api/v1/auth/me", json={"timezone": ZONE}, headers=user_b.headers)
    befriend(db_session, user_a.user.id, user_b.user)
    db_session.commit()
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


def work(client: TestClient, user: SignedInUser, start: str = "10:00", end: str = "19:00") -> Any:
    """An errand that only takes up its hours today."""
    body = {"title": "Work", "date": on(TODAY), "time": start, "end": end, "busy": True}
    response = client.post("/api/v1/personal/errands", json=body, headers=user.headers)
    assert response.status_code == 201, response.text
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
    # The plan is not a section, but what is written down there is kept in one: it turns on.
    profile = client.get("/api/v1/auth/me", headers=me.headers).json()
    assert profile["enabled_sections"] == ["personal"]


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
    monkeypatch.setenv("MAX_OPEN_ERRANDS", "1")
    get_settings.cache_clear()
    add(client, me)

    response = client.post(ITEMS, json={"title": "Second"}, headers=me.headers)

    assert (response.status_code, code(response)) == (409, "errand_limit_reached")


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
    work(client, me)
    add(client, me, "Movie", day=on(TODAY), start="21:00", duration_min=120, kind="event")
    add(client, me, "Wardrobe", duration_min=60)
    add(client, me, "Call at work", day=on(TODAY), start="15:00", kind="reminder")

    plan = read(client, me)

    # Work until 19:00, a movie from 21:00; noon is inside work, a reminder takes no time.
    assert titles(plan["timed"]) == ["Work", "Call at work", "Movie"]
    # It is not among the things to do.
    assert (plan["timed"][0]["kind"], plan["total"]) == ("work", 2)
    [gap] = plan["gaps"]
    assert (gap["start"], gap["end"], gap["minutes"]) == ("19:00", "21:00", 120)
    assert (gap["fits_title"], gap["fits_start"]) == ("Wardrobe", "19:15")
    # Saturday is free, a past day has no free time.
    weekend = read(client, me, TOMORROW)
    assert (weekend["timed"], weekend["now"]) == ([], None)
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


def test_work_is_several_errands_a_day(client: TestClient, me: SignedInUser) -> None:
    work(client, me, "08:00", "13:00")
    work(client, me, "17:00", "21:00")

    gaps = [(gap["start"], gap["end"]) for gap in read(client, me)["gaps"]]

    # The free time starts with the end of the first part, not with now.
    assert gaps == [("13:00", "17:00"), ("21:00", "23:00")]


def test_postpone(client: TestClient, me: SignedInUser, clock: Clock) -> None:
    work(client, me)
    item = add(client, me, day=on(TODAY), start="09:00", window="morning")
    address = f"{ITEMS}/{item['id']}/postpone"

    later = client.post(address, json={"to": "later"}, headers=me.headers).json()
    # The morning is over: the first free time after work.
    assert (later["day"], later["start"]) == (on(TODAY), "19:15")
    tomorrow = client.post(address, json={"to": "tomorrow"}, headers=me.headers).json()
    assert (tomorrow["day"], tomorrow["start"]) == (on(TOMORROW), "19:15")
    assert client.post(address, json={"to": "someday"}, headers=me.headers).json()["day"] is None
    # The usual hours end at eleven, and any hour will do when they are over.
    clock("22:50")
    night = client.post(address, json={"to": "later"}, headers=me.headers).json()
    assert (night["day"], night["start"]) == (on(TODAY), "23:00")
    clock("23:45")
    late = client.post(address, json={"to": "later"}, headers=me.headers)
    assert (late.status_code, code(late)) == (409, "plan_no_free_time")


def test_a_draft_changes_nothing_until_it_is_accepted(client: TestClient, me: SignedInUser) -> None:
    work(client, me)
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
    assert titles(read(client, me)["timed"]) == ["Work"]

    kept = [{"item_id": draft["placed"][1]["item"]["id"], "start": "20:15"}]
    plan = client.put(
        f"{PLAN}/day/{TODAY}/arrangement", json={"placed": kept}, headers=me.headers
    ).json()
    assert [(row["title"], row["start"]) for row in plan["timed"]] == [
        ("Work", "10:00"),
        ("Due", "20:15"),
    ]


def test_the_night_is_taken_only_when_the_usual_hours_are_full(
    client: TestClient, me: SignedInUser
) -> None:
    add(client, me, "All day", day=on(TOMORROW), start="08:00", duration_min=880, kind="event")
    for title, minutes in (("Early", 120), ("Late", 50), ("Endless", 600)):
        add(client, me, title, day=on(TOMORROW), duration_min=minutes)

    draft = client.post(f"{PLAN}/day/{TOMORROW}/draft", headers=me.headers).json()

    # The late evening first, then what is left of the night.
    assert [(row["item"]["title"], row["start"]) for row in draft["placed"]] == [
        ("Early", "00:00"),
        ("Late", "23:00"),
    ]
    assert titles(draft["left"]) == ["Endless"]


def test_the_draft_of_a_day_that_is_over(
    client: TestClient, me: SignedInUser, clock: Clock
) -> None:
    past = client.post(f"{PLAN}/day/{TODAY - timedelta(days=1)}/draft", headers=me.headers)
    assert (past.status_code, code(past)) == (409, "plan_past_day")
    clock("23:45")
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
        # For clients that still ask: work is an errand now.
        "work_start": "10:00",
        "work_end": "19:00",
        "work_days": [],
    }

    saved = client.put(
        f"{PLAN}/hours", json={"day_start": "07:00", "day_end": "24:00"}, headers=me.headers
    ).json()
    assert (saved["day_start"], saved["day_end"]) == ("07:00", "24:00")
    older = {**saved, "work_start": "09:00", "work_days": [5, 6]}
    assert client.put(f"{PLAN}/hours", json=older, headers=me.headers).json() == saved
    plan = read(client, me)
    assert (plan["work"], [gap["start"] for gap in plan["gaps"]]) == (None, ["12:00"])
    assert plan["gaps"][-1]["end"] == "24:00"
    wrong = {**hours, "day_start": "23:30", "day_end": "23:00"}
    response = client.put(f"{PLAN}/hours", json=wrong, headers=me.headers)
    assert response.status_code == 422


# ---- The other sections ----


def start_program(client: TestClient, user: SignedInUser, **values: Any) -> str:
    client.patch("/api/v1/auth/me", json={"enabled_sections": ["workouts"]}, headers=user.headers)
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


def test_a_workout_named_as_its_program_is_named_once(client: TestClient, me: SignedInUser) -> None:
    named = document()
    for workout in named["workouts"]:
        workout["name"] = named["name"]
    named["workouts"] = named["workouts"][:1]
    start_program(client, me, document=named)
    [workout] = read(client, me)["untimed"]
    assert (workout["title"], workout["note"]) == ("Demo program", "")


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
    # The hour can be left open, for another movie from the start.
    body = {"title_id": title["id"], "day": on(TODAY)}
    loose = client.post(f"{PLAN}/titles", json=body, headers=me.headers).json()
    assert (loose["id"], loose["day"], loose["start"]) == (item["id"], on(TODAY), None)
    other = {"title_id": film(client, me, title="Another")["id"], "day": on(TODAY), "start": None}
    client.post(f"{PLAN}/titles", json=other, headers=me.headers)
    assert titles(read(client, me)["untimed"]) == [loose["title"], "Another"]


def test_a_movie_marked_in_its_list_closes_the_item(client: TestClient, me: SignedInUser) -> None:
    title = film(client, me)
    plan_film(client, me, title["id"])

    client.patch(f"/api/v1/titles/{title['id']}", json={"status": "done"}, headers=me.headers)
    assert read(client, me)["timed"][0]["status"] == "done"

    second = film(client, me)
    plan_film(client, me, second["id"], start="19:00")
    client.delete(f"/api/v1/titles/{second['id']}", headers=me.headers)
    assert len(read(client, me)["timed"]) == 1


def test_a_film_gone_from_its_list_leaves_the_plan(
    client: TestClient, me: SignedInUser, db_session: Session
) -> None:
    watched, some_day = film(client, me), film(client, me)
    item = plan_film(client, me, watched["id"]).json()
    client.post(f"{ITEMS}/{item['id']}/done", headers=me.headers)
    later = plan_film(client, me, some_day["id"]).json()
    client.patch(f"{ITEMS}/{later['id']}", json={"day": None}, headers=me.headers)

    # Renamed in the list, renamed here: the names are TMDB's and must not outlive it.
    client.patch(f"/api/v1/titles/{some_day['id']}", json={"title": "Other"}, headers=me.headers)
    assert refresh_names(db_session) == 2
    assert client.get(f"{ITEMS}/{later['id']}", headers=me.headers).json()["title"] == "Other"

    client.delete(f"/api/v1/titles/{some_day['id']}", headers=me.headers)
    assert client.get(ITEMS, headers=me.headers).json()["items"] == []
    # A day nobody opens is looked after by the daily job.
    client.delete(f"/api/v1/titles/{watched['id']}", headers=me.headers)
    refresh_names(db_session)
    assert client.get(f"{ITEMS}/{item['id']}", headers=me.headers).status_code == 404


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

    publish(db_session, me, ref="trip-3")
    contract.finish(db_session, me.user, PlanSource.STORAGE, "trip-3")
    db_session.commit()
    assert read(client, me)["untimed"][0]["status"] == "done"


# ---- Chains: gone, but a client that still shows them keeps working ----


def test_nothing_starts_a_chain_any_more(
    client: TestClient,
    me: SignedInUser,
    other: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    read(client, me)
    assert client.get(f"{PLAN}/chains", headers=me.headers).json()["items"] == []
    body = {"after_section": "personal", "section": "personal", "title": "Rest"}
    chain = client.post(f"{PLAN}/chains", json=body, headers=me.headers)
    assert chain.status_code == 201
    address = f"{PLAN}/chains/{chain.json()['id']}"

    item = add(client, me, "Cleaning", day=on(TODAY))
    done = client.post(f"{ITEMS}/{item['id']}/done", headers=me.headers).json()
    assert done["started"] == []
    assert titles(read(client, me)["untimed"]) == ["Cleaning"]

    assert client.put(address, json=body, headers=other.headers).status_code == 404
    assert client.delete(address, headers=other.headers).status_code == 404
    assert client.get(f"{PLAN}/chains", headers=other.headers).json()["items"] == []
    off = client.put(address, json={**body, "enabled": False}, headers=me.headers).json()
    assert off["enabled"] is False
    monkeypatch.setenv("MAX_PLAN_CHAINS_PER_USER", "1")
    get_settings.cache_clear()
    full = client.post(f"{PLAN}/chains", json=body, headers=me.headers)
    assert (full.status_code, code(full)) == (409, "plan_chain_limit_reached")
    assert client.delete(address, headers=me.headers).status_code == 204


@pytest.mark.parametrize("section", ["watchlist", "workouts", "storage"])
def test_what_a_chain_once_brought_stays(
    client: TestClient, me: SignedInUser, db_session: Session, section: str
) -> None:
    entry = contract.Entry(title="Next", day=TODAY, created_by=PlanAuthor.CHAIN)
    item = contract.publish(db_session, me.user, PlanSource(section), "chain:1", entry)
    db_session.commit()

    # The section has no record of it, and it stays all the same.
    assert "Next" in titles(read(client, me)["untimed"])
    client.post(f"{ITEMS}/{item.id}/done", headers=me.headers)
    client.post(f"{ITEMS}/{item.id}/reopen", headers=me.headers)
    assert "Next" in titles(read(client, me)["untimed"])


# ---- Handing over ----


def test_dinner_waits_for_shopping(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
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
    # Nor when that starts.
    assert (theirs["parent_id"], theirs["due_before_min"]) == (None, None)
    # An errand they were given is in their section too.
    assert theirs["link"].startswith("/personal/errands/")
    assert theirs["owner"]["display_name"] == "User A"
    assert client.get(f"{ITEMS}/{dinner['id']}", headers=other.headers).status_code == 404
    # The due time moves together with dinner.
    client.patch(f"{ITEMS}/{dinner['id']}", json={"start": "20:00"}, headers=me.headers)
    assert read(client, other)["untimed"][0]["due_time"] == "19:00"

    done = client.post(f"{ITEMS}/{step['id']}/done", headers=other.headers).json()
    assert (done["item"]["status"], done["item"]["handover"]) == ("done", "taken")
    assert read(client, me)["timed"][0]["waits_for"] == 0


def test_a_friend_marks_a_film_but_not_over_the_list(
    client: TestClient, me: SignedInUser, other: SignedInUser, clock: Clock
) -> None:
    title = film(client, me)
    item = plan_film(client, me, title["id"]).json()
    address = f"{ITEMS}/{item['id']}"
    client.patch(address, json={"assignee_id": str(other.user.id)}, headers=me.headers)

    def watched_on() -> Any:
        found = client.get(f"/api/v1/titles/{title['id']}", headers=me.headers).json()
        return found["watched_on"]

    # Their own mark they take back.
    client.post(f"{address}/done", headers=other.headers)
    assert watched_on() == on(TODAY)
    assert client.post(f"{address}/reopen", headers=other.headers).status_code == 200
    assert watched_on() is None

    # A member's mark is not theirs to touch.
    seen = {"status": "done", "watched_on": "2026-01-02"}
    client.patch(f"/api/v1/titles/{title['id']}", json=seen, headers=me.headers)
    clock("13:00")
    assert read(client, me)["handed"][0]["status"] == "done"
    refused = client.post(f"{address}/reopen", headers=other.headers)
    assert (refused.status_code, code(refused)) == (403, "plan_not_owner")
    assert watched_on() == "2026-01-02"
    assert client.post(f"{address}/reopen", headers=me.headers).status_code == 200


def test_a_film_planned_again_is_the_members_own(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
    title = film(client, me)
    address = f"{ITEMS}/{plan_film(client, me, title['id']).json()['id']}"
    client.patch(address, json={"assignee_id": str(other.user.id)}, headers=me.headers)
    # Only moved, it stays with the friend.
    assert plan_film(client, me, title["id"], start="20:00").json()["handover"] == "given"
    client.delete(address, headers=me.headers)

    again = plan_film(client, me, title["id"]).json()
    assert (again["assignee"], again["handover"]) == (None, None)
    assert client.get(address, headers=other.headers).status_code == 404
    assert read(client, other)["timed"] == []


def test_a_third_person_gets_nothing(
    client: TestClient,
    me: SignedInUser,
    other: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    third = sign_in("third@example.org", username="third_one")
    item = add(client, me, "Trip", day=on(TODAY), assignee_id=str(other.user.id))
    address = f"{ITEMS}/{item['id']}"
    missing = client.get(f"{ITEMS}/{uuid.uuid4()}", headers=third.headers)
    for response in (
        client.get(address, headers=third.headers),
        client.post(f"{address}/done", headers=third.headers),
        client.post(f"{address}/answer", json={"take": True}, headers=third.headers),
    ):
        # The same answer as for what does not exist.
        assert (response.status_code, response.json()) == (404, missing.json())
    # To a friend's friend it cannot be handed.
    body = {"assignee_id": str(third.user.id)}
    refused = client.patch(address, json=body, headers=me.headers)
    assert (refused.status_code, code(refused)) == (404, "person_not_found")


def test_the_other_person_only_answers(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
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
        client.put(
            f"{PLAN}/day/{TODAY}/arrangement",
            json={"placed": [{"item_id": item["id"], "start": "20:00"}]},
            headers=other.headers,
        ),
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


def test_only_a_friend_can_be_handed_an_item(
    client: TestClient,
    me: SignedInUser,
    other: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    stranger = sign_in("someone@example.org", username="someone_else")
    listed = client.get(f"{PLAN}/people", headers=me.headers).json()
    assert [row["user_id"] for row in listed["items"]] == [str(other.user.id)]

    for giver, person in ((me, stranger), (stranger, me)):
        body = {"title": "Trip", "assignee_id": str(person.user.id)}
        refused = client.post(ITEMS, json=body, headers=giver.headers)
        assert (refused.status_code, code(refused)) == (404, "person_not_found")
    assert client.get(f"{PLAN}/people", headers=stranger.headers).json()["total"] == 0


def test_items_return_to_their_owners_when_friends_part(
    client: TestClient, me: SignedInUser, other: SignedInUser
) -> None:
    mine = add(client, me, "Trip", day=on(TODAY), assignee_id=str(other.user.id))
    add(client, other, "Photos", day=on(TODAY), assignee_id=str(me.user.id))

    parted = client.delete(f"/api/v1/friends/{other.user.id}", headers=me.headers)
    assert parted.status_code == 204

    [back] = read(client, me)["untimed"]
    assert (back["id"], back["assignee"], back["handover"]) == (mine["id"], None, None)
    assert [item["title"] for item in read(client, other)["untimed"]] == ["Photos"]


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
        plan_film(client, other, title["id"]),
    ]
    assert {response.status_code for response in requests} == {404}

    theirs = read(client, other)
    assert (theirs["total"], theirs["questions"], theirs["handed"]) == (0, [], [])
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
    set_enabled_sections(db_session, me.user, [])
    db_session.commit()

    assert read(client, me)["untimed"] == []
