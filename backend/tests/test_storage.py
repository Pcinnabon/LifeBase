"""The section Storage through the API: the journal, receipts, the shopping list, recipes,
the menu and the household. Made-up data only."""

import io
import json
import uuid
from collections.abc import Callable
from datetime import date, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import Engine, delete, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.cli.load_demo_expenses import main as load_demo_expenses
from app.cli.load_demo_storage import main as load_demo_storage
from app.core.config import get_settings
from app.core.storage import get_storage
from app.models import (
    HouseholdInvite,
    HouseholdMember,
    StockMovement,
    StorageOrder,
    StorageReceiptRow,
    User,
)
from app.models.common import utc_now
from app.services import household
from app.services.account_deletion import purge_due_accounts
from app.services.expenses.ofd import ParsedItem, ParsedReceipt, ReceiptLink
from app.services.expenses.receipts import add_receipt, delete_receipt
from app.services.pictures import MAX_UPLOAD_BYTES
from app.services.storage import categories, orders, reminders
from app.services.storage.guess import clean_name, guess, kind_of, size_in
from tests.conftest import SignedInUser

API = "/api/v1/storage"
TODAY = date(2026, 12, 25)
MILK_BARS = "4870000000012"
BARE = {"portions": 2, "ingredients": []}
MILK = "\u041c\u043e\u043b\u043e\u043a\u043e"  # "Milk" in Russian: receipts are printed so.


@pytest.fixture(autouse=True)
def today(monkeypatch: pytest.MonkeyPatch) -> dict[str, date]:
    """The member's today; a test can move it."""
    now = {"day": TODAY}

    def fake(user: User, moment: Any = None) -> date:
        return now["day"]

    storage = ("routers.storage", "services.storage.stock", "services.storage.reminders")
    for module in (*storage, "routers.reminders", "services.reminders.service"):
        monkeypatch.setattr(f"app.{module}.user_today", fake)
    return now


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


class Home:
    """What a member does in the section."""

    def __init__(self, client: TestClient, user: SignedInUser) -> None:
        self.client, self.user = client, user

    def call(self, method: str, path: str, expect: int = 200, **more: Any) -> Any:
        response = self.client.request(method, f"{API}/{path}", headers=self.user.headers, **more)
        assert response.status_code == expect, response.text
        return response.json() if response.content else None

    def get(self, path: str, **params: Any) -> Any:
        return self.call("GET", path, params=params)

    def refused(self, method: str, path: str, expect: int, body: Any = None) -> str:
        return str(self.call(method, path, expect, json=body)["error"]["code"])

    def item(self, name: str, **values: Any) -> Any:
        return self.call("POST", "items", 201, json={"name": name, **values})

    def change(self, item: Any, kind: str, **values: Any) -> Any:
        return self.call("POST", f"items/{item['id']}/changes", json={"kind": kind, **values})

    def categories(self) -> dict[str, str]:
        return {row["code"]: row["id"] for row in self.get("categories")["items"]}

    def shopping(self) -> dict[str, Any]:
        return {row["name"]: row for row in self.get("shopping")["items"]}

    def recipe(self, name: str, *rows: tuple[str, int | None, str | None], **more: Any) -> Any:
        body = {
            "name": name,
            "portions": 2,
            "ingredients": [{"name": n, "amount": a, "unit": u} for n, a, u in rows],
            **more,
        }
        self.call("POST", "recipes/batch", 201, json={"recipes": [body]})
        return next(one for one in self.get("recipes")["items"] if one["name"] == name)

    def meal(self, recipe: Any, day: date = TODAY, **more: Any) -> Any:
        body = {"recipe_id": recipe["id"], "date": day.isoformat(), **more}
        return self.call("POST", "meals", 201, json=body)


@pytest.fixture
def home(client: TestClient, user_a: SignedInUser) -> Home:
    return Home(client, user_a)


@pytest.fixture
def other(client: TestClient, user_b: SignedInUser) -> Home:
    return Home(client, user_b)


Bring = Callable[..., Any]


@pytest.fixture
def bring(home: Home, today: dict[str, date]) -> Bring:
    """Put an item into the storage so many days ago, several times; nobody writes down what
    is eaten."""

    def _bring(item: Any, *days_ago: int, amounts: tuple[int, ...] = ()) -> Any:
        for place, ago in enumerate(days_ago):
            today["day"] = TODAY - timedelta(days=ago)
            amount = amounts[place] if amounts else item["pack"]
            word = {"amount": amount} if item["unit"] else {"level": "enough"}
            item = home.change(item, "add", **word)
        today["day"] = TODAY
        return item

    return _bring


Buy = Callable[..., Any]


@pytest.fixture
def buy(db_session: Session) -> Buy:
    """Add a receipt the way the section Expenses does."""
    number = iter(range(100, 999))

    def _buy(home: Home, *rows: tuple[str | None, float], day: date = TODAY, **more: Any) -> Any:
        user = db_session.get_one(User, home.user.user.id)
        db_session.refresh(user)
        parsed = ParsedReceipt(
            seller=more.pop("seller", "Birch"),
            seller_bin=None,
            address=None,
            date=day,
            time="12:00",
            total_minor=1000 * next(number),
            refund=more.pop("refund", False),
            cash=False,
            items=[ParsedItem(name, quantity, 1000, **more) for name, quantity in rows],
        )
        link = ReceiptLink("010100000001", str(next(number)), day)
        receipt = add_receipt(db_session, user, link, parsed)
        db_session.commit()
        return receipt

    return _buy


# ---- The journal ----


def test_an_amount_is_the_sum_of_the_journal(home: Home) -> None:
    milk = home.item("Milk", unit="ml", amount=1000, minimum=500, pack=900)
    assert (milk["amount"], milk["low"], milk["at_home"]) == (1000, False, True)
    milk = home.change(milk, "take", amount=700)
    assert (milk["amount"], milk["low"]) == (300, True)
    # Never more than there is.
    milk = home.change(milk, "take", amount=5000)
    assert (milk["amount"], milk["at_home"]) == (0, False)
    milk = home.change(milk, "set", amount=250)
    assert milk["amount"] == 250
    milk = home.change(milk, "add", amount=900)
    assert milk["amount"] == 1150
    assert [row["reason"] for row in milk["history"]] == [
        "manual",
        "inventory",
        "manual",
        "manual",
        "manual",
    ]
    assert milk["history"][0]["member"] == "User A"
    # One row taken back.
    milk = home.call("DELETE", f"movements/{milk['history'][0]['id']}")
    assert milk["amount"] == 250


def test_a_level_is_the_last_word(home: Home) -> None:
    rice = home.item("Rice", unit=None, level="enough")
    assert (rice["level"], rice["amount"], rice["low"]) == ("enough", None, False)
    rice = home.change(rice, "set", level="low")
    assert (rice["level"], rice["low"], rice["at_home"]) == ("low", True, True)
    rice = home.change(rice, "set", level="none")
    assert (rice["low"], rice["at_home"]) == (True, False)
    rice = home.change(rice, "add", level="enough")
    assert rice["level"] == "enough"
    path = f"items/{rice['id']}/changes"
    body = {"kind": "add", "amount": 5}
    assert home.refused("POST", path, 422, body) == "storage_amount_invalid"
    wrong = {"name": "Oil", "unit": None, "amount": 1}
    assert home.refused("POST", "items", 422, wrong) == "storage_amount_invalid"


def test_the_oldest_is_eaten_first(home: Home) -> None:
    cream = home.item("Cream", unit="g", shelf_days=7)
    cream = home.change(cream, "add", amount=200, expires_on="2026-12-26")
    cream = home.change(cream, "add", amount=300)
    assert cream["expires_on"] == "2026-12-26"
    assert cream["lots"] == [
        {"expires_on": "2026-12-26", "amount": 200},
        {"expires_on": "2027-01-01", "amount": 300},
    ]
    cream = home.change(cream, "take", amount=250)
    assert cream["lots"] == [{"expires_on": "2027-01-01", "amount": 250}]
    movement = next(row for row in cream["history"] if row["delta"] == 300)
    changed = home.call("PATCH", f"movements/{movement['id']}", json={"expires_on": "2026-12-30"})
    assert changed["expires_on"] == "2026-12-30"
    # Nothing left, nothing spoils.
    assert home.change(cream, "set", amount=0)["expires_on"] is None


def test_nothing_frozen_spoils(home: Home) -> None:
    codes = home.categories()
    values = {"unit": "g", "shelf_days": 3, "amount": 500}
    assert home.item("Beef", category_id=codes["meat"], **values)["expires_on"] == "2026-12-28"
    assert home.item("Mince", category_id=codes["frozen"], **values)["expires_on"] is None


# ---- What is bought as a habit ----

MILK_WEEKLY = (28, 21, 14, 7, 0)


@pytest.mark.parametrize(
    ("days_ago", "days", "asked_after"),
    [
        # Ten litres of milk a week.
        (MILK_WEEKLY, 7, 9),
        ((14, 7, 0), 7, 9),
        # A pack of buckwheat every one or two months.
        ((135, 105, 45, 0), 45, 57),
        # A pack of salt twice a year.
        ((540, 360, 180, 0), 180, 225),
        # One long holiday changes nothing.
        ((58, 51, 44, 14, 7, 0), 7, 9),
        # Twice is a coincidence.
        ((7, 0), None, None),
        # Now after five days, now after three months.
        ((107, 102, 12, 0), None, None),
        # What was bought too long ago is no habit.
        ((900, 800, 0), None, None),
    ],
)
def test_a_habit_and_its_question(
    home: Home,
    today: dict[str, date],
    bring: Bring,
    days_ago: tuple[int, ...],
    days: int | None,
    asked_after: int | None,
) -> None:
    item = bring(home.item("Food", unit="g", pack=800), *days_ago)
    path = f"items/{item['id']}"
    if days is None:
        assert (item["habit"], item["days_left"]) == (None, None)
        today["day"] = TODAY + timedelta(days=400)
        assert not home.get(path)["doubtful"]
        return
    assert asked_after is not None
    assert item["habit"] == {"amount": 800, "days": days, "last_on": TODAY.isoformat()}
    today["day"] = TODAY + timedelta(days=asked_after - 1)
    assert (home.get(path)["doubtful"], home.get("overview")["doubtful"]) == (False, [])
    today["day"] = TODAY + timedelta(days=asked_after)
    item = home.get(path)
    assert (item["doubtful"], item["days_left"]) == (True, 0)
    assert [one["name"] for one in home.get("overview")["doubtful"]] == ["Food"]
    # A question and nothing more: nothing is written off, nothing goes to the list.
    assert (item["amount"], item["low"]) == (800 * len(days_ago), False)
    assert (home.shopping(), home.get("overview")["low"]) == ({}, [])


def test_a_question_waits_for_what_there_is(
    home: Home, today: dict[str, date], bring: Bring
) -> None:
    # Twice as much lasts twice as long.
    milk = home.item("Milk", unit="ml", pack=1000)
    milk = bring(milk, 21, 14, 7, 0, amounts=(5000, 5000, 5000, 10_000))
    assert (milk["habit"]["amount"], milk["days_left"]) == (5000, 14)
    # Somebody looked: it is counted from that word.
    milk = home.change(milk, "set", amount=2500)
    assert (milk["amount"], milk["days_left"]) == (2500, 3)
    today["day"] = TODAY + timedelta(days=4)
    assert not home.get(f"items/{milk['id']}")["doubtful"]
    today["day"] = TODAY + timedelta(days=5)
    assert home.get(f"items/{milk['id']}")["doubtful"]
    # And what somebody has taken out as well.
    milk = home.change(milk, "take", amount=500)
    assert (milk["doubtful"], milk["days_left"]) == (False, 2)
    # New milk is the best answer.
    assert home.change(milk, "add", amount=5000)["days_left"] >= 7


def test_the_answers_to_the_question(home: Home, today: dict[str, date], bring: Bring) -> None:
    milk = bring(home.item("Milk", unit="ml", pack=900, minimum=100), *MILK_WEEKLY)
    path = f"items/{milk['id']}"
    today["day"] = TODAY + timedelta(days=9)
    # "There is": only later again, nobody has said how much.
    milk = home.call("POST", f"{path}/check", json={"answer": "there_is"})
    assert (milk["doubtful"], milk["amount"], len(milk["history"])) == (False, 4500, 5)
    today["day"] += timedelta(days=4)
    assert home.get(path)["doubtful"]
    # "It has run out": to the shopping list, as much as usual.
    milk = home.call("POST", f"{path}/check", json={"answer": "run_out"})
    assert (milk["doubtful"], milk["amount"], milk["low"]) == (False, 0, True)
    assert home.shopping()["Milk"]["amount"] == 900
    # "Not needed": no more questions, and the minimum of the member stays.
    home.change(milk, "add", amount=900)
    today["day"] += timedelta(days=30)
    assert home.get(path)["doubtful"]
    milk = home.call("POST", f"{path}/check", json={"answer": "not_needed"})
    assert (milk["doubtful"], milk["ask"], milk["minimum"]) == (False, False, 100)
    today["day"] += timedelta(days=30)
    assert not home.get(path)["doubtful"]
    # A member changes their mind; a switch cannot be emptied.
    assert home.call("PATCH", path, json={"ask": True, "by_order": None})["doubtful"]
    assert home.get(path)["by_order"] is False
    home.refused("POST", f"{path}/check", 422, {"answer": "maybe"})


