"""Where a connected assistant has to stop: records of other members, sections that are off,
names from TMDB, things that are with a friend, and a yes that was given once. Made-up data."""

import json
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import FeedbackMessage, Title
from app.models.common import utc_now
from app.services.assistants import tools
from app.services.tmdb_refresh import unlink
from tests.assistants import (
    API,
    EVERY_SECTION,
    NOBODY,
    Headers,
    after_a_yes,
    ask,
    befriend,
    connect,
    film,
    key_of,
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


def today() -> str:
    return utc_now().date().isoformat()


def code(response: Any) -> str:
    return str(response.json()["error"]["code"])


def enabled(client: TestClient, user: SignedInUser) -> list[str]:
    sections: list[str] = send(client, user, "GET", "/auth/me")["enabled_sections"]
    return sections


# ---- Records of other members ----


def test_an_id_of_another_member_opens_nothing(
    client: TestClient, key: Headers, user_b: SignedInUser
) -> None:
    """Also where the id stands inside something of the member's own."""
    other = key_of(client, user_b)

    def theirs(tool: str, /, **arguments: Any) -> str:
        made: str = use(client, other, tool, **arguments)["id"]
        return made

    label = theirs("errands_save_label", action="add", name="Theirs")
    thing = theirs("plan_add", title="Theirs", day=today())
    chain = theirs(
        "plan_save_chain",
        action="add",
        after_section="personal",
        section="personal",
        title="Theirs",
    )
    category = theirs("add_category", name="Theirs")
    shelf = theirs("home_save_category", action="add", name="Theirs")
    flour = theirs("home_add_item", name="Flour", unit="g", amount=700)
    order = theirs("home_save_order", action="add", name="Theirs")
    dish = {"name": "Theirs", "ingredients": [{"name": "Flour", "amount": 100, "unit": "g"}]}
    use(client, other, "home_add_recipes", recipes=[{**dish, "portions": 1}])
    recipe = use(client, other, "home_recipes")["items"][0]["id"]
    meal = theirs("home_change_menu", action="add", recipe_id=recipe, date=today(), portions=1)
    program = theirs(
        "workouts_start_program",
        document=demo_program(),
        weekdays=[1, 2, 3, 4, 5, 6, 7],
        start_date="2026-12-01",
    )
    workout = theirs("workouts_log_workout", program_id=program, day="2026-12-03")
    watchlist, entry = film(client, user_b)
    tag = theirs("watchlists_save_label", action="add", watchlist_id=watchlist, name="Theirs")

    def all_of_theirs() -> str:
        """What could be changed, as the other member's assistant sees it."""
        shown = [
            use(client, other, "errands_list"),
            use(client, other, "errands_labels"),
            use(client, other, "plan_day"),
            use(client, other, "plan_chains"),
            use(client, other, "home_item", item_id=flour),
            use(client, other, "home_shopping"),
            use(client, other, "home_orders"),
            use(client, other, "home_menu"),
            use(client, other, "workouts_log"),
            use(client, other, "watchlists_find", watchlist_id=watchlist),
        ]
        for one in shown:
            one.pop("free", None)  # The free time of today goes by.
        return json.dumps(shown, sort_keys=True)

    before = all_of_theirs()
    mine = use(client, key, "errands_add", title="Mine")["id"]
    item = use(client, key, "plan_someday")["items"][0]["id"]
    parcel = use(client, key, "home_save_order", action="add", name="Mine")["id"]
    my_list = use(client, key, "watchlists_save", action="create", name="Mine")["id"]
    my_film = use(
        client, key, "watchlists_add_entry", watchlist_id=my_list, title="Mine", kind="movie"
    )["entry"]["id"]
    for tool, arguments in (
        ("errands_add", {"title": "x", "label_ids": [label]}),
        ("errands_add_many", {"errands": [{"title": "x", "label_ids": [label]}]}),
        ("errands_change", {"errand_id": mine, "label_ids": [label]}),
        (
            "errands_save_template",
            {"action": "add", "name": "x", "content": {"title": "x", "label_ids": [label]}},
        ),
        ("errands_save_label", {"action": "change", "label_id": label, "name": "x"}),
        ("plan_item", {"item_id": thing}),
        ("plan_add", {"title": "x", "parent_id": thing}),
        ("plan_change", {"item_id": thing, "title": "x"}),
        ("plan_mark", {"item_id": thing, "action": "done"}),
        ("plan_postpone", {"item_id": thing, "to": "tomorrow"}),
        ("plan_arrange", {"day": today(), "placed": [{"item_id": thing, "start": "23:00"}]}),
        (
            "plan_arrange",
            {
                "day": today(),
                "placed": [
                    {"item_id": item, "start": "22:00"},
                    {"item_id": thing, "start": "23:00"},
                ],
            },
        ),
        (
            "plan_save_chain",
            {
                "action": "change",
                "chain_id": chain,
                "after_section": "personal",
                "section": "personal",
                "title": "x",
            },
        ),
        ("watchlists_plan_entry", {"title_id": entry, "day": today(), "start": "20:00"}),
        ("watchlists_change_entry", {"title_id": my_film, "label_ids": [tag]}),
        ("add_transaction", {"date": today(), "amount_minor": 1, "category_id": category}),
        ("home_add_item", {"name": "x", "category_id": shelf}),
        ("home_put_away", {"lines": [{"item_id": flour, "amount": 1}]}),
        ("home_save_order", {"action": "add", "item_id": flour, "amount": 1}),
        ("home_save_order", {"action": "change", "order_id": order, "state": "ready"}),
        ("home_receive_order", {"order_id": parcel, "item_id": flour, "amount": 1}),
        ("home_receive_order", {"order_id": order}),
        ("home_set_barcode", {"action": "link", "code": "4870000000012", "item_id": flour}),
        ("home_add_to_shopping", {"item_id": flour}),
        ("home_change_menu", {"action": "add", "recipe_id": recipe, "date": today()}),
        ("home_change_menu", {"action": "change", "meal_id": meal, "portions": 9}),
        ("home_change_menu", {"action": "remove", "meal_id": meal}),
        ("home_cooked", {"action": "cooked", "meal_id": meal}),
        ("workouts_session", {"workout_id": workout}),
        ("workouts_change_workout", {"workout_id": workout, "note": "x"}),
        ("give_to_friend", {"what": "plan_item", "id": thing, "friend": None}),
        ("delete", {"what": "plan_item", "id": thing}),
        ("delete", {"what": "plan_chain", "id": chain}),
        ("delete", {"what": "errand_label", "id": label}),
        ("delete", {"what": "home_recipe", "id": recipe}),
        ("delete", {"what": "home_order", "id": order}),
        ("delete", {"what": "workout", "id": workout}),
        ("delete", {"what": "watchlist", "id": watchlist}),
        ("delete", {"what": "watchlist_label", "id": tag}),
    ):
        refused = ask(client, key, tool, **arguments)
        assert 400 <= refused.status_code < 500, (tool, arguments, refused.text)
        assert "Theirs" not in refused.text, tool
    assert all_of_theirs() == before


def test_what_has_ended_is_closed(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    """A friendship, an errand taken back, a shared home."""
    befriend(client, user_a, user_b)
    switch(client, user_b, *EVERY_SECTION)
    given = {"title": "Buy the tickets", "person_id": str(user_a.user.id)}
    errand = send(client, user_b, "POST", "/personal/errands", given)["id"]
    use(client, key, "errands_get", errand_id=errand)
    send(client, user_b, "PATCH", f"/personal/errands/{errand}", {"person_id": None})
    for tool, more in (
        ("errands_get", {"errand_id": errand}),
        ("errands_mark", {"errand_id": errand, "action": "done"}),
        ("answer_friend", {"what": "errand", "id": errand, "take": True}),
    ):
        assert ask(client, key, tool, **more).status_code == 404, tool

    invited = send(client, user_b, "POST", "/storage/household/invites")["url"]
    token = {"token": invited.rpartition("/")[2]}
    send(client, user_a, "POST", "/storage/household/join", token)
    tea = send(client, user_b, "POST", "/storage/items", {"name": "Tea"})["id"]
    use(client, key, "home_item", item_id=tea)
    assert len(use(client, key, "home_people")["members"]) == 2
    # Who keeps the storage together is not for an assistant to change, and then it is over.
    send(client, user_a, "DELETE", "/storage/household/me")
    assert ask(client, key, "home_item", item_id=tea).status_code == 404
    assert len(use(client, key, "home_people")["members"]) == 1

    mine = use(client, key, "errands_add", title="Mine")["id"]
    give = {"what": "errand", "id": mine, "friend": use(client, key, "friends")["items"][0]}
    give["friend"] = give["friend"]["username"]
    asked = use(client, key, "give_to_friend", **give)
    send(client, user_a, "DELETE", f"/friends/{user_b.user.id}")
    assert use(client, key, "friends")["total"] == 0
    refused = ask(client, key, "give_to_friend", **give, confirm=asked["confirm"])
    assert (refused.status_code, code(refused)) == (404, "person_not_found")


# ---- Names from TMDB ----


def after_a_film(client: TestClient, key: Headers, section: str) -> None:
    use(
        client,
        key,
        "plan_save_chain",
        action="add",
        after_section="watchlist",
        section=section,
        title="Tidy up",
    )


def test_what_comes_after_a_movie_does_not_name_it(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    _, entry = film(client, user_a)
    for section in ("personal", "health"):
        after_a_film(client, key, section)
    item = use(client, key, "watchlists_plan_entry", title_id=entry, day=today(), start="20:00")
    done = use(client, key, "plan_mark", item_id=item["id"], action="done")
    assert [one["note"] for one in done["started"]] == ["", ""]
    errand = use(client, key, "errands_list")["items"][0]
    for answer in (
        done,
        errand,
        use(client, key, "plan_day"),
        use(client, key, "delete", what="errand", id=errand["id"]),
    ):
        assert "Secretname" not in json.dumps(answer)
    # After anything else it still says what it comes after.
    use(
        client,
        key,
        "plan_save_chain",
        action="add",
        after_section="personal",
        section="health",
        title="Rest",
    )
    use(client, key, "errands_add", title="Wash the car", date=today())
    shown = use(client, key, "plan_day")
    [wash] = [one for one in shown["untimed"] if one["title"] == "Wash the car"]
    [rest] = use(client, key, "plan_mark", item_id=wash["id"], action="done")["started"]
    assert rest["note"] == "Wash the car"


def test_an_entry_tmdb_has_dropped_stays_without_a_name(
    client: TestClient, key: Headers, user_a: SignedInUser, db_session: Session
) -> None:
    watchlist, _ = film(client, user_a)
    unlink(db_session.scalars(select(Title)).one(), utc_now())
    db_session.commit()
    [found] = use(client, key, "watchlists_find", watchlist_id=watchlist)["items"]
    assert found["hidden"] == "title_from_tmdb" and "Secretname" not in json.dumps(found)


# ---- Sections that are off ----


def test_a_pair_opens_no_section_that_is_off(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    _, entry = film(client, user_a)
    after_a_film(client, key, "personal")
    [chain] = [
        one for one in use(client, key, "plan_chains")["items"] if one["section"] == "personal"
    ]
    switch(client, user_a, "watchlist")
    hidden = [one for one in use(client, key, "plan_chains")["items"] if one["id"] == chain["id"]]
    assert hidden == [{"id": chain["id"], "hidden": "section_off"}]
    pair = {"title": "x", "after_section": "watchlist", "section": "watchlist"}
    for arguments in (
        {**pair, "action": "add", "section": "personal"},
        {**pair, "action": "add", "after_section": "personal"},
        {**pair, "action": "change", "chain_id": chain["id"]},
    ):
        assert code(ask(client, key, "plan_save_chain", **arguments)) == "section_off"
    item = use(client, key, "watchlists_plan_entry", title_id=entry, day=today(), start="20:00")
    done = use(client, key, "plan_mark", item_id=item["id"], action="done")
    assert done["started"] == []
    assert enabled(client, user_a) == ["watchlist"]


def test_a_member_who_makes_a_pair_opens_errands(client: TestClient, user_a: SignedInUser) -> None:
    """On the website: not in the middle of something else later, but when they ask for it."""
    switch(client, user_a, "watchlist")
    pair = {"after_section": "watchlist", "section": "personal", "title": "Tidy up"}
    chain = send(client, user_a, "POST", "/plan/chains", {**pair, "enabled": False})
    assert enabled(client, user_a) == ["watchlist"]
    send(client, user_a, "PUT", f"/plan/chains/{chain['id']}", pair)
    assert set(enabled(client, user_a)) == {"watchlist", "personal"}


def test_receipts_at_home_are_closed_with_expenses(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    item = {"name": "Secret Milk", "quantity": 1, "total_minor": 100}
    bought = {"seller": "Corner Shop", "date": today(), "total_minor": 100, "items": [item]}
    use(client, key, "add_receipts", receipts=[bought])
    use(client, key, "home_import_receipts", days=30)
    assert "Secret Milk" in json.dumps(use(client, key, "home_receipts"))
    switch(client, user_a, "storage")
    for tool, arguments in (
        ("home_receipts", {}),
        ("home_import_receipts", {"days": 30}),
        ("home_answer_receipts", {"rows": [{"id": NOBODY, "skip": True}]}),
        ("home_reopen_receipt_row", {"row_id": NOBODY}),
    ):
        assert code(ask(client, key, tool, **arguments)) == "section_off", tool
    assert use(client, key, "home_barcode", code="4870000000012")["name"] is None


def test_a_reminder_of_a_section_that_is_off_stays(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    kind = "expenses.receipts"
    assert kind in [one["kind"] for one in use(client, key, "reminders")["items"]]
    switch(client, user_a, "health")
    for action in ("change", "reset"):
        refused = ask(client, key, "reminders_change", action=action, kind=kind)
        assert code(refused) == "section_off"


# ---- Things that are with a friend ----


def test_new_words_for_a_friend_need_a_yes(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    befriend(client, user_a, user_b)
    switch(client, user_b, *EVERY_SECTION)
    errand = use(client, key, "errands_add", title="Water the plants", date=today())["id"]
    untimed = use(client, key, "plan_day")["untimed"]
    [item] = [one for one in untimed if one["title"] == "Water the plants"]
    friend = use(client, key, "friends")["items"][0]["username"]
    after_a_yes(client, key, "give_to_friend", what="errand", id=errand, friend=friend)

    def seen() -> Any:
        return send(client, user_b, "GET", f"/personal/errands/{errand}")

    words = {"errand_id": errand, "notes": "And the cat"}
    asked = use(client, key, "errands_change", **words)
    assert (asked["changed"], asked["they_will_see"]) == (False, {"notes": "And the cat"})
    assert asked["with_friend"] == user_b.user.display_name and seen()["notes"] == ""
    use(client, key, "errands_change", **words, confirm=asked["confirm"])
    assert seen()["notes"] == "And the cat"
    again = {"item_id": item["id"], "title": "Water everything"}
    assert use(client, key, "plan_change", **again)["changed"] is False
    after_a_yes(client, key, "plan_change", **again)
    assert seen()["title"] == "Water everything"
    # By a rule the friend would get all those to come.
    rule = {"errand_id": errand, "repeat": {"unit": "day", "every": 1}}
    assert "Those to come" in use(client, key, "errands_change", **rule)["means"]
    assert seen()["repeat"] is None
    # Another day is an ordinary change, and so is anything of the member's own.
    use(client, key, "errands_move", errand_id=errand, date="2099-01-05")
    assert seen()["date"] == "2099-01-05"
    own = use(client, key, "errands_add", title="Mine")["id"]
    assert use(client, key, "errands_change", errand_id=own, notes="x")["notes"] == "x"


def test_a_mark_is_no_answer_to_a_friend(
    client: TestClient, key: Headers, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    befriend(client, user_a, user_b)
    switch(client, user_b, *EVERY_SECTION)
    given = {"title": "Buy the tickets", "person_id": str(user_a.user.id)}
    errand = send(client, user_b, "POST", "/personal/errands", given)["id"]
    item = use(client, key, "plan_someday")["items"][0]["id"]
    marks: tuple[tuple[str, dict[str, Any]], ...] = (
        ("errands_mark", {"errand_id": errand}),
        ("plan_mark", {"item_id": item}),
    )
    for tool, which in marks:
        for action in ("done", "skip"):
            refused = ask(client, key, tool, **which, action=action)
            assert (refused.status_code, code(refused)) == (409, "not_answered"), (tool, action)
    seen = send(client, user_b, "GET", f"/personal/errands/{errand}")
    assert (seen["status"], seen["accepted"]) == ("open", False)
    after_a_yes(client, key, "answer_friend", what="errand", id=errand, take=True)
    for tool, which in marks:
        use(client, key, tool, **which, action="done")
        use(client, key, tool, **which, action="reopen")


# ---- A yes ----


def test_a_yes_is_for_one_time(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    key = {"Authorization": f"Bearer {connect(client, user_a)['key']}"}
    switch(client, user_a, "workouts")
    health = {"section": "health", "on": True}
    asked = use(client, key, "switch_section", **health)
    assert use(client, key, "switch_section", **health, confirm=asked["confirm"])["changed"]
    # The member has changed their mind on the website.
    switch(client, user_a, "workouts")
    again = use(client, key, "switch_section", **health, confirm=asked["confirm"])
    assert again["changed"] is False and enabled(client, user_a) == ["workouts"]
    # The new question has a code of its own, and that one works.
    assert use(client, key, "switch_section", **health, confirm=again["confirm"])["changed"]

    letter = {"kind": "idea", "text": "Show the week as a list, please."}
    asked = use(client, key, "send_feedback", **letter)
    for _ in range(2):
        use(client, key, "send_feedback", **letter, confirm=asked["confirm"])
    assert len(db_session.scalars(select(FeedbackMessage)).all()) == 1


def test_a_yes_does_not_last(
    client: TestClient, key: Headers, monkeypatch: pytest.MonkeyPatch
) -> None:
    errand = use(client, key, "errands_add", title="Call the school")["id"]
    gone = {"what": "errand", "id": errand}
    asked = use(client, key, "delete", **gone)
    later = (utc_now() + timedelta(seconds=tools.CONFIRM_SECONDS + 1)).timestamp()
    with monkeypatch.context() as patch:
        patch.setattr(tools, "time", lambda: later)
        assert use(client, key, "delete", **gone, confirm=asked["confirm"])["deleted"] is False
    # A moment made up does not help, and neither does anything else.
    said, _, sign = asked["confirm"].partition("-")
    made_up: list[Any] = [f"{int(said) + 1}-{sign}", said, f"-{sign}", "yes", "²-x", 7, [], True]
    for wrong in made_up:
        assert use(client, key, "delete", **gone, confirm=wrong)["deleted"] is False
    assert use(client, key, "delete", **gone, confirm=asked["confirm"])["deleted"] is True


def test_what_is_lost_is_asked_about(client: TestClient, key: Headers) -> None:
    for day in ("2026-12-01", "2026-12-02"):
        use(client, key, "health_log_weight", day=day, weight_kg=70)
    moved = {"day": "2026-12-02", "weight_kg": 71, "moved_from": "2026-12-01"}
    assert ask(client, key, "health_log_weight", **moved).json()["unknown"] == ["moved_from"]
    assert use(client, key, "health_weights")["total"] == 2
    for tool, more in (
        ("workouts_change_days", {"weekdays": [1]}),
        ("workouts_program_status", {"action": "restore"}),
    ):
        refused = ask(client, key, tool, program_id=NOBODY, starts_over=True, **more)
        assert refused.json()["unknown"] == ["starts_over"], tool
    vague = {"program_id": NOBODY, "document": demo_program(), "starts_over": "false"}
    assert ask(client, key, "workouts_replace_program", **vague).json()["wrong"] == "starts_over"
    # An errand written down in the plan is gone together with its item, and the question says so.
    item = use(client, key, "plan_add", title="Call the school")["id"]
    assert "gone for good" in use(client, key, "delete", what="plan_item", id=item)["note"]


def test_another_unit_is_asked_about(client: TestClient, key: Headers) -> None:
    """It deletes the journal of the thing for good."""
    rice = use(client, key, "home_add_item", name="Rice", unit="g", amount=500)["id"]
    part = {"name": "Rice", "amount": 100, "unit": "g"}
    dish = {"name": "Porridge", "portions": 1, "ingredients": [part]}
    use(client, key, "home_add_recipes", recipes=[dish])
    use(client, key, "home_change_item", item_id=rice, name="Long rice")
    pieces = {"item_id": rice, "unit": "pcs", "recount": {"amount": 2}}
    asked = use(client, key, "home_change_item", **pieces)
    assert (asked["changed"], asked["now"]["amount"]) == (False, 500)
    assert asked["recipes_lose_its_amount"] == ["Porridge"]
    assert use(client, key, "home_item", item_id=rice)["unit"] == "g"
    use(client, key, "home_change_item", **pieces, confirm=asked["confirm"])
    counted = use(client, key, "home_item", item_id=rice)
    assert (counted["unit"], counted["amount"]) == ("pcs", 2)
    # Nothing is lost where there is nothing yet.
    salt = use(client, key, "home_add_item", name="Salt", unit="g")["id"]
    assert use(client, key, "home_change_item", item_id=salt, unit="pcs")["unit"] == "pcs"


# ---- Requests out of order ----


def test_a_broken_request_is_not_an_error_of_the_server(
    client: TestClient, key: Headers, user_a: SignedInUser
) -> None:
    deep = "[" * 100_000
    for path in ("/mcp", f"{API}/assistant/tools/plan_day", "/oauth/register"):
        assert client.post(path, content=deep, headers=key).status_code < 500, path
    shapes: list[Any] = [[], {}, None]
    for section in shapes:
        refused = ask(client, key, "switch_section", section=section, on=True)
        assert refused.json()["wrong"] == "section"
    watchlist, _ = film(client, user_a)
    added = use(
        client,
        key,
        "watchlists_add_entry",
        watchlist_id=watchlist,
        title="Grandpa's tape",
        kind="movie",
        my_rating=99,
    )
    assert added["entry"]["title"] == "Grandpa's tape" and added["mark_not_saved"]["error"]
