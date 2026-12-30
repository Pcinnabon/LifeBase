"""What Storage, Expenses and Health bring into the plan of the day. Made-up data only."""

from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Section
from app.models.common import utc_now
from app.services.profile import set_enabled_sections
from tests.conftest import SignedInUser

API = "/api/v1"
TODAY = utc_now().date()
TOMORROW = TODAY + timedelta(days=1)


class Member:
    def __init__(self, client: TestClient, user: SignedInUser, session: Session) -> None:
        self.client, self.user, self.session = client, user, session

    def call(self, method: str, path: str, body: Any = None) -> Any:
        response = self.client.request(
            method, f"{API}/{path}", json=body, headers=self.user.headers
        )
        assert response.status_code < 300, response.text
        return response.json() if response.content else None

    def turn_on(self, *sections: Section) -> None:
        self.session.refresh(self.user.user)
        set_enabled_sections(self.session, self.user.user, list(sections))
        self.session.commit()

    def day(self, day: Any = TODAY) -> dict[str, Any]:
        """The items without an hour, by title."""
        plan = self.call("GET", f"plan/day?day={day}")
        return {item["title"]: item for item in plan["untimed"]}

    def someday(self) -> dict[str, Any]:
        self.day()
        return {item["title"]: item for item in self.call("GET", "plan/items")["items"]}

    def dish(self, name: str, *food: str, day: Any = TODAY) -> Any:
        recipe = {
            "name": name,
            "portions": 2,
            "minutes": 25,
            "ingredients": [{"name": one, "amount": 2, "unit": "pcs"} for one in food],
        }
        self.call("POST", "storage/recipes/batch", {"recipes": [recipe]})
        found = next(
            one for one in self.call("GET", "storage/recipes")["items"] if one["name"] == name
        )
        return self.call("POST", "storage/meals", {"recipe_id": found["id"], "date": str(day)})


@pytest.fixture
def me(make_client: Callable[[], TestClient], user_a: SignedInUser, db_session: Session) -> Member:
    member = Member(make_client(), user_a, db_session)
    member.turn_on(Section.STORAGE)
    return member


def test_a_dish_of_the_menu_stands_on_its_day(me: Member) -> None:
    meal = me.dish("Omelette")
    dish = me.day()["Cook: Omelette"]
    assert (dish["duration_min"], dish["fixed_day"], dish["link"]) == (25, True, "/storage/menu")
    assert dish["completion"] == "section"
    refused = me.client.post(f"{API}/plan/items/{dish['id']}/done", headers=me.user.headers)
    assert refused.status_code == 409

    me.call("PATCH", f"storage/meals/{meal['id']}", {"date": str(TOMORROW)})
    assert me.day() == {}
    assert list(me.day(TOMORROW)) == ["Cook: Omelette"]

    me.call("POST", f"storage/meals/{meal['id']}/cooked")
    assert me.day(TOMORROW)["Cook: Omelette"]["status"] == "done"


def test_a_dish_taken_off_the_menu_leaves_the_plan(me: Member) -> None:
    meal = me.dish("Omelette")
    assert me.day()
    me.call("DELETE", f"storage/meals/{meal['id']}")
    assert me.day() == {}


def test_one_trip_to_the_shop(me: Member) -> None:
    assert me.someday() == {}
    me.call("POST", "storage/shopping", {"text": "Batteries"})
    trip = me.someday()["Go to the shop"]
    assert (trip["kind"], trip["note"], trip["day"]) == ("event", "Batteries", None)

    # A dish of today needs food: the trip is for today, and it is still one.
    me.dish("Omelette", "Eggs")
    today = me.day()["Go to the shop"]
    assert (today["id"], today["due_day"]) == (trip["id"], str(TODAY))
    assert today["note"] == "Eggs, Batteries"
    assert me.someday() == {}

    # The hour the member chose stays.
    me.call("PATCH", f"plan/items/{trip['id']}", {"day": str(TOMORROW), "start": "18:00"})
    assert "Go to the shop" not in me.day()
    timed = me.call("GET", f"plan/day?day={TOMORROW}")["timed"]
    assert [(item["title"], item["start"]) for item in timed] == [("Go to the shop", "18:00")]


def test_what_is_bought_ends_the_trip_and_asks_for_the_receipts(me: Member) -> None:
    item = me.call("POST", "storage/items", {"name": "Eggs", "unit": "pcs", "pack": 10})
    me.call("POST", "storage/shopping", {"item_id": item["id"]})
    trip = me.someday()["Go to the shop"]
    [row] = me.call("GET", "storage/shopping")["items"]

    me.call("POST", "storage/shopping/marks", {"item_id": row["item_id"], "state": "checked"})
    # In the cart is not at home yet.
    assert me.call("GET", f"plan/items/{trip['id']}")["status"] == "planned"
    me.call("POST", "storage/shopping/finish")

    assert list(me.day()) == ["Scan the receipts"]
    assert me.call("GET", f"plan/items/{trip['id']}")["status"] == "done"


def test_an_order_waits_to_be_picked_up(me: Member) -> None:
    order = me.call("POST", "storage/orders", {"name": "Coffee"})
    assert me.someday() == {}
    me.call("PATCH", f"storage/orders/{order['id']}", {"state": "ready"})
    assert me.someday()["Pick up: Coffee"]["link"] == "/storage/orders"
    me.call("PATCH", f"storage/orders/{order['id']}", {"state": "received"})
    assert me.someday() == {}


def test_the_weight_goes_by_its_reminder(me: Member) -> None:
    me.turn_on(Section.HEALTH)
    weight = me.day()["Log your weight"]
    assert (weight["source_section"], weight["link"]) == ("health", "/health")
    assert weight["source_ref"].startswith("health.weight:")

    me.call("PUT", f"body-weights/{TODAY}", {"weight_kg": 70})
    assert me.day()["Log your weight"]["status"] == "done"


def test_a_reminder_put_off_is_no_item(me: Member) -> None:
    me.turn_on(Section.HEALTH)
    assert me.day()
    me.call("PUT", "reminders/health.weight/answer", {"answer": "later"})
    assert me.day() == {}


def test_a_section_turned_off_takes_its_items(me: Member) -> None:
    me.dish("Omelette", "Eggs")
    assert len(me.day()) == 2
    me.turn_on()
    assert me.day() == {}


def test_whoever_leaves_the_household_takes_nothing_along(me: Member) -> None:
    me.dish("Omelette", "Eggs")
    assert len(me.day()) == 2
    me.call("DELETE", "storage/household/me")
    assert (me.day(), me.someday()) == ({}, {})


def test_nobody_sees_the_home_of_others(
    me: Member, user_b: SignedInUser, db_session: Session
) -> None:
    me.dish("Omelette", "Eggs")
    other = Member(me.client, user_b, db_session)
    other.turn_on(Section.STORAGE)
    assert other.day() == {}