def test_no_question_when_it_is_coming(home: Home, today: dict[str, date], bring: Bring) -> None:
    milk = bring(home.item("Milk", unit="ml", pack=900), *MILK_WEEKLY)
    path = f"items/{milk['id']}"
    today["day"] = TODAY + timedelta(days=10)
    assert home.get(path)["doubtful"]
    # Somebody goes for it already.
    home.call("POST", "shopping", json={"item_id": milk["id"]})
    assert not home.get(path)["doubtful"]
    home.call("POST", "shopping/marks", json={"item_id": milk["id"], "state": "removed"})
    assert home.get(path)["doubtful"]
    # Ordered.
    order = home.call("POST", "orders", 201, json={"name": "Milk", "item_id": milk["id"]})
    assert not home.get(path)["doubtful"]
    home.call("DELETE", f"orders/{order['id']}", 204)
    # On the list by the minimum of the member.
    assert not home.call("PATCH", path, json={"minimum": 5000})["doubtful"]
    # Not to be offered at all.
    assert not home.call("PATCH", path, json={"minimum": 0})["doubtful"]


def test_a_habit_of_an_item_with_a_level(home: Home, today: dict[str, date], bring: Bring) -> None:
    salt = bring(home.item("Salt", unit=None), 90, 60, 30, 0)
    path = f"items/{salt['id']}"
    assert salt["habit"] == {"amount": None, "days": 30, "last_on": TODAY.isoformat()}
    today["day"] = TODAY + timedelta(days=38)
    assert home.get(path)["doubtful"]
    salt = home.call("POST", f"{path}/check", json={"answer": "run_out"})
    assert (salt["level"], salt["low"], salt["doubtful"]) == ("none", True, False)
    assert list(home.shopping()) == ["Salt"]


def test_a_dish_and_a_refund_are_no_habit(
    home: Home, buy: Buy, today: dict[str, date], bring: Bring
) -> None:
    flour = bring(home.item("Flour", unit="g", pack=1000), 60, 30, 0)
    # Some went into a dish: the rest is used as before.
    meal = home.meal(home.recipe("Bread", ("Flour", 300, "g")))
    home.call("POST", f"meals/{meal['id']}/cooked")
    flour = home.get(f"items/{flour['id']}")
    assert (flour["habit"]["days"], flour["days_left"]) == (30, 30)
    # A purchase that went back was no purchase.
    tea = home.item("Tea", unit="g", pack=100)
    bring(tea, 60, 30, amounts=(100, 100))
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": tea["id"], "pack": 100})
    home.call("POST", "scans", json={"lines": [{"item_id": tea["id"], "amount": 100}]})
    assert home.get(f"items/{tea['id']}")["habit"]["days"] == 30


def test_items_are_found_and_changed(home: Home) -> None:
    codes = home.categories()
    milk = home.item("Milk", unit="ml", category_id=codes["dairy"], amount=100)
    home.item("Soap", unit=None, category_id=codes["hygiene"])
    assert [one["name"] for one in home.get("items")["items"]] == ["Milk", "Soap"]
    assert home.get("items", at_home=True)["total"] == 1
    assert home.get("items", category_id=codes["dairy"])["total"] == 1
    assert home.get("items", q="SOA")["total"] == 1
    path = f"items/{milk['id']}"
    assert home.refused("PATCH", path, 409, {"name": "soap"}) == "storage_name_exists"
    assert home.refused("PATCH", path, 409, {"unit": "g"}) == "storage_unit_in_use"
    wrong = {"category_id": milk["id"]}
    assert home.refused("PATCH", path, 404, wrong) == "storage_category_not_found"
    changed = home.call("PATCH", path, json={"name": "Whole milk", "minimum": 200})
    assert (changed["name"], changed["low"]) == ("Whole milk", True)
    assert home.refused("POST", "items", 409, {"name": "SOAP"}) == "storage_name_exists"
    home.call("DELETE", path, 204)
    assert home.refused("GET", path, 404) == "storage_not_found"


# ---- Another unit ----


def test_another_unit_starts_the_journal_anew(home: Home, bring: Bring) -> None:
    milk = bring(home.item("Milk", unit="pcs", minimum=2, enough=6, pack=1), 21, 14, 7, 0)
    assert (milk["amount"], milk["habit"]["days"]) == (4, 7)
    path = f"items/{milk['id']}"
    # Never by accident: the client says how much there is now.
    assert home.refused("PATCH", path, 409, {"unit": "ml"}) == "storage_unit_in_use"
    body = {"unit": "ml", "recount": {"amount": 2700}, "pack": 900, "enough": 5400, "minimum": 900}
    milk = home.call("PATCH", path, json=body)
    assert (milk["unit"], milk["amount"], milk["pack"]) == ("ml", 2700, 900)
    assert (milk["minimum"], milk["enough"]) == (900, 5400)
    assert [(row["delta"], row["reason"]) for row in milk["history"]] == [(2700, "inventory")]
    # Four purchases of pieces are no habit of millilitres.
    assert milk["habit"] is None
    assert bring(milk, 0)["habit"] is None
    # What is not said again is empty.
    eggs = home.item("Eggs", amount=10, minimum=3, enough=20, pack=10)
    eggs = home.call("PATCH", f"items/{eggs['id']}", json={"unit": "g", "recount": {"amount": 0}})
    assert [eggs[key] for key in ("amount", "minimum", "enough", "pack")] == [0, None, None, None]


def test_from_pieces_to_by_eye_and_back(home: Home) -> None:
    rice = home.item("Rice", amount=2)
    path = f"items/{rice['id']}"
    rice = home.call("PATCH", path, json={"unit": None, "recount": {"level": "low"}})
    assert (rice["unit"], rice["amount"], rice["level"], rice["low"]) == (None, None, "low", True)
    rice = home.call("PATCH", path, json={"unit": "g", "recount": {"amount": 800}})
    assert (rice["amount"], rice["level"], len(rice["history"])) == (800, None, 1)
    for unit, wrong in (
        ("pcs", {"level": "low"}),
        ("pcs", {}),
        ("pcs", {"amount": 1, "level": "low"}),
        (None, {"amount": 5}),
        (None, {}),
    ):
        body = {"unit": unit, "recount": wrong}
        assert home.refused("PATCH", path, 422, body) == "storage_amount_invalid"
    low: dict[str, Any] = {"recount": {"amount": 1}, "minimum": 5, "enough": 2}
    wrong = {"unit": "pcs", **low}
    assert home.refused("PATCH", path, 422, wrong) == "storage_minimum_invalid"
    # Nothing of a refused change is left, and the same unit is no change.
    body = {"unit": "g", "recount": {"amount": 1}}
    assert home.call("PATCH", path, json=body)["amount"] == 800


def test_another_unit_in_recipes_and_on_the_list(home: Home) -> None:
    flour = home.item("Flour", unit="g", amount=100)
    bread = home.recipe("Bread", ("Flour", 500, "g"), ("Salt", None, None))
    cooked = home.meal(bread)
    home.call("POST", f"meals/{cooked['id']}/cooked")
    home.meal(bread, TODAY + timedelta(days=1))
    assert home.get(f"items/{flour['id']}")["recipes"] == ["Bread"]
    row = home.call("POST", "shopping", json={"item_id": flour["id"], "amount": 2000})
    assert home.shopping()["Flour"]["amount"] == 2000, row
    body = {"unit": "pcs", "recount": {"amount": 1}}
    flour = home.call("PATCH", f"items/{flour['id']}", json=body)
    # Half a thousand pieces of flour would be a lie.
    assert flour["recipes"] == []
    rows = home.get(f"recipes/{bread['id']}")["ingredients"]
    assert {one["name"]: one["amount"] for one in rows} == {"Flour": None, "Salt": None}
    assert home.shopping()["Flour"]["amount"] is None
    # The dish that was cooked gives nothing back, and the next one takes nothing out.
    home.call("DELETE", f"meals/{cooked['id']}/cooked")
    assert home.get(f"items/{flour['id']}")["amount"] == 1


def test_another_unit_in_orders(home: Home) -> None:
    food = home.item("Cat food", amount=3)
    words = {"name": "Cat food", "item_id": food["id"], "amount": 12}
    came = home.call("POST", "orders", 201, json=words)
    home.call("POST", f"orders/{came['id']}/receive", json={"item_id": food["id"], "amount": 12})
    home.call("POST", "orders", 201, json=words)
    body = {"unit": "g", "recount": {"amount": 1275}, "pack": 85}
    food = home.call("PATCH", f"items/{food['id']}", json=body)
    [waiting] = home.get("orders")["items"]
    assert (waiting["item"]["id"], waiting["unit"], waiting["amount"]) == (food["id"], "g", None)
    # Twelve pieces came, and it stays so.
    [received] = home.get("orders", state="received")["items"]
    assert (received["item"], received["unit"], received["amount"]) == (None, "pcs", 12)
    home.call("PATCH", f"orders/{received['id']}", json={"state": "ordered"})
    assert home.get(f"items/{food['id']}")["amount"] == 1275


def test_receipts_after_another_unit(home: Home, buy: Buy, db_session: Session) -> None:
    home.item("Salt", unit=None)
    old = buy(home, ("Milk Meadow 1 l", 2), ("Kefir Meadow", 3), ("Cheese by weight", 1))
    answers = [
        {"row_id": row["id"], "item": {"name": name, "unit": "pcs"}, "pack": 1}
        for row, name in zip(rows_of(home), ("Milk", "Kefir", "Cheese"), strict=True)
    ]
    home.call("POST", "receipts/answers", json={"rows": answers})
    items = {one["name"]: one for one in home.get("items")["items"]}
    assert (items["Milk"]["amount"], items["Kefir"]["amount"]) == (2, 3)
    for name, unit, pack in (("Milk", "ml", None), ("Kefir", "ml", 450), ("Cheese", "g", None)):
        body = {"unit": unit, "recount": {"amount": 500}, "pack": pack}
        home.call("PATCH", f"items/{items[name]['id']}", json=body)
    # The name says a litre, the member said 450 ml, and of the cheese nobody knows.
    buy(home, ("Milk Meadow 1 l", 1), ("Kefir Meadow", 2), ("Cheese by weight", 1))
    amounts = {one["name"]: one["amount"] for one in home.get("items")["items"]}
    assert (amounts["Milk"], amounts["Kefir"], amounts["Cheese"]) == (1500, 1400, 500)
    asked = [row["printed_name"] for row in rows_of(home) if row["state"] == "open"]
    assert asked == ["Cheese by weight"]
    # The receipt from before takes nothing back: its food is counted in no gram.
    user = db_session.get_one(User, home.user.user.id)
    delete_receipt(db_session, user, old)
    db_session.commit()
    assert {one["name"]: one["amount"] for one in home.get("items")["items"]} == amounts


def test_a_bar_code_after_another_unit(home: Home) -> None:
    beans = home.item("Beans", amount=2)
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": beans["id"], "pack": 1})
    home.call("PUT", "barcodes/2212345004324", json={"item_id": beans["id"], "pack": 1})
    path = f"items/{beans['id']}"
    body = {"unit": "g", "recount": {"amount": 800}, "pack": 400}
    beans = home.call("PATCH", path, json=body)
    assert {one["pack"] for one in beans["barcodes"]} == {400, 1000}
    beans = home.call("PATCH", path, json={"unit": None, "recount": {"level": "enough"}})
    assert {one["pack"] for one in beans["barcodes"]} == {1}
    # Without a size the scanner asks again; what a shop weighs says its weight itself.
    beans = home.call("PATCH", path, json={"unit": "g", "recount": {"amount": 100}})
    assert [one["pack"] for one in beans["barcodes"]] == [1000]
    assert home.get(f"barcodes/{MILK_BARS}")["item"] is None


