"""A connected assistant in every section: what it is told, what it may change, what it asks
first, and that it never reaches another member or a name from TMDB. Everything is made up."""

import json
import re
from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import FeedbackMessage, Locale
from app.models.common import utc_now
from app.services.assistants import tools
from app.services.assistants.access import OPERATIONS
from app.services.assistants.guide import SECTIONS, full_guide
from tests.assistants import (
    EVERY_SECTION,
    NOBODY,
    Headers,
    after_a_yes,
    ask,
    befriend,
    connect,
    delete,
    film,
    key_of,
    offered,
    send,
    switch,
    use,
)
from tests.conftest import SignedInUser
from tests.training import document as demo_program


@pytest.fixture
def client(
    make_client: Callable[[], TestClient], auth_settings: None, db_session: Session
) -> TestClient:
    return make_client()


@pytest.fixture
def key(client: TestClient, user_a: SignedInUser) -> Headers:
    return key_of(client, user_a)


# ---- Sections on and off ----


def test_a_section_that_is_off_is_closed(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    use(client, key, "health_log_weight", day="2026-12-01", weight_kg=70.5)
    switch(client, user_a, "workouts")
    for tool, arguments in (
        ("health_weights", {}),
        ("health_log_weight", {"day": "2026-12-02", "weight_kg": 71}),
        ("get_overview", {}),
        ("home_add_item", {"name": "Rice"}),
        ("errands_add", {"title": "Sneaky"}),
        # Kept in Errands, though it is the plan's own tool.
        ("plan_add", {"title": "Sneaky"}),
        ("watchlists_plan_entry", {"title_id": NOBODY, "day": "2099-01-01", "start": "20:00"}),
        ("delete", {"what": "weight", "id": "2026-12-01"}),
    ):
        refused = ask(client, key, tool, **arguments)
        assert refused.status_code == 403, (tool, refused.text)
        assert refused.json()["error"]["code"] == "section_off", tool
        assert "switch_section" in refused.json()["meaning"], tool
    assert use(client, key, "workouts_programs")["total"] == 0
    # Nothing has switched itself on, and nothing was lost.
    assert send(client, user_a, "GET", "/auth/me")["enabled_sections"] == ["workouts"]
    switch(client, user_a, "health")
    assert use(client, key, "health_weights")["total"] == 1


def test_a_section_is_switched_after_a_yes(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    created = connect(client, user_a)
    key = {"Authorization": f"Bearer {created['key']}"}
    switch(client, user_a, "workouts")
    switch(client, user_b, "workouts")
    before = send(client, user_a, "GET", "/auth/me")
    asked = use(client, key, "switch_section", section="health", on=True)
    assert (asked["switch"], asked["on_now"]) == ("on", ["workouts"])
    assert ask(client, key, "health_weights").status_code == 403
    # A yes to one section is not a yes to another.
    other = {"section": "expenses", "on": True, "confirm": asked["confirm"]}
    assert use(client, key, "switch_section", **other)["changed"] is False

    yes = {"section": "health", "on": True, "confirm": asked["confirm"]}
    done = use(client, key, "switch_section", **yes)
    assert {*done["on_now"]} == {"workouts", "health"} and done["changed"] is True
    # It works at once, in the same talk.
    assert use(client, key, "health_weights")["total"] == 0
    # There is nothing to ask about what is so already.
    assert "confirm" not in use(client, key, "switch_section", section="health", on=True)
    off = after_a_yes(client, key, "switch_section", section="workouts", on=False)
    assert off["on_now"] == ["health"]

    # Nothing else of the profile has changed or was told.
    after = send(client, user_a, "GET", "/auth/me")
    apart = {"enabled_sections", "updated_at"}
    assert {name for name, one in after.items() if one != before[name]} <= apart
    assert user_a.user.email not in json.dumps([asked, done, off])
    for wrong in ({"section": "profile", "on": True}, {"section": "health", "on": "no"}):
        assert ask(client, key, "switch_section", **wrong).status_code == 422
    sneaky = {"section": "health", "on": True, "display_name": "Mine"}
    assert ask(client, key, "switch_section", **sneaky).status_code == 422
    assert send(client, user_b, "GET", "/auth/me")["enabled_sections"] == ["workouts"]

    path = f"/assistant/connections/{created['connection']['id']}/actions"
    done = [one["operation"] for one in send(client, user_a, "GET", path)["items"]]
    assert done == ["switch_section_off", "switch_section_on"]


def test_the_guide_says_which_sections_are_on(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    switch(client, user_a, "health")
    told = use(client, key, "read_guide")
    assert "On: plan, health\n" in told["guide"] and "Off: expenses, personal" in told["guide"]
    assert told["today"] == utc_now().date().isoformat()
    assert "plan_draft" in use(client, key, "read_guide", section="plan")["guide"]
    assert ask(client, key, "read_guide", section="profile").status_code == 422


def test_every_tool_is_in_order(client: TestClient, key: Headers, user_a: SignedInUser) -> None:
    listed = offered(client, key)
    assert len(listed) == len(tools.TOOLS) == len({tool.name for tool in tools.TOOLS})
    # Some services take no more tools at once.
    assert len(listed) <= 128
    for name, tool in listed.items():
        schema = tool["input_schema"]
        assert set(schema.get("required", [])) <= set(schema["properties"]), name
        for hidden in ("person_id", "assignee_id", "made_at"):
            assert f'"{hidden}":' not in json.dumps(schema).replace(" ", ""), (name, hidden)
    for tool in tools.TOOLS:
        one = listed[tool.name]
        assert one["changes"] is not tool.reads
        assert ("confirm" in one["input_schema"]["properties"]) == (tool.asks is not None)
        if tool.asks:
            assert one["changes"]
    # A tool tells its arguments apart only when no two places share a name.
    for operation in client.get("/openapi.json").json()["paths"].values():
        for one in operation.values():
            if one.get("operationId") in OPERATIONS:
                names = [found["name"] for found in one.get("parameters", [])]
                assert len(names) == len(set(names))


# ---- The guide ----


@pytest.mark.parametrize("locale", list(Locale))
def test_every_section_has_a_guide_with_tools_that_exist(locale: Locale) -> None:
    names = {tool.name for tool in tools.TOOLS}
    prefixes = ("plan_", "errands_", "home_", "workouts_", "health_", "watchlists_")
    for section in SECTIONS:
        guide = full_guide(locale, SECTIONS, section)
        assert "{{" not in guide
        named = [one for one in guide.split("`")[1::2] if one.startswith(prefixes)]
        assert set(named) <= names, (section, set(named) - names)
        assert named or section == "expenses"
    general = full_guide(locale, SECTIONS)
    assert "{{" not in general
    words = {f"{prefix}…" for prefix in prefixes}
    known = (*SECTIONS, "section", "what", "-", *words)
    assert {one for one in general.split("`")[1::2] if one not in known} <= names
    # A program with an old list of tools learns from here what it does not have.
    assert words <= set(general.split("`")[1::2])


# ---- The plan and errands ----


def test_a_name_from_tmdb_is_never_told(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    """The terms of TMDB forbid its data to AI applications: whatever is asked, by every tool
    that can show an entry of a watchlist."""
    watchlist, entry = film(client, user_a)
    today = utc_now().date().isoformat()
    answers = [
        use(client, key, "watchlists"),
        use(client, key, "watchlists_find", watchlist_id=watchlist),
        use(client, key, "watchlists_find", watchlist_id=watchlist, words="secretname"),
        use(client, key, "watchlists_change_entry", title_id=entry, note="By the sea"),
        use(client, key, "watchlists_change_entry", title_id=entry, my_rating=8),
        use(client, key, "watchlists_change_entry", title_id=entry, my_rating=None),
        use(
            client,
            key,
            "watchlists_add_entry",
            watchlist_id=watchlist,
            title="secretname",
            kind="movie",
        ),
        use(client, key, "delete", what="watchlist_entry", id=entry),
    ]
    planned = use(client, key, "watchlists_plan_entry", title_id=entry, day=today, start="20:00")
    answers += [
        planned,
        use(client, key, "plan_day"),
        use(client, key, "plan_calendar", **{"from": today, "to": today}),
        use(client, key, "plan_item", item_id=planned["id"]),
        use(client, key, "plan_draft", day=today),
        use(client, key, "plan_change", item_id=planned["id"], start="21:00"),
        use(client, key, "plan_postpone", item_id=planned["id"], to="tomorrow"),
        use(client, key, "plan_mark", item_id=planned["id"], action="skip"),
        use(client, key, "delete", what="plan_item", id=planned["id"]),
    ]
    for answer in answers:
        # Random ids and parts of a second may hold any digits.
        text = re.sub(r"[0-9a-f]{8}-[0-9a-f-]{27}|\.\d+z", "", json.dumps(answer).lower())
        # The name as the member has said it is theirs; it never comes back in an entry.
        assert "secretname" not in text and "1987" not in text and "4242" not in text, answer
    assert planned["hidden"] == "title_from_tmdb" and planned["start"] == "20:00"
    [found] = answers[2]["items"]
    assert (found["hidden"], found["id"], found["status"]) == ("title_from_tmdb", entry, "want")
    assert answers[3]["note"] == "By the sea"
    assert answers[4]["my_rating"] == 8 and answers[5]["my_rating"] is None
    assert answers[6]["added"] is False and answers[6]["here_already"] == 1


def test_an_entry_by_the_words_of_the_member(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    watchlist, _ = film(client, user_a)
    made = use(
        client,
        key,
        "watchlists_add_entry",
        watchlist_id=watchlist,
        title="Grandpa's tape",
        kind="movie",
        status="done",
        my_rating=9,
    )
    entry = made["entry"]
    # Written by hand, so its name is the member's own.
    assert (entry["title"], entry["my_rating"]) == ("Grandpa's tape", 9)
    assert entry["watched_on"] == utc_now().date().isoformat()
    twice = {"watchlist_id": watchlist, "title": "grandpa", "kind": "movie"}
    assert use(client, key, "watchlists_add_entry", **twice)["added"] is False
    assert use(client, key, "watchlists_add_entry", **twice, even_so=True)["added"] is True
    assert ask(client, key, "watchlists_find", watchlist_id=watchlist, words="g").status_code == 422
    done = use(client, key, "watchlists_find", watchlist_id=watchlist, status=["done", "now"])
    assert done["total"] == 1

    label = use(
        client, key, "watchlists_save_label", action="add", watchlist_id=watchlist, name="Old"
    )
    use(client, key, "watchlists_change_entry", title_id=entry["id"], label_ids=[label["id"]])
    assert (
        use(client, key, "watchlists_labels", watchlist_id=watchlist)["items"][0]["name"] == "Old"
    )
    delete(client, key, "watchlist_label", label["id"])
    delete(client, key, "watchlist_entry", entry["id"])

    theirs, other = film(client, user_b)
    for name, arguments in (
        ("watchlists_find", {"watchlist_id": theirs}),
        ("watchlists_add_entry", {"watchlist_id": theirs, "title": "Mine", "kind": "movie"}),
        ("watchlists_change_entry", {"title_id": other, "note": "mine"}),
        ("watchlists_save", {"action": "rename", "watchlist_id": theirs, "name": "Mine"}),
        ("watchlists_labels", {"watchlist_id": theirs}),
        ("delete", {"what": "watchlist_entry", "id": other}),
    ):
        assert ask(client, key, name, **arguments).status_code == 404, name


def test_the_plan_tells_only_of_sections_that_are_on(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    """A planned movie stays in the plan when Watchlists are switched off."""
    today = utc_now().date().isoformat()
    _, entry = film(client, user_a)
    item = use(client, key, "watchlists_plan_entry", title_id=entry, day=today, start="23:00")
    use(client, key, "errands_add", title="See the dentist", date=today, time="10:00")
    switch(client, user_a, "health")
    answers = [
        use(client, key, "plan_day"),
        use(client, key, "plan_calendar", **{"from": today, "to": today}),
        use(client, key, "plan_someday"),
        use(client, key, "plan_draft", day=today),
    ]
    shown = ask(client, key, "plan_item", item_id=item["id"])
    answers += [shown.json()] if shown.status_code == 200 else []
    for answer in answers:
        text = json.dumps(answer)
        for word in ("dentist", "Secretname", "watchlist", "personal"):
            assert word not in text, (word, answer)
    for tool, more in (
        ("plan_mark", {"item_id": item["id"], "action": "skip"}),
        ("plan_postpone", {"item_id": item["id"], "to": "tomorrow"}),
        ("plan_change", {"item_id": item["id"], "start": "12:00"}),
        ("plan_arrange", {"day": today, "placed": [{"item_id": item["id"], "start": "12:00"}]}),
        ("give_to_friend", {"what": "plan_item", "id": item["id"], "friend": "anyone"}),
        ("answer_friend", {"what": "plan_item", "id": item["id"], "take": False}),
        ("delete", {"what": "plan_item", "id": item["id"]}),
    ):
        refused = ask(client, key, tool, **more)
        assert refused.status_code in (403, 404), (tool, refused.text)
        assert refused.json()["error"]["code"] in ("section_off", "plan_item_not_found"), tool


def test_a_day_is_put_together(client: TestClient, key: Headers) -> None:
    day = "2099-03-02"
    first = use(client, key, "plan_add", title="Write the letter", day=day)
    step = use(client, key, "plan_add", title="Find the stamp", parent_id=first["id"])
    assert step["parent_id"] == first["id"]
    assert ask(client, key, "plan_add", title="Step", parent_id=NOBODY).status_code == 404
    drafted = use(client, key, "plan_draft", day=day)
    placed = [{"item_id": one["item"]["id"], "start": one["start"]} for one in drafted["placed"]]
    assert placed and use(client, key, "plan_arrange", day=day, placed=placed)["timed"]
    hours = use(client, key, "plan_hours")
    assert (
        use(client, key, "plan_set_hours", **{**hours, "day_start": "06:30"})["day_start"]
        == "06:30"
    )
    # What the API keeps for older clients only would mislead.
    assert hours.keys() == {"day_start", "day_end"}
    assert ask(client, key, "plan_set_hours", **hours, work_start="09:00").status_code == 422
    lesson = {"title": "Lesson", "date": day, "time": "18:00", "end": "19:30", "busy": True}
    assert use(client, key, "errands_add", **lesson)["busy"] is True
    shown = use(client, key, "plan_day", day=day)
    [one] = [one for one in shown["timed"] if one["title"] == "Lesson"]
    assert (one["kind"], one["duration_min"]) == ("work", 90) and "work" not in shown
    assert ask(client, key, "plan_mark", item_id=first["id"], action="burn").status_code == 422
    # What is missing is called by its name, also when it is a part of the address.
    assert ask(client, key, "plan_draft").json()["missing"] == "day"


def test_a_friend_gets_something_only_after_a_yes(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    befriend(client, user_a, user_b)
    errand = use(client, key, "errands_add", title="Water the plants", notes="On Sunday")
    friend = str(user_b.user.id)
    for tool, arguments in (
        ("errands_add", {"title": "Sneaky", "person_id": friend}),
        ("errands_add_many", {"errands": [{"title": "Sneaky", "person_id": friend}]}),
        ("errands_change", {"errand_id": errand["id"], "person_id": friend}),
        ("plan_add", {"title": "Sneaky", "assignee_id": friend}),
        ("plan_change", {"item_id": NOBODY, "assignee_id": friend}),
    ):
        refused = ask(client, key, tool, **arguments)
        assert refused.status_code == 422 and refused.json()["unknown"], tool

    [person] = use(client, key, "friends")["items"]
    give = {"what": "errand", "id": errand["id"], "friend": person["username"]}
    asked = use(client, key, "give_to_friend", **give)
    assert asked["given"] is False and asked["they_will_see"]["notes"] == "On Sunday"
    assert send(client, user_b, "GET", "/personal/errands?whose=asked")["total"] == 0
    # A yes is for what was shown.
    use(client, key, "errands_change", errand_id=errand["id"], notes="And the cat")
    assert use(client, key, "give_to_friend", **give, confirm=asked["confirm"])["given"] is False
    given = after_a_yes(client, key, "give_to_friend", **give)
    assert given["person"]["display_name"] == user_b.user.display_name
    assert send(client, user_b, "GET", "/personal/errands?whose=asked")["total"] == 1
    assert use(client, key, "give_to_friend", **{**give, "friend": None})["person"] is None
    assert ask(client, key, "give_to_friend", **{**give, "friend": "no.one"}).status_code == 404
    assert ask(client, key, "give_to_friend", **{**give, "what": "list"}).status_code == 422

    # The same from the plan, where a thing of any section can be given.
    [item] = use(client, key, "plan_someday")["items"]
    give = {"what": "plan_item", "id": item["id"], "friend": person["username"]}
    assert use(client, key, "give_to_friend", **give)["they_will_see"]["title"] == item["title"]
    given = after_a_yes(client, key, "give_to_friend", **give)
    assert given["assignee"]["username"] == person["username"]


def test_a_friend_is_answered_only_after_a_yes(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    befriend(client, user_a, user_b)
    switch(client, user_b, *EVERY_SECTION)

    def given(title: str) -> str:
        body = {"title": title, "person_id": str(user_a.user.id)}
        made: str = send(client, user_b, "POST", "/personal/errands", body)["id"]
        return made

    first = given("Buy the tickets")
    take = {"what": "errand", "id": first, "take": True}
    asked = use(client, key, "answer_friend", **take)
    assert (asked["answered"], asked["answer"]) == (False, "take it")
    assert asked["from"] == user_b.user.display_name
    assert send(client, user_b, "GET", f"/personal/errands/{first}")["accepted"] is False
    use(client, key, "answer_friend", **take, confirm=asked["confirm"])
    assert send(client, user_b, "GET", f"/personal/errands/{first}")["accepted"] is True
    # Given back: the code of the other answer does not fit.
    back = {**take, "take": False}
    assert use(client, key, "answer_friend", **back, confirm=asked["confirm"])["answered"] is False
    assert ask(client, key, "answer_friend", **back, note="Busy").json()["wrong"] == "note"
    assert ask(client, key, "answer_friend", **{**take, "take": "no"}).json()["wrong"] == "take"
    after_a_yes(client, key, "answer_friend", **back)
    assert send(client, user_b, "GET", f"/personal/errands/{first}")["person"] is None

    second = given("Carry the sofa")
    items = use(client, key, "plan_someday")["items"]
    [item] = [one for one in items if one["title"] == "Carry the sofa"]
    sofa = {"what": "plan_item", "id": item["id"], "take": False, "note": "My back hurts"}
    assert use(client, key, "answer_friend", **sofa)["note"] == "My back hurts"
    after_a_yes(client, key, "answer_friend", **sofa)
    assert send(client, user_b, "GET", f"/personal/errands/{second}")["person"] is None

    own = use(client, key, "errands_add", title="My own")["id"]
    refused = ask(client, key, "answer_friend", what="errand", id=own, take=True)
    assert refused.json()["error"]["code"] == "not_given"


def test_errands(client: TestClient, key: Headers, user_b: SignedInUser) -> None:
    label = use(client, key, "errands_save_label", action="add", name="Car")
    use(client, key, "errands_save_label", action="change", label_id=label["id"], name="The car")
    use(
        client,
        key,
        "errands_add_many",
        errands=[
            {"title": "Change the oil", "label_ids": [label["id"]], "steps": ["Buy oil"]},
            {"title": "Pay the rent", "repeat": {"unit": "month", "month_day": 5}},
        ],
    )
    found = use(client, key, "errands_list", label_id=label["id"])["items"][0]
    whole = use(client, key, "errands_get", errand_id=found["id"])
    step = {"errand_id": found["id"], "step_id": whole["steps"][0]["id"], "done": True}
    assert use(client, key, "errands_tick", **step)["steps_done"] == 1
    move = {"errand_id": found["id"]}
    use(client, key, "errands_move", **move, date="2099-01-05", time="10:30")
    # "Move the call to Friday" says nothing of the hour, so it stays.
    moved = use(client, key, "errands_move", **move, date="2099-01-09")
    assert (moved["date"], moved["time"]) == ("2099-01-09", "10:30")
    assert use(client, key, "errands_move", **move, date="2099-01-09", time=None)["time"] is None
    done = use(client, key, "errands_mark", errand_id=found["id"], action="done")
    assert done["errand"]["status"] == "done"
    use(client, key, "errands_mark", errand_id=found["id"], action="reopen")
    template = use(
        client, key, "errands_save_template", action="add", name="Trip", content={"title": "Pack"}
    )
    assert use(client, key, "errands_templates")["total"] == 1
    rent = use(client, key, "errands_list", q="rent")["items"][0]["id"]
    assert "those to come" in delete(client, key, "errand", rent)["note"]
    delete(client, key, "errand_label", label["id"])
    delete(client, key, "errand_template", template["id"])

    theirs = send(client, user_b, "POST", "/personal/errands", {"title": "Theirs"})["id"]
    for name, arguments in (
        ("errands_get", {"errand_id": theirs}),
        ("errands_change", {"errand_id": theirs, "title": "Mine"}),
        ("errands_mark", {"errand_id": theirs, "action": "done"}),
        ("errands_move", {"errand_id": theirs, "date": "2099-01-09"}),
        ("give_to_friend", {"what": "errand", "id": theirs, "friend": "anyone"}),
        ("answer_friend", {"what": "errand", "id": theirs, "take": True}),
        ("delete", {"what": "errand", "id": theirs}),
    ):
        assert ask(client, key, name, **arguments).status_code == 404, name


# ---- Home and kitchen ----


def test_home_and_kitchen(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    rice = use(client, key, "home_add_item", name="Rice", unit="g", amount=500, enough=1000)
    used = use(client, key, "home_change_amount", item_id=rice["id"], kind="take", amount=200)
    assert used["amount"] == 300 and "photo_url" not in used
    last = use(client, key, "home_item", item_id=rice["id"])["history"][0]
    use(client, key, "home_undo_change", movement_id=last["id"])
    assert use(client, key, "home_item", item_id=rice["id"])["amount"] == 500

    use(client, key, "home_add_to_shopping", text="Candles")
    # The body of this one may be left out.
    use(client, key, "home_finish_shopping")
    # A receipt is long, so fewer of them come at once, unless more are asked for.
    limits = [use(client, key, "home_receipts", **more)["limit"] for more in ({}, {"limit": 20})]
    assert limits == [10, 20]
    told = offered(client, key)["home_receipts"]["input_schema"]["properties"]["limit"]
    assert told["default"] == 10
    order = use(client, key, "home_save_order", action="add", name="Lamp")
    use(client, key, "home_save_order", action="change", order_id=order["id"], state="ready")
    assert use(client, key, "home_orders", state="ready")["total"] == 1

    rice_in = {"name": "Rice", "amount": 100, "unit": "g"}
    dish = {"name": "Porridge", "portions": 2, "ingredients": [rice_in]}
    use(client, key, "home_add_recipes", recipes=[dish])
    [recipe] = use(client, key, "home_recipes")["items"]
    # One with the same name would take its place, for everybody at home.
    again = {"recipes": [{**dish, "name": "porridge"}]}
    asked = use(client, key, "home_add_recipes", **again)
    assert [one["id"] for one in asked["would_replace"]] == [recipe["id"]]
    assert use(client, key, "home_recipe", recipe_id=recipe["id"])["name"] == "Porridge"
    assert use(client, key, "home_add_recipes", **again, confirm=asked["confirm"])["added"] == 1
    assert use(client, key, "home_recipes")["total"] == 1
    [me] = use(client, key, "home_people")["members"]
    assert me["me"] is True and "avatar_url" not in me
    today = use(client, key, "home_menu")["today"]
    meal = use(
        client,
        key,
        "home_change_menu",
        action="add",
        recipe_id=recipe["id"],
        date=today,
        portions=2,
    )
    use(client, key, "home_cooked", meal_id=meal["id"], action="cooked")
    assert use(client, key, "home_item", item_id=rice["id"])["amount"] == 400
    use(client, key, "home_cooked", meal_id=meal["id"], action="undo")
    use(client, key, "home_change_menu", action="remove", meal_id=meal["id"])
    assert use(client, key, "home_menu")["items"] == []

    category = use(client, key, "home_save_category", action="add", name="Shelf")
    delete(client, key, "home_category", category["id"])
    delete(client, key, "home_order", order["id"])
    delete(client, key, "home_recipe", recipe["id"])
    theirs = send(client, user_b, "POST", "/storage/items", {"name": "Theirs"})["id"]
    for name, arguments in (
        ("home_item", {"item_id": theirs}),
        ("home_change_amount", {"item_id": theirs, "kind": "set", "amount": 0}),
        ("delete", {"what": "home_item", "id": theirs}),
    ):
        assert ask(client, key, name, **arguments).status_code == 404, name
    asked = delete(client, key, "home_item", rice["id"])
    assert "history" not in asked["would_delete"] and "everybody" in asked["note"]


# ---- Workouts and health ----


def test_a_program_from_talk_to_log(client: TestClient, key: Headers, user_b: SignedInUser) -> None:
    assert "lifebase.program" in use(client, key, "workouts_program_rules")["text"]
    document = demo_program()
    checked = use(client, key, "workouts_check_program", text=document)
    assert checked["document"]["name"] == document["name"]
    program = use(
        client,
        key,
        "workouts_start_program",
        document=document,
        weekdays=[1, 2, 3, 4, 5, 6, 7],
        start_date="2026-12-01",
    )["id"]
    assert use(client, key, "workouts_today")["programs"][0]["program_id"] == program
    logged = use(client, key, "workouts_log_workout", program_id=program, day="2026-12-03")
    assert logged["status"] == "done"
    missed = {"from": "2026-12-04", "to": "2026-12-04", "status": "skipped_unable"}
    assert use(client, key, "workouts_missed_days", **missed)["changed"] == 1
    assert use(client, key, "workouts_program_results", program_id=program)["results"]

    changed = {**document, "name": "Winter"}
    replace = {"program_id": program, "document": changed}
    broken = ask(client, key, "workouts_replace_program", **{**replace, "document": {}})
    assert broken.status_code == 422
    asked = use(client, key, "workouts_replace_program", **replace)
    assert (asked["now"]["name"], asked["new"]["name"]) == (document["name"], "Winter")
    assert use(client, key, "workouts_program", program_id=program)["document"]["name"] != "Winter"
    # A yes to one program is not a yes to another.
    other = {**replace, "document": {**changed, "description": "More"}, "confirm": asked["confirm"]}
    assert use(client, key, "workouts_replace_program", **other)["changed"] is False
    done = use(client, key, "workouts_replace_program", **replace, confirm=asked["confirm"])
    assert done["document"]["name"] == "Winter"
    assert ask(client, key, "workouts_change_days", program_id=program, document=changed).json()[
        "unknown"
    ] == ["document"]
    use(client, key, "workouts_change_days", program_id=program, weekdays=[2, 4])

    delete(client, key, "workout", logged["id"])
    assert ask(client, key, "delete", what="program", id=program).status_code == 200
    use(client, key, "workouts_program_status", program_id=program, action="archive")
    asked = delete(client, key, "program", program)
    assert "document" not in asked["would_delete"]

    theirs = send(client, user_b, "POST", "/programs", {"document": document, "weekdays": [1]})[
        "id"
    ]
    for name, arguments in (
        ("workouts_program", {"program_id": theirs}),
        ("workouts_log_workout", {"program_id": theirs}),
        ("workouts_replace_program", {"program_id": theirs, "document": changed}),
        ("delete", {"what": "program", "id": theirs}),
    ):
        assert ask(client, key, name, **arguments).status_code == 404, name


def test_health(client: TestClient, key: Headers, user_b: SignedInUser) -> None:
    send(client, user_b, "PUT", "/body-weights/2026-12-02", {"weight_kg": 90})
    use(client, key, "health_log_weight", day="2026-12-01", weight_kg=70.5)
    use(client, key, "health_set_goal", weight_kg=68)
    assert use(client, key, "health_stats", period="all")["latest"]["weight_kg"] == 70.5
    assert use(client, key, "health_weights")["total"] == 1
    assert ask(client, key, "delete", what="weight", id="2026-12-02").status_code == 404
    asked = delete(client, key, "weight", "2026-12-01")
    assert asked["would_delete"]["weight_kg"] == 70.5
    delete(client, key, "weight_goal", "goal")
    assert send(client, user_b, "GET", "/body-weights")["total"] == 1


# ---- Watchlists with others ----


def test_what_others_think_of_an_entry(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    befriend(client, user_a, user_b)
    watchlist, entry = film(client, user_a)
    invite = send(client, user_a, "POST", f"/watchlists/{watchlist}/invites")
    token = next(str(one) for name, one in invite.items() if name in ("token", "url"))
    send(client, user_b, "POST", f"/invites/{token.rpartition('/')[2]}/accept")
    send(client, user_b, "PUT", f"/titles/{entry}/rating", {"rating": 9})

    people = use(client, key, "watchlists_people", watchlist_id=watchlist)["items"]
    names = {one["user_id"]: one["display_name"] for one in people}
    [found] = use(client, key, "watchlists_find", watchlist_id=watchlist)["items"]
    assert [(names[one["user_id"]], one["rating"]) for one in found["ratings"]] == [
        (user_b.user.display_name, 9)
    ]
    assert found["hidden"] == "title_from_tmdb"
    assert "email" not in json.dumps(people) and "avatar" not in json.dumps(people)

    # A whole watchlist only by its owner, and the others lose it as well.
    theirs = key_of(client, user_b)
    refused = ask(client, theirs, "delete", what="watchlist", id=watchlist)
    assert (refused.status_code, refused.json()["error"]["code"]) == (403, "forbidden")
    assert "everybody" in delete(client, key, "watchlist", watchlist)["note"]
    assert send(client, user_b, "GET", "/watchlists")["total"] == 0


# ---- The member's settings ----


def test_reminders(client: TestClient, key: Headers, user_a: SignedInUser) -> None:
    kinds = use(client, key, "reminders")["items"]
    kind = next(one["kind"] for one in kinds if one["enabled"])
    changed = use(client, key, "reminders_change", action="change", kind=kind, enabled=False)
    assert changed["enabled"] is False
    mine = send(client, user_a, "GET", "/reminders")["items"]
    assert next(one for one in mine if one["kind"] == kind)["enabled"] is False
    use(client, key, "reminders_change", action="reset", kind=kind)
    assert ask(client, key, "reminders_change", action="change", kind="no.such").status_code == 404


def test_feedback_is_sent_after_a_yes(
    client: TestClient, key: Headers, db_session: Session, user_a: SignedInUser
) -> None:
    letter = {"kind": "idea", "text": "Show the week as a list, please."}
    asked = use(client, key, "send_feedback", **letter)
    assert (asked["sent"], asked["text"]) == (False, letter["text"])
    assert db_session.scalars(select(FeedbackMessage)).all() == []
    use(client, key, "send_feedback", **letter, confirm=asked["confirm"])
    [kept] = db_session.scalars(select(FeedbackMessage))
    assert (kept.user_id, kept.text) == (user_a.user.id, letter["text"])
    refused = ask(client, key, "send_feedback", **letter, photos=["a"])
    assert refused.json()["unknown"] == ["photos"]


def test_every_change_is_in_the_log(client: TestClient, user_a: SignedInUser) -> None:
    created = connect(client, user_a)
    key = {"Authorization": f"Bearer {created['key']}"}
    use(client, key, "health_log_weight", day="2026-12-01", weight_kg=70.5)
    use(client, key, "errands_add", title="Call the bank")
    use(client, key, "plan_day")
    delete(client, key, "weight", "2026-12-01")
    path = f"/assistant/connections/{created['connection']['id']}/actions"
    done = [one["operation"] for one in send(client, user_a, "GET", path)["items"]]
    assert sorted(done) == ["create_errand", "delete_body_weight", "put_body_weight"]


def test_long_lists_are_told_in_short(client: TestClient, key: Headers) -> None:
    """A chat cuts a long answer off, so a list leaves out what one record tells."""
    rice_in = {"name": "Rice", "amount": 100, "unit": "g"}
    dish = {"name": "Porridge", "portions": 2, "text": "Boil it.", "ingredients": [rice_in]}
    use(client, key, "home_add_item", name="Rice", unit="g", amount=500)
    use(client, key, "home_add_recipes", recipes=[dish])
    listed = use(client, key, "home_recipes")
    [recipe] = listed["items"]
    assert listed["limit"] == 20 and "text" not in recipe
    assert recipe["ingredients"][0]["name"] == "Rice"
    assert use(client, key, "home_recipe", recipe_id=recipe["id"])["text"] == "Boil it."

    use(client, key, "plan_add", title="Tidy up", note="The hall too", day="2026-12-03")
    days = use(client, key, "plan_calendar", **{"from": "2026-12-03", "to": "2026-12-03"})["days"]
    [item] = [one for one in days[0]["items"] if one["title"] == "Tidy up"]
    assert item["status"] == "planned" and "note" not in item
    assert use(client, key, "plan_item", item_id=item["id"])["note"] == "The hall too"