def test_another_household_keeps_its_unit(home: Home, other: Home) -> None:
    milk = home.item("Milk", amount=2)
    body = {"unit": "ml", "recount": {"amount": 1}}
    assert other.refused("PATCH", f"items/{milk['id']}", 404, body) == "storage_not_found"
    mine = home.get(f"items/{milk['id']}")
    assert (mine["unit"], mine["amount"], len(mine["history"])) == ("pcs", 2, 1)
    # The same name at another home has nothing to do with it.
    theirs = other.item("Milk", amount=5)
    other.recipe("Porridge", ("Milk", 2, "pcs"))
    home.recipe("Cocoa", ("Milk", 1, "pcs"))
    assert home.call("PATCH", f"items/{milk['id']}", json=body)["recipes"] == []
    theirs = other.get(f"items/{theirs['id']}")
    assert (theirs["unit"], theirs["amount"], theirs["recipes"]) == ("pcs", 5, ["Porridge"])


def test_limits(home: Home, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("MAX_STOCK_ITEMS_PER_HOUSEHOLD", "1")
    monkeypatch.setenv("MAX_RECIPES_PER_HOUSEHOLD", "1")
    get_settings.cache_clear()
    home.item("Milk")
    assert home.refused("POST", "items", 409, {"name": "Eggs"}) == "storage_limit_reached"
    home.recipe("Omelette")
    body = {"recipes": [{"name": "Soup", "portions": 2, "ingredients": []}]}
    assert home.refused("POST", "recipes/batch", 409, body) == "storage_limit_reached"


def test_categories(home: Home) -> None:
    assert {"dairy", "meat", "produce", "frozen", "cleaning"} < set(home.categories())
    pets = home.call("POST", "categories", 201, json={"name": "Pets"})
    assert home.refused("POST", "categories", 409, {"name": "pets"}) == "storage_name_exists"
    food = home.item("Cat food", category_id=pets["id"])
    path = f"categories/{pets['id']}"
    assert home.call("PATCH", path, json={"name": "Cat"})["name"] == "Cat"
    home.call("DELETE", path, 204)
    assert home.get(f"items/{food['id']}")["category_id"] is None
    assert home.refused("DELETE", path, 404) == "storage_category_not_found"


def test_packages_of_one_size(home: Home) -> None:
    milk = home.item("Milk", unit="ml", pack=450, amount=3600)
    assert milk["packages"] == {"count": 8, "size": 450}
    path = f"items/{milk['id']}/changes"
    # An open one is what is over the whole ones.
    used = home.call("POST", path, json={"kind": "take", "amount": 200})
    assert (used["amount"], used["packages"]["count"]) == (3400, 7)
    # Two sizes at once are not one count; the item keeps the last size for the next time.
    more = home.call("POST", path, json={"kind": "add", "amount": 1800, "pack": 900})
    assert (more["amount"], more["packages"], more["pack"]) == (5200, None, 900)
    left = home.call("POST", path, json={"kind": "set", "amount": 1800})
    assert left["packages"] == {"count": 2, "size": 900}
    # One package, pieces and an amount without whole packages say nothing.
    assert home.item("Cream", unit="g", pack=200, amount=200)["packages"] is None
    assert home.item("Eggs", unit="pcs", pack=10, amount=20)["packages"] is None
    assert home.item("Cheese", unit="g", pack=200, amount=500)["packages"] is None


# ---- What a printed name says ----


@pytest.mark.parametrize(
    ("printed", "size"),
    [
        ("Milk 0,9 l", ("ml", 900)),
        ("Tea 25 pcs 50 g", ("g", 50)),
        ("Yogurt 4x125 g", ("g", 500)),
        ("Eggs 10 pcs", ("pcs", 10)),
        ("Cream 20%", None),
        ("Lamp 100 glass", None),
    ],
)
def test_the_size_of_a_package(printed: str, size: tuple[str, int] | None) -> None:
    found = size_in(printed)
    assert (found and (found[0].value, found[1])) == size


def test_a_guess() -> None:
    assert clean_name(f"{MILK} \u00abMeadow\u00bb 2,5% 1 l") == MILK
    assert clean_name("Apples, kg") == "Apples"
    # A name with nothing but a brand stays.
    assert clean_name('"Fizz"') == '"Fizz"'
    assert (kind_of(f"{MILK} 1 l").category, kind_of(f"{MILK} 1 l").shelf_days) == ("dairy", 6)
    assert kind_of("Rice long 800 g").unit is None
    said = guess("Chicken fillet", 0.734, [])
    assert (said.kind.unit, said.pack) == ("g", 1000)
    assert guess("Bag for life", 1, []).skip
    assert guess("Bolt M6", 3, []).kind.unit == "pcs"


# ---- Receipts ----


def rows_of(home: Home) -> list[Any]:
    [receipt] = home.get("receipts", open=True)["items"]
    return list(receipt["rows"])


def accept(home: Home, rows: list[Any], **more: Any) -> Any:
    """What "All right" sends: every offer as it is."""
    answers = []
    for row in rows:
        offer = row["offer"]
        answer = {"row_id": row["id"], "pack": offer["pack"], **more}
        if offer["skip"]:
            answer["skip"] = True
        elif offer["item_id"]:
            answer["item_id"] = offer["item_id"]
        else:
            keys = ("name", "unit", "category_id", "shelf_days")
            answer["item"] = {key: offer[key] for key in keys}
        answers.append(answer)
    return home.call("POST", "receipts/answers", json={"rows": answers})


def test_a_receipt_asks_once(home: Home, buy: Buy) -> None:
    home.item("Milk", unit="ml")
    buy(home, ("Milk Meadow 2.5% 1 l", 2), ("Rice long 800 g", 1), ("Bag", 1), ("Beef", 0.512))
    overview = home.get("overview")
    assert (overview["receipts"], overview["receipt_rows"], overview["at_home"]) == (1, 4, 0)
    rows = rows_of(home)
    assert [row["offer"]["name"] for row in rows][1:] == ["Rice long", "Bag", "Beef"]
    assert rows[0]["offer"]["item_id"] is not None
    assert [row["offer"]["item_name"] for row in rows] == ["Milk", None, None, None]
    assert accept(home, rows)["open"] == 0
    at_home = {one["name"]: one for one in home.get("items", at_home=True)["items"]}
    assert at_home["Milk"]["amount"] == 2000
    assert at_home["Rice long"]["level"] == "enough"
    assert at_home["Beef"]["amount"] == 512
    assert at_home["Beef"]["expires_on"] == "2026-12-28"
    assert "Bag" not in at_home

    # The second receipt goes in without questions.
    buy(home, ("Milk Meadow 2.5% 1 l", 1), ("Bag", 2), ("Beef", 0.3))
    assert home.get("overview")["receipt_rows"] == 0
    milk = home.get(f"items/{at_home['Milk']['id']}")
    assert (milk["amount"], milk["names"]) == (3000, ["Milk Meadow 2.5% 1 l"])
    assert milk["history"][0]["reason"] == "receipt"
    rules = home.get("rules")["items"]
    assert [(rule["name"], rule["item_name"]) for rule in rules] == [
        ("Bag", None),
        ("Beef", "Beef"),
        ("Milk Meadow 2.5% 1 l", "Milk"),
        ("Rice long 800 g", "Rice long"),
    ]
    home.call("DELETE", f"rules/{rules[0]['id']}", 204)
    home.call("DELETE", f"rules/{rules[1]['id']}", 204)
    buy(home, ("Bag", 1), ("Beef", 1))
    assert home.get("overview")["receipt_rows"] == 2


def test_an_answer_settles_the_other_receipts(home: Home, buy: Buy) -> None:
    home.get("overview")
    home.item("Salt", unit=None)
    buy(home, ("Bread", 1))
    buy(home, ("Bread", 2))
    first = home.get("receipts", open=True)["items"][0]
    accept(home, first["rows"])
    assert home.get("receipts", open=True)["total"] == 0
    [bread] = home.get("items", at_home=True)["items"]
    assert bread["amount"] == 3


def test_a_receipt_taken_back_takes_its_food(home: Home, buy: Buy, db_session: Session) -> None:
    home.item("Salt", unit=None)
    receipt = buy(home, ("Bread", 2))
    accept(home, rows_of(home))
    user = db_session.get_one(User, home.user.user.id)
    delete_receipt(db_session, user, receipt)
    db_session.commit()
    assert home.get("items", at_home=True)["total"] == 0


def test_a_refund_takes_out(home: Home, buy: Buy) -> None:
    home.item("Salt", unit=None)
    buy(home, ("Bread", 3))
    accept(home, rows_of(home))
    buy(home, ("Bread", 1), refund=True)
    [bread] = home.get("items", at_home=True)["items"]
    assert bread["amount"] == 2


def test_a_wrong_answer_is_asked_again(home: Home, buy: Buy) -> None:
    salt = home.item("Salt", unit=None)
    buy(home, ("Bread", 2))
    [row] = rows_of(home)
    body = {"rows": [{"row_id": row["id"], "item_id": salt["id"]}]}
    home.call("POST", "receipts/answers", json=body)
    assert home.get(f"items/{salt['id']}")["level"] == "enough"
    home.call("POST", f"receipts/rows/{row['id']}/reopen", 204)
    assert home.get(f"items/{salt['id']}")["level"] is None
    assert home.get("rules")["total"] == 0
    [row] = rows_of(home)
    body = {"rows": [{"row_id": row["id"], "skip": True, "remember": False}]}
    home.call("POST", "receipts/answers", json=body)
    # Not remembered: the next one is asked about.
    buy(home, ("Bread", 1))
    assert home.get("overview")["receipt_rows"] == 1


def test_a_code_without_a_name(home: Home, buy: Buy) -> None:
    home.item("Salt", unit=None)
    buy(home, (None, 1), gtin="04870000000110")
    [row] = rows_of(home)
    assert (row["printed_name"], row["offer"]["name"]) == (None, "")
    item = {"name": "Biscuits", "unit": "g"}
    body = {"rows": [{"row_id": row["id"], "item": item, "pack": 150}]}
    home.call("POST", "receipts/answers", json=body)
    # The bar code is known under any name.
    buy(home, ("Biscuits Crumb", 2), gtin="04870000000110")
    [biscuits] = home.get("items", at_home=True)["items"]
    assert (biscuits["amount"], biscuits["pack"]) == (450, 150)


def test_answers_are_checked(home: Home, buy: Buy) -> None:
    home.item("Salt", unit=None)
    buy(home, ("Bread", 1))
    [row] = rows_of(home)
    nowhere = {"rows": [{"row_id": str(uuid.uuid4()), "skip": True}]}
    assert home.refused("POST", "receipts/answers", 404, nowhere) == "storage_not_found"
    unknown = {"rows": [{"row_id": row["id"], "item_id": str(uuid.uuid4())}]}
    assert home.refused("POST", "receipts/answers", 404, unknown) == "storage_not_found"
    both = {"rows": [{"row_id": row["id"], "skip": True, "item": {"name": "Bread"}}]}
    assert home.refused("POST", "receipts/answers", 422, both) == "validation_error"


def test_a_member_without_the_section_keeps_nothing(home: Home, buy: Buy) -> None:
    buy(home, ("Bread", 1), day=TODAY - timedelta(days=2))
    buy(home, ("Bread", 1), day=TODAY - timedelta(days=20))
    assert home.get("overview")["empty"]
    # They can start with the receipts of the last week.
    assert home.call("POST", "receipts/import", json={"days": 7}) == {"receipts": 1, "open": 1}
    assert home.call("POST", "receipts/import", json={"days": 7}) == {"receipts": 0, "open": 1}
    me = home.client.get("/api/v1/auth/me", headers=home.user.headers).json()
    assert "storage" in me["enabled_sections"]


# ---- Shopping ----


def test_the_list_counts_itself(home: Home) -> None:
    home.item("Milk", unit="ml", amount=300, minimum=500, pack=900)
    home.item("Rice", unit=None, level="low")
    home.item("Beef", unit="g", amount=100)
    dish = home.recipe("Stew", ("Beef", 400, "g"), ("Onion", 150, "g"), ("Pepper", 1, "pcs"))
    home.meal(dish, TODAY + timedelta(days=1), portions=4)
    # Next month is not this week's shopping.
    home.meal(dish, TODAY + timedelta(days=30))
    found = home.shopping()
    assert list(found) == ["Beef", "Onion", "Pepper", "Milk", "Rice"]
    beef = found["Beef"]
    assert (beef["amount"], beef["reason"], beef["meal"]) == (700, "meal", "Stew")
    assert beef["need_by"] == "2026-12-26"
    assert (found["Milk"]["amount"], found["Milk"]["reason"]) == (900, "low")
    assert (found["Rice"]["amount"], found["Rice"]["reason"]) == (None, "low")
    assert found["Onion"]["amount"] == 300


def test_twelve_cartons_are_enough(home: Home) -> None:
    """The example of the author: 12 cartons of 500 ml, bought before the last one."""
    milk = home.item("Milk", unit="ml", amount=6000, enough=6000, minimum=2000, pack=500)
    assert (milk["buy_at"], milk["minimum"]) == (2000, 2000)
    milk = home.change(milk, "take", amount=3500)
    assert (milk["low"], home.shopping()) == (False, {})
    milk = home.change(milk, "take", amount=500)
    line = home.shopping()["Milk"]
    # Four are left, so eight more make twelve.
    assert (line["amount"], line["left"], line["enough"]) == (4000, 2000, 6000)
    assert (line["reason"], milk["low"]) == ("low", True)
    # An open one is not a whole one.
    home.change(milk, "take", amount=200)
    assert home.shopping()["Milk"]["amount"] == 4500


def test_the_minimum_is_only_what_the_member_says(home: Home) -> None:
    milk = home.item("Milk", unit="ml", amount=3000, enough=6000, pack=500)
    path = f"items/{milk['id']}"
    # Nobody has said: when nothing is left.
    assert (milk["minimum"], milk["buy_at"], milk["low"]) == (None, 0, False)
    milk = home.call("PATCH", path, json={"minimum": 3000})
    assert (milk["minimum"], milk["buy_at"], milk["low"]) == (3000, 3000, True)
    assert home.call("PATCH", path, json={"enough": 9000})["minimum"] == 3000
    assert home.call("PATCH", path, json={"minimum": 0})["buy_at"] == 0
    assert home.shopping() == {}
    # Without enough a zero says that it is not to be offered.
    assert home.call("PATCH", path, json={"enough": None})["buy_at"] is None
    home.change(milk, "set", amount=0)
    assert home.shopping() == {}


def test_a_minimum_is_below_enough(home: Home) -> None:
    code = "storage_minimum_invalid"
    body = {"name": "Milk", "unit": "ml", "enough": 6000, "minimum": 6000}
    assert home.refused("POST", "items", 422, body) == code
    milk = home.item("Milk", unit="ml", enough=6000, minimum=2000)
    path = f"items/{milk['id']}"
    assert home.refused("PATCH", path, 422, {"minimum": 7000}) == code
    assert home.refused("PATCH", path, 422, {"enough": 2000}) == code
    assert home.get(path)["enough"] == 6000
    # Without enough there is nothing to compare with.
    assert home.call("PATCH", path, json={"enough": None, "minimum": 7000})["buy_at"] == 7000


@pytest.mark.parametrize(
    ("enough", "minimum"), [(1, 0), (2, 1), (3, 1), (4, 1), (5, 2), (12, 4), (30, 10)]
)
def test_a_third_to_start_with(home: Home, enough: int, minimum: int) -> None:
    # Eggs one by one, whatever they are sold in; milk in whole cartons.
    assert home.get("minimum", enough=enough, unit="pcs", pack=10) == {"amount": minimum}
    hint = home.get("minimum", enough=enough * 500, unit="ml", pack=500)
    assert hint == {"amount": minimum * 500}


def test_the_menu_leaves_less_than_the_minimum(home: Home) -> None:
    home.item("Eggs", unit="pcs", amount=8, enough=12, minimum=4, pack=10)
    home.item("One", unit="pcs", amount=1, enough=1)
    assert home.shopping() == {}
    home.meal(home.recipe("Omelette", ("Eggs", 5, "pcs")), TODAY)
    eggs = home.shopping()["Eggs"]
    assert (eggs["amount"], eggs["reason"], eggs["left"]) == (10, "low", 8)


def test_how_much_to_buy(home: Home, bring: Bring) -> None:
    """Up to enough; without a word on that, as much as the member usually takes."""
    milk = bring(home.item("Milk", unit="ml", pack=500), 21, 14, 7, amounts=(5000, 5000, 5000))
    home.change(milk, "set", amount=0)
    assert home.shopping()["Milk"]["amount"] == 5000
    path = f"items/{milk['id']}"
    home.call("PATCH", path, json={"enough": 3000})
    assert home.shopping()["Milk"]["amount"] == 3000
    # The dishes of the week need more than that.
    home.call("PATCH", path, json={"enough": None})
    home.meal(home.recipe("Feast", ("Milk", 7200, "ml")))
    line = home.shopping()["Milk"]
    assert (line["amount"], line["reason"]) == (7500, "meal")


def test_what_has_run_out_does_not_disappear(home: Home, buy: Buy, today: dict[str, date]) -> None:
    """Without a minimum, "Run out" took it off every list, though nothing was deleted."""
    milk = home.item("Milk", unit="ml", amount=1000, pack=500)
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 500})
    assert (milk["buy_at"], home.shopping()) == (0, {})
    milk = home.change(milk, "set", amount=0)
    # Its journal and its bar codes stay.
    assert (len(milk["history"]), len(milk["barcodes"]), milk["at_home"]) == (2, 1, False)
    line = home.shopping()["Milk"]
    assert (line["amount"], line["reason"], line["left"]) == (500, "low", 0)
    assert [one["name"] for one in home.get("overview")["low"]] == ["Milk"]
    assert [one["name"] for one in home.get("items", at_home=False)["items"]] == ["Milk"]
    # Only what a dish needs, and nothing that has never been at home.
    home.meal(home.recipe("Porridge", ("Milk", 700, "ml"), ("Oats", 100, "g")), TODAY)
    found = home.shopping()
    assert (found["Milk"]["amount"], found["Oats"]["reason"]) == (1000, "meal")
    path = f"items/{milk['id']}"
    honey = home.item("Honey", unit="g")
    assert "Honey" not in home.shopping()
    # Nobody knows how much: no number.
    home.change(home.change(honey, "add", amount=300), "take", amount=300)
    assert home.shopping()["Honey"]["amount"] is None
    home.call("PATCH", f"items/{honey['id']}", json={"minimum": 0})
    # A member may say that it is not needed any more; and a month says the same.
    home.call("DELETE", f"recipes/{home.get('recipes')['items'][0]['id']}", 204)
    assert "Milk" in home.shopping()
    today["day"] = TODAY + timedelta(days=31)
    assert "Milk" not in home.shopping()
    today["day"] = TODAY
    home.call("PATCH", path, json={"minimum": 0})
    assert home.shopping() == {}


def test_the_cart(home: Home, buy: Buy) -> None:
    milk = home.item("Milk", unit="ml", amount=0, minimum=500, pack=900)
    home.call("POST", "shopping", json={"text": "Batteries", "amount": 4})
    # Known words find the item.
    home.item("Tea", unit=None, level="enough")
    home.call("POST", "shopping", json={"text": "tea"})
    found = home.shopping()
    assert found["Tea"]["item_id"] is not None
    assert found["Batteries"]["item_id"] is None
    mark = {"item_id": milk["id"], "state": "checked"}
    home.call("POST", "shopping/marks", json=mark)
    batteries = {"row_id": found["Batteries"]["row_id"], "state": "checked"}
    home.call("POST", "shopping/marks", json=batteries)
    found = home.shopping()
    assert [row["checked"] for row in found.values()] == [False, True, True]
    assert home.get("overview")["to_buy"] == 1
    # Words are crossed out: nothing of them has come into the storage.
    assert home.call("POST", "shopping/finish") == {"added": 1}
    assert home.get(f"items/{milk['id']}")["amount"] == 900
    assert list(home.shopping()) == ["Tea"]
    # A removed row comes back when the item moves.
    home.change(milk, "set", amount=100)
    home.call("POST", "shopping/marks", json={"item_id": milk["id"], "state": "removed"})
    assert "Milk" not in home.shopping()
    home.change(milk, "set", amount=50)
    assert "Milk" in home.shopping()


def _in_cart(home: Home) -> dict[str, Any]:
    """Tick everything in the list."""
    for row in home.shopping().values():
        key = "item_id" if row["item_id"] else "row_id"
        home.call("POST", "shopping/marks", json={key: row[key], "state": "checked"})
    return home.shopping()


def test_a_cart_nobody_was_asked_about(home: Home) -> None:
    """An older client sends no amounts: what is weighed is never guessed."""
    kept = {
        name: home.item(name, unit=unit, pack=pack)
        for name, unit, pack in (
            ("Eggs", "pcs", None),
            ("Cheese", "g", None),
            ("Juice", "ml", None),
            ("Butter", "g", 180),
            ("Tea", None, None),
        )
    }
    for item in kept.values():
        home.call("POST", "shopping", json={"item_id": item["id"]})
    _in_cart(home)
    assert home.call("POST", "shopping/finish") == {"added": 3}
    there = {name: home.get(f"items/{item['id']}") for name, item in kept.items()}
    amounts = {name: item["amount"] for name, item in there.items()}
    assert (amounts["Eggs"], amounts["Butter"], there["Tea"]["level"]) == (1, 180, "enough")
    assert not amounts["Cheese"] and not amounts["Juice"]
    # They wait in the cart until somebody says how much.
    assert set(home.shopping()) == {"Cheese", "Juice"}
    assert all(row["checked"] for row in home.shopping().values())


def test_what_was_really_bought(home: Home) -> None:
    eggs, cheese = home.item("Eggs"), home.item("Cheese", unit="g")
    tea, milk = home.item("Tea", unit=None), home.item("Milk", unit="ml")
    for item, amount in ((eggs, 10), (cheese, None), (tea, None), (milk, 1000)):
        home.call("POST", "shopping", json={"item_id": item["id"], "amount": amount})
    for text in ("Napkins", "Batteries", "Rice"):
        home.call("POST", "shopping", json={"text": text})
    rows = _in_cart(home)
    until = (TODAY + timedelta(days=20)).isoformat()
    lines = [
        {"item_id": eggs["id"], "amount": 12},
        {"item_id": cheese["id"], "amount": 600, "pack": 300, "expires_on": until},
        {"item_id": tea["id"]},
        # Only crossed out.
        {"row_id": rows["Napkins"]["row_id"]},
        # Kept from now on.
        {
            "row_id": rows["Rice"]["row_id"],
            "item": {"name": "Rice", "unit": "g"},
            "amount": 1600,
            "pack": 800,
        },
    ]
    body = {"lines": lines}
    assert home.call("POST", "shopping/finish", json=body) == {"added": 4}
    assert home.get(f"items/{eggs['id']}")["amount"] == 12
    bought = home.get(f"items/{cheese['id']}")
    assert (bought["amount"], bought["pack"], bought["expires_on"]) == (600, 300, until)
    assert bought["history"][0]["reason"] == "shopping"
    assert home.get(f"items/{tea['id']}")["level"] == "enough"
    stored = {item["name"]: item for item in home.get("items")["items"]}
    assert (stored["Rice"]["amount"], stored["Rice"]["pack"]) == (1600, 800)
    assert not {"Napkins", "Batteries"} & set(stored)
    # What was not named stays where it was.
    assert set(home.shopping()) == {"Milk", "Batteries"}
    # Sent once more, for example after a lost answer, nothing comes in twice.
    assert home.call("POST", "shopping/finish", json=body) == {"added": 0}
    assert home.get(f"items/{eggs['id']}")["amount"] == 12


def test_a_cart_is_all_or_nothing(home: Home) -> None:
    eggs, tea = home.item("Eggs"), home.item("Tea", unit=None)
    for item in (eggs, tea):
        home.call("POST", "shopping", json={"item_id": item["id"]})
    home.call("POST", "shopping", json={"text": "Rice"})
    row = _in_cart(home)["Rice"]["row_id"]
    good = {"item_id": eggs["id"], "amount": 3}
    weighed = {"row_id": row, "item": {"name": "Rice", "unit": "g"}}
    for wrong, status, code in (
        ({"item_id": tea["id"], "amount": 1}, 422, "storage_amount_invalid"),
        (weighed, 422, "storage_amount_invalid"),
        ({"row_id": row, "item": {"name": "Tea"}, "amount": 1}, 409, "storage_name_exists"),
        ({"item_id": tea["id"], "row_id": row}, 422, "validation_error"),
        ({"item_id": tea["id"], "item": {"name": "Tea"}}, 422, "validation_error"),
        ({"amount": 1}, 422, "validation_error"),
        ({"item_id": tea["id"], "amount": 0}, 422, "validation_error"),
    ):
        body = {"lines": [good, wrong]}
        assert home.refused("POST", "shopping/finish", status, body) == code
    assert home.refused("POST", "shopping/finish", 422, {"lines": []}) == "validation_error"
    # An item is not words, whatever it is called by.
    body = {"lines": [{"row_id": eggs["id"], "item": {"name": "New"}, "amount": 1}]}
    assert home.call("POST", "shopping/finish", json=body) == {"added": 0}
    assert not home.get(f"items/{eggs['id']}")["amount"]
    assert set(home.shopping()) == {"Eggs", "Tea", "Rice"}


def test_a_cart_of_another_household(home: Home, other: Home) -> None:
    eggs = home.item("Eggs")
    home.call("POST", "shopping", json={"item_id": eggs["id"], "amount": 10})
    home.call("POST", "shopping", json={"text": "Rice"})
    row = _in_cart(home)["Rice"]["row_id"]
    category = home.categories()["dairy"]
    lines = [
        {"item_id": eggs["id"], "amount": 5},
        {"row_id": row},
        {"row_id": row, "item": {"name": "Rice", "category_id": category}, "amount": 1},
    ]
    # The answer is the same as for rows that do not exist.
    unknown = [{"item_id": str(uuid.uuid4()), "amount": 5}, {"row_id": str(uuid.uuid4())}]
    for sent in (lines, unknown):
        assert other.call("POST", "shopping/finish", json={"lines": sent}) == {"added": 0}
    assert other.get("items")["items"] == []
    assert set(home.shopping()) == {"Eggs", "Rice"}
    assert all(line["checked"] for line in home.shopping().values())
    assert not home.get(f"items/{eggs['id']}")["amount"]
    # Nor can an own row be put on somebody else's shelf.
    other.call("POST", "shopping", json={"text": "Rice"})
    own = _in_cart(other)["Rice"]["row_id"]
    for shelf in (category, str(uuid.uuid4())):
        thing = {"name": "Rice", "category_id": shelf}
        body = {"lines": [{"row_id": own, "item": thing, "amount": 1}]}
        assert other.refused("POST", "shopping/finish", 404, body) == "storage_category_not_found"


def test_a_receipt_closes_the_list(home: Home, buy: Buy) -> None:
    milk = home.item("Milk", unit="ml", amount=0, minimum=500)
    home.call("POST", "shopping", json={"item_id": milk["id"], "amount": 2000})
    assert home.shopping()["Milk"]["amount"] == 2000
    buy(home, ("Milk 1 l", 1))
    accept(home, rows_of(home))
    assert home.shopping() == {}


def test_marks_are_checked(home: Home) -> None:
    row = {"row_id": str(uuid.uuid4()), "state": "checked"}
    assert home.refused("POST", "shopping/marks", 404, row) == "storage_not_found"
    assert home.refused("POST", "shopping/marks", 422, {"state": "open"}) == "validation_error"
    assert home.refused("POST", "shopping", 422, {}) == "validation_error"


# ---- Recipes and the menu ----


def test_dishes_from_what_spoils_go_first(home: Home) -> None:
    home.item("Eggs", unit="pcs", amount=10)
    home.item("Beef", unit="g", amount=500, expires_on="2026-12-26")
    home.recipe("Omelette", ("Eggs", 4, "pcs"))
    home.recipe("Bread pudding", ("Eggs", 2, "pcs"), ("Bread", 1, "pcs"))
    home.recipe("Roast", ("Beef", 400, "g"), ("Potato", 500, "g"))
    found = home.get("recipes")["items"]
    assert [(one["name"], one["missing"], one["soon"]) for one in found] == [
        ("Roast", 1, 1),
        ("Omelette", 0, 0),
        ("Bread pudding", 1, 0),
    ]
    assert home.get("recipes", q="oas")["total"] == 1


def test_cooking_takes_the_food_out(home: Home) -> None:
    home.item("Beef", unit="g", amount=1000)
    rice = home.item("Rice", unit=None, level="enough")
    dish = home.recipe("Stew", ("Beef", 400, "g"), ("Rice", 200, "g"), ("Pepper", 1, "pcs"))
    # Rice has a level: nobody takes 200 g out of it.
    assert next(row for row in dish["ingredients"] if row["name"] == "Rice")["amount"] is None
    meal = home.meal(dish, portions=4)
    assert meal["missing"] == ["Pepper"]
    cooked = home.call("POST", f"meals/{meal['id']}/cooked")
    assert cooked["taken"] == [{"name": "Beef", "amount": 800, "unit": "g"}]
    assert cooked["asked"] == [{"item_id": rice["id"], "name": "Rice"}]
    # Twice is once.
    home.call("POST", f"meals/{meal['id']}/cooked")
    beef = next(one for one in home.get("items")["items"] if one["name"] == "Beef")
    assert beef["amount"] == 200
    history = home.get(f"items/{beef['id']}")["history"]
    assert (history[0]["reason"], history[0]["meal"]) == ("recipe", "Stew")
    assert not home.call("DELETE", f"meals/{meal['id']}/cooked")["cooked"]
    assert home.get(f"items/{beef['id']}")["amount"] == 1000


def test_the_menu(home: Home) -> None:
    dish = home.recipe("Soup", minutes=30, text="Boil.")
    meal = home.meal(dish, TODAY + timedelta(days=2))
    assert meal["portions"] == 2
    moved = {"date": "2026-12-28", "portions": 3}
    assert home.call("PATCH", f"meals/{meal['id']}", json=moved)["portions"] == 3
    assert [one["date"] for one in home.get("meals")["items"]] == ["2026-12-28"]
    assert home.get("meals", first="2026-12-29")["items"] == []
    home.call("DELETE", f"meals/{meal['id']}", 204)
    assert home.get("meals")["items"] == []
    assert home.refused("DELETE", f"meals/{meal['id']}", 404) == "storage_not_found"


def test_a_recipe_changes_and_goes(home: Home) -> None:
    home.item("Eggs", unit="pcs", amount=10)
    dish = home.recipe("Omelette", ("Eggs", 4, "pcs"))
    # Everybody eats differently: the same dish for one, for three and for six.
    [eggs] = home.get(f"recipes/{dish['id']}", portions=3)["ingredients"]
    assert (eggs["amount"], eggs["missing"]) == (6, False)
    assert home.get(f"recipes/{dish['id']}", portions=6)["missing"] == 1
    assert home.get("meals")["portions"] == 2
    meal = home.meal(dish, portions=3)
    assert home.get("meals")["portions"] == 3
    home.call("POST", f"meals/{meal['id']}/cooked")
    # The same name is a new version of the dish; a food named twice counts once.
    rows = (("eggs", 6, "pcs"), ("Eggs", 1, "pcs"), ("Milk", 100, "ml"))
    changed = home.recipe("omelette", *rows, portions=3)
    assert changed["id"] == dish["id"]
    assert [row["name"] for row in changed["ingredients"]] == ["Eggs", "Milk"]
    home.call("DELETE", f"recipes/{dish['id']}", 204)
    # The eggs were eaten all the same.
    kept = next(one for one in home.get("items")["items"] if one["name"] == "Eggs")
    assert kept["amount"] == 4
    assert home.refused("GET", f"recipes/{dish['id']}", 404) == "storage_not_found"


def test_recipes_from_an_assistant(home: Home) -> None:
    home.item("Beef", unit="g", amount=500, expires_on="2026-12-26")
    home.item("Rice", unit=None, level="low")
    home.item("Soap", unit="pcs", amount=2, category_id=home.categories()["hygiene"])
    text = home.get("recipes/assistant-request", portions=3, wishes="no  milk")["text"]
    assert "Cook for 3." in text and "My wishes come first: no milk\n" in text
    assert "- Beef: 500 g (<= 2026-12-26)\n- Rice: low" in text
    assert "{{" not in text and "Soap" not in text
    answer = {
        "recipes": [
            {
                "name": "Stew",
                "portions": "4 people",
                "steps": ["Cut.", "Stew."],
                "ingredients": [
                    {"name": "Beef", "amount": 0.4, "unit": "kg"},
                    {"name": "Salt", "amount": None, "unit": None},
                    {"name": "Onion", "amount": "2", "unit": "pcs"},
                    "nonsense",
                ],
            },
            {"name": None, "ingredients": []},
        ]
    }
    found = home.call(
        "POST", "recipes/check", json={"text": f"Here you are:\n```json\n{json.dumps(answer)}\n```"}
    )
    [stew] = found["recipes"]
    assert (stew["portions"], stew["text"]) == (4, "Cut.\nStew.")
    assert stew["ingredients"][0] == {
        "name": "Beef",
        "amount": 400,
        "unit": "g",
        "optional": False,
    }
    assert stew["ingredients"][1]["optional"]
    assert found["updates"] == []
    assert home.get("recipes")["total"] == 0
    assert home.call("POST", "recipes/batch", 201, json={"recipes": [stew]}) == {"added": 1}
    again = home.call("POST", "recipes/check", json={"text": json.dumps(answer)})
    assert again["updates"] == [stew["name"]]
    # The same dish again is its new version.
    home.call("POST", "recipes/batch", 201, json={"recipes": [stew]})
    assert home.get("recipes")["total"] == 1


@pytest.mark.parametrize(
    ("text", "problem"),
    [
        ("Sorry, I cannot.", "no_json"),
        ('{"recipes": [{"name": "Stew", "ingr', "cut"),
        ('{"recipes": [{"name": "Stew" "ingredients": []}]}', "broken"),
        ('{"receipts": []}', "foreign"),
        (json.dumps([{"name": str(n), "ingredients": []} for n in range(51)]), "too_many"),
    ],
)
def test_answers_that_cannot_be_read(home: Home, text: str, problem: str) -> None:
    assert home.call("POST", "recipes/check", json={"text": text})["problem"] == problem


# ---- The household ----


def join(owner: Home, other: Home, **more: Any) -> Any:
    url = owner.call("POST", "household/invites", 201)["url"]
    token = url.rsplit("/", 1)[1]
    assert "/storage/join/" in url
    return other.call("POST", "household/join", json={"token": token, **more})


def test_one_storage_for_the_household(home: Home, other: Home, buy: Buy) -> None:
    home.item("Milk", unit="ml", amount=1000)
    assert len(join(home, other)["members"]) == 2
    [milk] = other.get("items")["items"]
    other.change(milk, "take", amount=400)
    details = home.get(f"items/{milk['id']}")
    assert (details["amount"], details["history"][0]["member"]) == (600, "User B")

    # The rows of a receipt, its shop and what is skipped stay with their owner.
    buy(other, ("Milk 1 l", 1), ("Present for A", 1), seller="Secret shop")
    assert home.get("overview")["receipt_rows"] == 0
    assert home.get("receipts")["total"] == 0
    rows = rows_of(other)
    body = {"rows": [{"row_id": rows[1]["id"], "skip": True}]}
    assert home.refused("POST", "receipts/answers", 404, body) == "storage_not_found"
    path = f"receipts/rows/{rows[1]['id']}/reopen"
    assert home.refused("POST", path, 404) == "storage_not_found"
    other.call("POST", "receipts/answers", json=body)
    accept(other, rows[:1])
    assert [rule["name"] for rule in home.get("rules")["items"]] == ["Milk 1 l"]
    hidden = next(rule for rule in other.get("rules")["items"] if rule["item_name"] is None)
    assert home.refused("DELETE", f"rules/{hidden['id']}", 404) == "storage_not_found"
    assert "Secret" not in json.dumps(home.get(f"items/{milk['id']}"))
    # What one has answered the other is not asked about.
    buy(home, ("Milk 1 l", 1))
    assert home.get(f"items/{milk['id']}")["amount"] == 2600


def test_another_household_sees_nothing(home: Home, other: Home, buy: Buy) -> None:
    milk = home.item("Milk", unit="ml", amount=1000)
    dish = home.recipe("Soup", ("Milk", 100, "ml"))
    meal = home.meal(dish)
    dairy = home.categories()["dairy"]
    row = home.call("POST", "shopping", json={"text": "Batteries"})["items"][0]
    movement = milk["history"][0]["id"]
    # A rule, a bar code and a receipt with an answer.
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 1000})
    buy(home, ("Whole milk", 1), ("Bag of A", 1))
    rows = rows_of(home)
    accept(home, rows[:1])
    rule = home.get("rules")["items"][0]
    for path in ("items", "recipes", "meals", "shopping", "rules", "receipts"):
        assert other.get(path)["items"] == [], path
        assert home.get(path)["items"], path
    assert other.get("overview")["at_home"] == 0
    assert other.get(f"barcodes/{MILK_BARS}")["item"] is None
    assert not set(home.categories().values()) & set(other.categories().values())
    pets = home.call("POST", "categories", 201, json={"name": "Pets"})
    assert "Pets" not in json.dumps(other.get("categories"))
    hint = other.get("items/hint", name="Milk")
    assert hint["category_id"] == other.categories()["dairy"]
    assert "Milk" not in other.get("recipes/assistant-request")["text"]
    assert [one["display_name"] for one in other.get("household")["members"]] == ["User B"]
    # An answer of an assistant does not tell whether somebody else has such a recipe.
    answer_text = json.dumps({"recipes": [{"name": "Soup", "ingredients": []}]})
    for who, known in ((other, []), (home, ["Soup"])):
        assert who.call("POST", "recipes/check", json={"text": answer_text})["updates"] == known
    # A dish, a purchase and a "bought it all" of the same name stay at each one's home.
    own = other.recipe("Soup", ("Beet", 1, "pcs"), portions=6)
    assert home.get(f"recipes/{dish['id']}")["portions"] == 2
    other.call("POST", "shopping/finish")
    assert "Batteries" in home.shopping()
    other.call("POST", "receipts/import", json={"days": 7})
    assert other.get("receipts")["items"] == []
    tea = other.item("Tea", unit="g")
    buy(other, ("Green tea", 1), ("Whole milk", 1))
    [theirs, same] = rows_of(other)
    # The same purchase: neither the answer nor the item of the first household is offered.
    assert (same["offer"]["item_id"], same["offer"]["item_name"]) == (None, None)
    answer = {"row_id": theirs["id"]}
    new = {"name": "Mine", "unit": "g", "category_id": pets["id"]}
    assert own["id"] != dish["id"]
    for method, path, body in (
        ("GET", f"items/{milk['id']}", None),
        ("PATCH", f"items/{milk['id']}", {"name": "Mine"}),
        ("DELETE", f"items/{milk['id']}", None),
        ("POST", f"items/{milk['id']}/check", {"answer": "there_is"}),
        ("POST", f"items/{milk['id']}/check", {"answer": "run_out"}),
        ("POST", f"items/{milk['id']}/check", {"answer": "not_needed"}),
        ("POST", f"items/{milk['id']}/changes", {"kind": "set", "amount": 0}),
        ("PATCH", f"movements/{movement}", {"expires_on": None}),
        ("DELETE", f"movements/{movement}", None),
        ("PATCH", f"categories/{dairy}", {"name": "Mine"}),
        ("DELETE", f"categories/{dairy}", None),
        ("POST", "shopping", {"item_id": milk["id"]}),
        ("POST", "orders", {"name": "Mine", "item_id": milk["id"]}),
        ("POST", "shopping/marks", {"row_id": row["row_id"], "state": "removed"}),
        ("POST", "shopping/marks", {"item_id": milk["id"], "state": "removed"}),
        ("GET", f"recipes/{dish['id']}", None),
        ("DELETE", f"recipes/{dish['id']}", None),
        ("POST", "meals", {"recipe_id": dish["id"], "date": "2026-12-25"}),
        ("PATCH", f"meals/{meal['id']}", {"portions": 9}),
        ("DELETE", f"meals/{meal['id']}", None),
        ("POST", f"meals/{meal['id']}/cooked", None),
        ("DELETE", f"meals/{meal['id']}/cooked", None),
        ("POST", "items", {"name": "Mine", "category_id": pets["id"]}),
        ("PATCH", f"items/{tea['id']}", {"category_id": pets["id"]}),
        ("PUT", f"barcodes/{MILK_BARS}", {"item_id": milk["id"], "pack": 1}),
        ("POST", "scans", {"lines": [{"item_id": milk["id"], "amount": 1}]}),
        ("POST", "receipts/answers", {"rows": [answer | {"item_id": milk["id"]}]}),
        ("POST", "receipts/answers", {"rows": [answer | {"item": new}]}),
        ("POST", "receipts/answers", {"rows": [{"row_id": rows[1]["id"], "skip": True}]}),
        ("POST", f"receipts/rows/{rows[0]['id']}/reopen", None),
        ("DELETE", f"rules/{rule['id']}", None),
    ):
        other.refused(method, path, 404, body)
    assert home.get(f"items/{milk['id']}")["amount"] == 1000 + rows[0]["offer"]["pack"]


def _picture(color: str = "red", size: tuple[int, int] = (2400, 1200)) -> bytes:
    exif = Image.Exif()
    exif[0x0110] = "Made-up Phone"
    output = io.BytesIO()
    Image.new("RGB", size, color).save(output, format="JPEG", exif=exif.tobytes())
    return output.getvalue()


def _photo(home: Home, item: Any, data: bytes, expect: int = 200) -> Any:
    files = {"file": ("photo.jpg", data, "image/jpeg")}
    return home.call("PUT", f"items/{item['id']}/photo", expect, files=files)


def _look(home: Home, url: str) -> Any:
    return home.client.get(url, headers=home.user.headers)


def _stored() -> int:
    root = get_settings().storage_dir / "stock"
    return len(list(root.glob("*"))) if root.exists() else 0


def test_a_photo_says_which_one_to_buy(home: Home, other: Home, client: TestClient) -> None:
    milk = home.item("Milk", unit="ml", amount=0, minimum=500)
    assert milk["photo_url"] is None
    url = _photo(home, milk, _picture())["photo_url"]
    assert home.shopping()["Milk"]["photo_url"] == url
    assert home.get("items")["items"][0]["photo_url"] == url
    seen = _look(home, url)
    assert (seen.status_code, seen.headers["content-type"]) == (200, "image/webp")
    assert seen.headers["cache-control"].startswith("private")
    with Image.open(io.BytesIO(seen.content)) as picture:
        # The whole of it, smaller, and nothing about the phone.
        assert picture.width == 2 * picture.height < 2400
        assert not picture.getexif()
    # Nobody outside the household, not even with the address.
    assert _look(other, url).status_code == 404
    client.cookies.clear()
    assert client.get(url).status_code == 401
    assert _photo(other, milk, _picture(), 404)["error"]["code"] == "storage_not_found"
    assert other.refused("DELETE", f"items/{milk['id']}/photo", 404) == "storage_not_found"
    # A new one takes its place, and the old address shows nothing.
    newer = _photo(home, milk, _picture("blue"))["photo_url"]
    assert (_look(home, url).status_code, _look(home, newer).status_code) == (404, 200)
    assert _stored() == 1
    assert home.call("DELETE", f"items/{milk['id']}/photo")["photo_url"] is None
    assert _stored() == 0


def test_only_pictures_of_a_reasonable_size(home: Home, monkeypatch: pytest.MonkeyPatch) -> None:
    milk = home.item("Milk")
    assert _photo(home, milk, b"not a picture", 400)["error"]["code"] == "unsupported_image"
    huge = b"0" * (MAX_UPLOAD_BYTES + 1)
    assert _photo(home, milk, huge, 413)["error"]["code"] == "file_too_large"
    monkeypatch.setenv("RATE_LIMIT_ITEM_PHOTOS", "2/1h")
    get_settings.cache_clear()
    assert _photo(home, milk, _picture(), 429)["error"]["code"] == "rate_limited"


def test_photos_go_with_what_they_show(home: Home) -> None:
    milk, tea = home.item("Milk"), home.item("Tea")
    for item in (milk, tea):
        _photo(home, item, _picture(size=(40, 40)))
    assert _stored() == 2
    home.call("DELETE", f"items/{milk['id']}", 204)
    assert _stored() == 1
    # The last person leaves, and the home goes with everything in it.
    home.call("DELETE", "household/me", 204)
    assert _stored() == 0


def test_photos_and_orders_stay_with_the_home(
    home: Home, other: Home, client: TestClient, sign_in: Any, db_session: Session
) -> None:
    join(home, other)
    url = _photo(other, other.item("Milk"), _picture(size=(40, 40)))["photo_url"]
    lamp = other.call("POST", "orders", 201, json={"name": "Lamp"})
    other.call("DELETE", "household/me", 204)
    # Who has left sees neither, even with the address; the others keep both.
    assert (_look(other, url).status_code, _look(home, url).status_code) == (404, 200)
    assert other.get("orders")["items"] == []
    code = other.refused("PATCH", f"orders/{lamp['id']}", 404, {"note": "x"})
    assert code == "storage_not_found"
    assert home.get("orders")["items"] == [lamp]
    # An order alone is something to lose when joining another home.
    third = Home(client, sign_in("third@example.test"))
    third.call("POST", "orders", 201, json={"name": "Rug"})
    token = home.call("POST", "household/invites", 201)["url"].rsplit("/", 1)[1]
    code = third.refused("POST", "household/join", 409, {"token": token})
    assert code == "household_in_use"
    # The last one goes to another home, and this one ends with its photos and orders.
    join(third, home, leave=True)
    assert (_stored(), _look(home, url).status_code) == (0, 404)
    assert [one["name"] for one in home.get("orders")["items"]] == ["Rug"]
    # So does a home whose only member deletes the account.
    _photo(other, other.item("Tea"), _picture(size=(40, 40)))
    other.call("POST", "orders", 201, json={"name": "Shelf"})
    db_session.get_one(User, other.user.user.id).deletion_scheduled_at = utc_now()
    db_session.commit()
    purge_due_accounts(db_session, get_storage())
    db_session.commit()
    assert _stored() == 0
    assert list(db_session.scalars(select(StorageOrder.name))) == ["Rug"]


def test_invites(home: Home, other: Home, sign_in: Any, client: TestClient) -> None:
    home.item("Milk")
    other.item("Tea")
    url = home.call("POST", "household/invites", 201)["url"]
    token = url.rsplit("/", 1)[1]
    seen = other.get(f"household/invites/{token}")
    assert seen == {"members": ["User A"], "mine": False, "in_use": True}
    assert home.get(f"household/invites/{token}")["mine"]
    body = {"token": token}
    assert other.refused("POST", "household/join", 409, body) == "household_in_use"
    other.call("POST", "household/join", json=body | {"leave": True})
    assert [one["name"] for one in other.get("items")["items"]] == ["Milk"]
    # Works once.
    third = Home(client, sign_in("third@example.test"))
    assert third.refused("POST", "household/join", 404, body) == "household_invite_not_found"
    assert third.refused("GET", "household/invites/nonsense", 404) == "household_invite_not_found"
    for _ in range(5):
        home.call("POST", "household/invites", 201)
    code = home.refused("POST", "household/invites", 409)
    assert code == "household_invite_limit_reached"


@pytest.mark.parametrize(
    ("field", "value"), [("deletion_scheduled_at", utc_now()), ("is_active", False)]
)
def test_a_link_of_a_closed_account_lets_nobody_in(
    home: Home, other: Home, db_session: Session, field: str, value: Any
) -> None:
    url = home.call("POST", "household/invites", 201)["url"]
    token = url.rsplit("/", 1)[1]
    setattr(db_session.get_one(User, home.user.user.id), field, value)
    db_session.commit()
    seen = other.refused("GET", f"household/invites/{token}", 404)
    joined = other.refused("POST", "household/join", 404, {"token": token})
    assert seen == joined == "household_invite_not_found"


def test_an_old_link_lets_nobody_in(home: Home, other: Home, db_session: Session) -> None:
    url = home.call("POST", "household/invites", 201)["url"]
    token = url.rsplit("/", 1)[1]
    invite = db_session.scalars(select(HouseholdInvite)).one()
    invite.expires_at = utc_now() - timedelta(minutes=1)
    db_session.commit()
    code = other.refused("POST", "household/join", 404, {"token": token})
    assert code == "household_invite_not_found"
    # A link goes with whoever made it.
    url = home.call("POST", "household/invites", 201)["url"]
    home.call("DELETE", "household/me", 204)
    token = url.rsplit("/", 1)[1]
    other.refused("GET", f"household/invites/{token}", 404)


def test_two_people_open_one_link_at_once(
    home: Home, other: Home, monkeypatch: pytest.MonkeyPatch
) -> None:
    other.item("Tea")
    url = home.call("POST", "household/invites", 201)["url"]
    real = household.find_invite

    def second(session: Session, token: str, now: Any = None) -> HouseholdInvite:
        found = real(session, token, now)
        # Somebody else comes in between the look and the step.
        used = delete(HouseholdInvite).where(HouseholdInvite.id == found.id)
        session.execute(used.execution_options(synchronize_session=False))
        return found

    monkeypatch.setattr(household, "find_invite", second)
    body = {"token": url.rsplit("/", 1)[1], "leave": True}
    code = other.refused("POST", "household/join", 404, body)
    assert code == "household_invite_not_found"
    # Nothing of their own is lost on the way.
    assert [one["name"] for one in other.get("items")["items"]] == ["Tea"]
    assert len(home.get("household")["members"]) == 1


def test_joining_warns_of_recipes_and_purchases_too(
    home: Home, other: Home, client: TestClient, sign_in: Any
) -> None:
    other.call("POST", "recipes/batch", 201, json={"recipes": [{**BARE, "name": "Toast"}]})
    third = Home(client, sign_in("third@example.test"))
    third.call("POST", "shopping", json={"text": "Batteries"})
    url = home.call("POST", "household/invites", 201)["url"]
    token = url.rsplit("/", 1)[1]
    for one in (other, third):
        assert one.get(f"household/invites/{token}")["in_use"]
        code = one.refused("POST", "household/join", 409, {"token": token})
        assert code == "household_in_use"


def test_from_one_shared_home_to_another(
    home: Home, other: Home, client: TestClient, sign_in: Any
) -> None:
    third = Home(client, sign_in("third@example.test", "User C"))
    home.item("Milk")
    third.item("Tea")
    join(home, other)
    join(third, other, leave=True)
    assert [one["name"] for one in other.get("items")["items"]] == ["Tea"]
    assert [one["name"] for one in home.get("items")["items"]] == ["Milk"]
    assert [one["display_name"] for one in home.get("household")["members"]] == ["User A"]


def test_a_full_household(home: Home, other: Home, monkeypatch: pytest.MonkeyPatch) -> None:
    url = home.call("POST", "household/invites", 201)["url"]
    assert not home.get("household")["full"]
    monkeypatch.setenv("MAX_HOUSEHOLD_MEMBERS", "1")
    get_settings.cache_clear()
    assert home.get("household")["full"]
    assert home.refused("POST", "household/invites", 409) == "household_full"
    body = {"token": url.rsplit("/", 1)[1]}
    assert other.refused("POST", "household/join", 409, body) == "household_full"


def test_a_full_household_is_nobody_elses_news(
    home: Home, other: Home, client: TestClient, sign_in: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("MAX_HOUSEHOLD_MEMBERS", "2")
    get_settings.cache_clear()
    join(home, Home(client, sign_in("third@example.test", "User C")))
    assert home.get("household")["full"]
    assert not other.get("household")["full"]


def test_two_first_requests_at_once(
    home: Home, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The section opens with several requests: whoever comes second finds a home made."""
    home.get("overview")
    user = db_session.get_one(User, home.user.user.id)
    made = household.household_of(db_session, user)
    assert made is not None
    rows = categories.list_categories(db_session, made)

    real_of, real_list = household.household_of, categories.list_categories
    # The first look of the second request came before the first one had finished.
    looks = {"home": 0, "categories": 0}

    def late_home(session: Session, person: User) -> Any:
        looks["home"] += 1
        return None if looks["home"] == 1 else real_of(session, person)

    def late_categories(session: Session, one: Any) -> Any:
        looks["categories"] += 1
        return [] if looks["categories"] == 1 else real_list(session, one)

    monkeypatch.setattr(household, "household_of", late_home)
    monkeypatch.setattr(categories, "list_categories", late_categories)
    assert household.ensure_household(db_session, user).id == made.id
    assert [row.id for row in categories.ensure_categories(db_session, made)] == [
        row.id for row in rows
    ]
    assert looks == {"home": 2, "categories": 2}


def test_leaving_keeps_what_was_brought(
    home: Home, other: Home, buy: Buy, db_session: Session
) -> None:
    home.item("Milk", unit="ml")
    join(home, other)
    buy(other, ("Milk 1 l", 2))
    accept(other, rows_of(other))
    other.call("DELETE", "household/me", 204)
    [milk] = home.get("items")["items"]
    assert milk["amount"] == 2000
    assert other.get("items")["items"] == []
    # The account goes with its receipts, the milk stays.
    db_session.delete(db_session.get_one(User, other.user.user.id))
    db_session.commit()
    assert home.get(f"items/{milk['id']}")["amount"] == 2000
    # Alone, everything goes.
    household.leave_household(
        db_session, get_storage(), db_session.get_one(User, home.user.user.id)
    )
    db_session.commit()
    assert db_session.query(StockMovement).count() == 0


def test_after_leaving_a_receipt_changes_nothing_there(
    home: Home, other: Home, buy: Buy, db_session: Session
) -> None:
    """What a receipt has brought or confirmed at the old home is out of its owner's reach."""
    milk = home.item("Milk", unit="ml")
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 1000})
    join(home, other)
    scan(home, {"item_id": milk["id"], "amount": 1000})
    # Two cartons, one of them was scanned by A already.
    first = buy(other, ("MILK 1L", 2), gtin=MILK_BARS.zfill(14))
    assert amount_of(home, milk) == 2000
    other.call("DELETE", "household/me", 204)
    [receipt] = other.get("receipts")["items"]
    other.call("POST", f"receipts/rows/{receipt['rows'][0]['id']}/reopen", 204)
    assert amount_of(home, milk) == 2000
    delete_receipt(db_session, db_session.get_one(User, other.user.user.id), first)
    db_session.commit()
    assert amount_of(home, milk) == 2000
    # The scan stays confirmed: the next receipt is counted in full.
    buy(home, ("MILK 1L", 1), gtin=MILK_BARS.zfill(14))
    assert amount_of(home, milk) == 3000


def turn_on(home: Home, on: bool) -> None:
    """The section in the catalogue, and the home that its first page makes."""
    body = {"enabled_sections": ["storage"] if on else []}
    response = home.client.patch("/api/v1/auth/me", json=body, headers=home.user.headers)
    assert response.status_code == 200, response.text
    home.get("overview")


def test_old_purchases_wait_for_their_owner(home: Home, other: Home, buy: Buy) -> None:
    """An answer of one member never shows what another bought before joining."""
    turn_on(home, True)
    turn_on(other, True)
    buy(other, ("Bread white", 1), day=TODAY - timedelta(days=3))
    join(home, other)
    buy(other, ("Bread white", 1))
    buy(home, ("Bread white", 1))
    accept(home, rows_of(home))
    [bread] = home.get("items")["items"]
    history = home.get(f"items/{bread['id']}")["history"]
    assert sorted((one["member"], one["date"]) for one in history) == [
        ("User A", TODAY.isoformat()),
        ("User B", TODAY.isoformat()),
    ]
    assert other.get("overview")["receipt_rows"] == 1
    # Their own answer takes the old one in.
    accept(other, rows_of(other))
    assert other.get("overview")["receipt_rows"] == 0


def test_a_section_turned_off_is_left_alone(home: Home, other: Home, buy: Buy) -> None:
    turn_on(home, True)
    join(home, other)
    buy(other, ("Bread white", 1))
    turn_on(other, False)
    buy(home, ("Bread white", 1))
    accept(home, rows_of(home))
    [bread] = home.get("items")["items"]
    history = home.get(f"items/{bread['id']}")["history"]
    assert [one["member"] for one in history] == ["User A"]


def test_an_account_that_is_deleted_leaves_the_home_whole(
    home: Home, other: Home, buy: Buy, db_session: Session
) -> None:
    home.item("Milk", unit="ml")
    join(home, other)
    buy(other, ("Milk 1 l", 1))
    accept(other, rows_of(other))
    db_session.get_one(User, other.user.user.id).deletion_scheduled_at = utc_now()
    db_session.commit()
    assert purge_due_accounts(db_session, get_storage()) == [other.user.user.email]
    db_session.commit()
    [milk] = home.get("items")["items"]
    details = home.get(f"items/{milk['id']}")
    assert (details["amount"], details["history"][0]["member"]) == (1000, None)
    for model in (HouseholdMember, StorageReceiptRow):
        left = select(func.count()).select_from(model)
        assert db_session.scalar(left.where(model.user_id == other.user.user.id)) == 0


# ---- Reminders ----


def test_what_it_reminds_of(home: Home, buy: Buy, db_session: Session) -> None:
    user = db_session.get_one(User, home.user.user.id)
    assert reminders.expiring(db_session, user, TODAY) == []
    assert reminders.running_out(db_session, user) == 0
    cream = home.item("Cream", unit="g", amount=200, expires_on="2026-12-26")
    home.item("Honey", unit="g", amount=200, expires_on="2027-12-26")
    home.item("Ham", unit="g", amount=200, expires_on="2026-12-20")
    home.item("Rice", unit=None, level="low")
    buy(home, ("Milk 1 l", 1), ("Bag", 1))

    response = home.client.get("/api/v1/reminders/today", headers=home.user.headers)
    found = {one["kind"]: one for one in response.json()["items"]}
    expiry = found["storage.expiry"]
    assert (expiry["ref"], expiry["title"]) == (f"stock:{cream['id']}", "Cream")
    assert expiry["due_on"] == "2026-12-26"
    assert found["storage.low"]["count"] == 1
    assert found["storage.receipts"]["count"] == 2

    assert "storage.check" not in found

    # The fact closes a reminder: the cream is gone.
    home.change(cream, "set", amount=0)
    response = home.client.get("/api/v1/reminders/today", headers=home.user.headers)
    assert "storage.expiry" not in [one["kind"] for one in response.json()["items"]]


def test_it_reminds_to_look_whether_there_is_some(
    home: Home, other: Home, today: dict[str, date], bring: Bring, sign_in: Any
) -> None:
    stranger = Home(home.client, sign_in("third@example.test"))
    stranger.get("overview")
    items = [bring(home.item(name, unit="g", pack=100), 14, 7, 0) for name in "ABCDE"]
    join(home, other)

    def found(one: Home) -> Any:
        response = one.client.get("/api/v1/reminders/today", headers=one.user.headers)
        kinds = {item["kind"]: item for item in response.json()["items"]}
        return kinds.get("storage.check")

    assert found(home) is None
    today["day"] = TODAY + timedelta(days=9)
    # One line for all of them, with the first names.
    assert (found(home)["title"], found(home)["count"]) == ("A, B, C", 5)
    assert found(stranger) is None
    for item in items[:4]:
        home.call("POST", f"items/{item['id']}/check", json={"answer": "run_out"})
    # Anybody of the household answers for all.
    assert (found(other)["title"], found(other)["count"]) == ("E", 1)
    other.call("POST", f"items/{items[4]['id']}/check", json={"answer": "there_is"})
    assert (found(home), found(other)) == (None, None)


def test_reminders_stay_at_home(home: Home, other: Home, buy: Buy, sign_in: Any) -> None:
    third = Home(home.client, sign_in("third@example.test"))
    third.get("overview")
    join(home, other)
    home.item("Cream", unit="g", amount=200, expires_on="2026-12-26")
    home.item("Rice", unit=None, level="low")
    home.item("Mouthwash", unit="ml", amount=0, minimum=500, by_order=True)
    buy(home, ("Bag", 1))

    def kinds(one: Home) -> set[str]:
        response = one.client.get("/api/v1/reminders/today", headers=one.user.headers)
        found = {item["kind"] for item in response.json()["items"]}
        return {kind for kind in found if kind.startswith("storage.")}

    # The food is everybody's at home, a receipt is only its owner's.
    shared = {"storage.expiry", "storage.low", "storage.order"}
    assert kinds(home) == {*shared, "storage.receipts"}
    assert kinds(other) == shared
    assert kinds(third) == set()


def test_the_demo_home(
    client: TestClient,
    user_a: SignedInUser,
    today: dict[str, date],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
) -> None:
    today["day"] = date.today()
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)
    factory = sessionmaker(bind=engine)
    email = user_a.user.email
    settings = get_settings()
    production = settings.model_copy(update={"app_env": "production"})
    assert load_demo_storage([email], factory, production) == 1
    assert load_demo_storage(["nobody@example.test"], factory, settings) == 1
    assert load_demo_expenses([email], factory, settings) == 0
    assert load_demo_storage([email], factory, settings) == 0
    assert "things and" in capsys.readouterr().out
    assert load_demo_storage([email], factory, settings) == 1

    home = Home(client, user_a)
    seen = home.get("overview")
    # Something of every kind is there to look at.
    for part in ("soon", "low", "doubtful", "receipt_rows", "to_buy"):
        assert seen[part], part
    assert home.get("recipes")["total"] == 4


def test_everything_needs_a_sign_in(client: TestClient) -> None:
    assert client.get(f"{API}/overview").status_code == 401


# ---- Orders ----


def test_an_order_goes_from_a_wish_to_what_has_come(home: Home, monkeypatch: Any) -> None:
    body = {"name": "Filters", "url": "https://shop.example.test/f?id=1", "note": " For the jug "}
    filters = home.call("POST", "orders", 201, json=body)
    assert (filters["state"], filters["note"]) == ("to_order", "For the jug")
    lamp = home.call("POST", "orders", 201, json={"name": "Lamp"})
    assert [one["name"] for one in home.get("orders")["items"]] == ["Filters", "Lamp"]
    way = home.call("PATCH", f"orders/{filters['id']}", json={"state": "ordered"})
    assert (way["state"], way["url"]) == ("ordered", body["url"])
    assert [one["name"] for one in home.get("orders", state="ordered")["items"]] == ["Filters"]
    # It waits to be picked up, which is something to do.
    ready = home.call("PATCH", f"orders/{filters['id']}", json={"state": "ready"})
    assert (ready["state"], home.get("overview")["to_pick_up"]) == ("ready", 1)
    assert home.get("orders", state="ordered")["total"] == 0
    assert [one["name"] for one in home.get("orders", state="ready")["items"]] == ["Filters"]
    came = home.call("PATCH", f"orders/{filters['id']}", json={"state": "received"})
    assert came["received_on"] is not None
    # It is not at home as an item until somebody says so.
    assert home.get("items")["items"] == []
    assert home.get("orders", state="received")["total"] == 1
    # A mistake is taken back; what is not sent stays.
    back = home.call("PATCH", f"orders/{filters['id']}", json={"state": "ordered", "note": None})
    assert (back["received_on"], back["note"], back["name"]) == (None, None, "Filters")
    home.call("DELETE", f"orders/{lamp['id']}", 204)
    assert home.get("orders")["items"] == []
    for url in ("javascript:alert(1)", "shop.example.test", "https://a b"):
        home.call("POST", "orders", 422, json={"name": "Lamp", "url": url})
    # Room is made by what has come long ago, never by what is still wanted.
    monkeypatch.setattr(orders, "MAX_ORDERS", 1)
    assert home.refused("POST", "orders", 409, {"name": "Rug"}) == "storage_limit_reached"
    home.call("PATCH", f"orders/{filters['id']}", json={"state": "received"})
    home.call("POST", "orders", 201, json={"name": "Rug"})
    assert home.get("orders", state="received")["items"] == []


def test_what_is_ordered_runs_out_into_the_orders(home: Home) -> None:
    rinse = home.item(
        "Mouthwash",
        unit="ml",
        amount=1000,
        pack=500,
        enough=1500,
        minimum=500,
        by_order=True,
        order_url="https://shop.example.test/rinse",
    )

    def lines() -> list[str]:
        return [one["name"] for one in home.get("shopping", by_order=True)["items"]]

    assert (lines(), home.shopping()) == ([], {})
    home.change(rinse, "take", amount=500)
    # It is low like any other thing, and it is to order, not to buy.
    assert [one["name"] for one in home.get("overview")["low"]] == ["Mouthwash"]
    assert (lines(), home.shopping()) == (["Mouthwash"], {})
    assert home.get("shopping", by_order=True)["items"][0]["amount"] == 1000
    assert (home.get("overview")["to_order"], home.get("overview")["to_buy"]) == (1, 0)
    # Typed by its name, it is as much as the list says.
    typed = home.call("POST", "orders", 201, json={"name": "mouthwash"})
    assert (typed["item"]["id"], typed["amount"]) == (rinse["id"], 1000)
    home.call("DELETE", f"orders/{typed['id']}", 204)
    body = {"name": "Mouthwash", "item_id": rinse["id"], "amount": 1000, "state": "ordered"}
    order = home.call("POST", "orders", 201, json=body)
    assert (order["item"]["name"], order["url"]) == ("Mouthwash", rinse["order_url"])
    # Ordered once, it is not offered again.
    assert (lines(), home.get("overview")["to_order"]) == ([], 0)
    shown = home.get(f"items/{rinse['id']}")["order"]
    assert shown == {"id": order["id"], "state": "ordered"}
    # Somebody goes to a shop for it all the same.
    home.call("POST", "shopping", json={"item_id": rinse["id"]})
    assert list(home.shopping()) == ["Mouthwash"]
    home.call("POST", "shopping/marks", json={"item_id": rinse["id"], "state": "removed"})
    path = f"orders/{order['id']}/receive"
    assert home.refused("POST", path, 422, {"item_id": rinse["id"]}) == "storage_amount_invalid"
    # Twice pressed, once counted.
    for _ in range(2):
        body = {"item_id": rinse["id"], "amount": 1000, "pack": 500}
        assert home.call("POST", path, json=body)["state"] == "received"
    details = home.get(f"items/{rinse['id']}")
    assert (details["amount"], details["order"], lines()) == (1500, None, [])
    # A mistake: what it brought is gone again, and comes in once more with the next try.
    home.call("PATCH", f"orders/{order['id']}", json={"state": "ready"})
    details = home.get(f"items/{rinse['id']}")
    assert (details["amount"], details["order"]["state"]) == (500, "ready")
    home.call("POST", path, json=body)
    assert home.get(f"items/{rinse['id']}")["amount"] == 1500


def test_an_order_may_become_an_item(home: Home, other: Home) -> None:
    link = "https://shop.example.test/filters"
    order = home.call("POST", "orders", 201, json={"name": "Filters", "url": link})
    assert order["item"] is None
    # How much is said of anything, kept in the storage or not.
    size = {"amount": 1000, "unit": "ml", "pack": 500}
    rinse = home.call("POST", "orders", 201, json={"name": "Mouthwash", **size})
    assert {key: rinse[key] for key in size} == size
    size = {"amount": 1500, "unit": "ml", "pack": 750}
    rinse = home.call("PATCH", f"orders/{rinse['id']}", json=size)
    assert {key: rinse[key] for key in size} == size
    # An item is counted in its own unit.
    rice_id = home.item("Rice", unit="g", amount=100, pack=900)["id"]
    rice = home.call("POST", "orders", 201, json={"name": "Rice", "amount": 2, "unit": "pcs"})
    assert (rice["unit"], rice["amount"], rice["pack"]) == ("g", None, 900)
    home.call("DELETE", f"items/{rice_id}", 204)
    theirs = other.item("Filters")
    path = f"orders/{order['id']}/receive"
    assert home.refused("POST", path, 404, {"item_id": theirs["id"], "amount": 1}) == (
        "storage_not_found"
    )
    filters = home.item("Filters")
    done = home.call("POST", path, json={"item_id": filters["id"], "amount": 3})
    assert (done["item"]["id"], done["amount"]) == (filters["id"], 3)
    kept = home.get(f"items/{filters['id']}")
    assert (kept["amount"], kept["order_url"]) == (3, link)
    # By its name the next order finds it; the link may be cut.
    again = home.call("POST", "orders", 201, json={"name": "filters"})
    assert (again["item"]["id"], again["url"]) == (filters["id"], link)
    assert home.call("PATCH", f"orders/{again['id']}", json={"item_id": None})["item"] is None
    assert (
        home.refused("PATCH", f"orders/{again['id']}", 404, {"item_id": theirs["id"]})
        == "storage_not_found"
    )
    home.call("DELETE", f"items/{filters['id']}", 204)
    assert home.get("orders", state="received")["items"][0]["item"] is None
    # An order that is only closed leaves the storage alone.
    lamp = home.call("POST", "orders", 201, json={"name": "Lamp"})
    assert home.call("POST", f"orders/{lamp['id']}/receive", json={})["item"] is None
    assert home.get("items")["items"] == []


def test_orders_belong_to_the_household(home: Home, other: Home, client: TestClient) -> None:
    lamp = home.call("POST", "orders", 201, json={"name": "Lamp"})
    path = f"orders/{lamp['id']}"
    for state in ("ordered", "ready", "received", "to_order"):
        lamp = home.call("PATCH", path, json={"state": state})
        assert home.get("orders", state=state)["total"] == 1
        assert other.get("orders", state=state)["items"] == [], state
        assert other.get("overview")["to_pick_up"] == 0
    # What is always ordered and has run out.
    home.item("Mouthwash", unit="ml", pack=500, amount=0, minimum=500, by_order=True)
    assert home.get("shopping", by_order=True)["items"]
    assert other.get("shopping", by_order=True)["items"] == []
    assert (home.get("overview")["to_order"], other.get("overview")["to_order"]) == (2, 0)
    for method, to, body in (
        ("PATCH", path, {"name": "Mine"}),
        ("DELETE", path, None),
        ("POST", f"{path}/receive", {}),
    ):
        assert other.refused(method, to, 404, body) == "storage_not_found"
    assert home.get("orders")["items"] == [lamp]
    client.cookies.clear()
    assert client.get(f"{API}/orders").status_code == 401


# ---- Bar codes ----


def scan(home: Home, *lines: dict[str, Any]) -> Any:
    return home.call("POST", "scans", json={"lines": list(lines)})


def amount_of(home: Home, item: Any) -> Any:
    return home.get(f"items/{item['id']}")["amount"]


def test_a_bar_code_is_learned_once(home: Home, other: Home) -> None:
    unknown = home.get(f"barcodes/{MILK_BARS}")
    assert (unknown["item"], unknown["name"]) == (None, None)
    milk = home.item("Milk", unit="ml", shelf_days=6)
    link = {"item_id": milk["id"], "pack": 950}
    found = home.call("PUT", f"barcodes/{MILK_BARS}", json=link)
    assert (found["item"]["name"], found["pack"]) == ("Milk", 950)
    # The same digits as twelve and as fourteen; a household keeps its codes to itself.
    assert home.get(f"barcodes/0{MILK_BARS}")["pack"] == 950
    assert other.get(f"barcodes/{MILK_BARS}")["item"] is None

    scan(home, {"item_id": milk["id"], "amount": 1900, "expires_on": "2026-12-30"})
    details = home.get(f"items/{milk['id']}")
    assert (details["amount"], details["expires_on"]) == (1900, "2026-12-30")
    assert details["history"][0]["reason"] == "scan"
    assert [(one["code"], one["pack"]) for one in details["barcodes"]] == [(MILK_BARS, 950)]
    assert details["names"] == []

    code_id = details["barcodes"][0]["id"]
    other.call("DELETE", f"barcodes/{code_id}", 404)
    home.call("DELETE", f"barcodes/{code_id}", 204)
    assert home.get(f"barcodes/{MILK_BARS}")["item"] is None


@pytest.mark.parametrize("code", ["4870000000019", "123", "48700000000a9", "https:"])
def test_a_misread_code_is_refused(home: Home, code: str) -> None:
    assert home.refused("GET", f"barcodes/{code}", 422) == "storage_barcode_invalid"


def test_what_a_shop_weighs_says_its_weight(home: Home) -> None:
    cheese = home.item("Cheese", unit="g")
    # Goods 2212345, then 432 g and 1250 g.
    link = {"item_id": cheese["id"], "pack": 5}
    home.call("PUT", "barcodes/2212345004324", json=link)
    found = home.get("barcodes/2212345012503")
    assert (found["item"]["name"], found["weight"], found["pack"]) == ("Cheese", 1250, 1)
    # A shop's own code that says no weight is a code like any other.
    assert home.get("barcodes/2000000000015")["weight"] is None


def test_scans_need_an_amount_or_a_level(home: Home) -> None:
    rice = home.item("Rice", unit=None, level="none")
    milk = home.item("Milk", unit="ml")
    scan(home, {"item_id": rice["id"]})
    assert home.get(f"items/{rice['id']}")["level"] == "enough"
    body = {"lines": [{"item_id": milk["id"]}]}
    assert home.refused("POST", "scans", 422, body) == "storage_amount_invalid"


def test_a_receipt_after_the_scanner_counts_once(home: Home, buy: Buy) -> None:
    milk = home.item("Milk", unit="ml")
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 1000})
    scan(home, {"item_id": milk["id"], "amount": 1000})
    # Two cartons on the receipt, one was scanned.
    buy(home, ("MILK 1L", 2), gtin=MILK_BARS.zfill(14))
    assert amount_of(home, milk) == 2000
    # The next purchase is a new one.
    buy(home, ("MILK 1L", 1), gtin=MILK_BARS.zfill(14))
    assert amount_of(home, milk) == 3000


def test_a_deleted_receipt_leaves_what_was_scanned(
    home: Home, buy: Buy, db_session: Session
) -> None:
    milk = home.item("Milk", unit="ml")
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 1000})
    scan(home, {"item_id": milk["id"], "amount": 1000})
    receipt = buy(home, ("MILK 1L", 1), gtin=MILK_BARS.zfill(14))
    assert amount_of(home, milk) == 1000
    delete_receipt(db_session, db_session.get_one(User, home.user.user.id), receipt)
    db_session.commit()
    assert amount_of(home, milk) == 1000


def test_the_scanner_knows_what_a_receipt_has_brought(home: Home, other: Home, buy: Buy) -> None:
    milk = home.item("Milk", unit="ml")
    buy(home, ("MILK 1L", 2), gtin=MILK_BARS.zfill(14))
    # The receipt waits for an answer: its name helps, and the scanner's answer is enough.
    assert home.get(f"barcodes/{MILK_BARS}")["name"] == "MILK 1L"
    assert other.get(f"barcodes/{MILK_BARS}")["name"] is None
    found = home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 1000})
    assert (found["received"], found["received_on"]) == (2000, TODAY.isoformat())
    assert amount_of(home, milk) == 2000
    assert home.get("overview")["receipt_rows"] == 0


def test_an_old_receipt_does_not_eat_a_scan(home: Home, buy: Buy) -> None:
    milk = home.item("Milk", unit="ml")
    home.call("PUT", f"barcodes/{MILK_BARS}", json={"item_id": milk["id"], "pack": 1000})
    scan(home, {"item_id": milk["id"], "amount": 1000})
    buy(home, ("MILK 1L", 1), day=TODAY - timedelta(days=5), gtin=MILK_BARS.zfill(14))
    assert amount_of(home, milk) == 2000
