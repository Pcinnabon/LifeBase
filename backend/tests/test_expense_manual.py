"""Writing a transaction down by hand: where it was and what for are two things, each may be
left out, and what was written once is offered the next time."""

import uuid
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import User
from app.services.expenses.ofd import ParsedItem, ParsedReceipt
from app.services.expenses.receipts import add_receipt
from app.services.local_dates import user_today
from tests.conftest import SignedInUser

API = "/api/v1/expenses"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def get(client: TestClient, user: SignedInUser, path: str, **params: Any) -> Any:
    answer = client.get(f"{API}/{path}", params=params, headers=user.headers)
    assert answer.status_code == 200, answer.text
    return answer.json()


def write(client: TestClient, user: SignedInUser, **values: Any) -> Any:
    today = get(client, user, "overview")["today"]
    body = {"date": today, "amount_minor": 90000, **values}
    return client.post(f"{API}/transactions", json=body, headers=user.headers)


def change(client: TestClient, user: SignedInUser, row: Any, **values: Any) -> Any:
    return client.patch(f"{API}/transactions/{row['id']}", json=values, headers=user.headers)


def offered(client: TestClient, user: SignedInUser, kind: str = "expense") -> tuple[Any, Any]:
    found = get(client, user, "suggestions", kind=kind)
    return [one["name"] for one in found["places"]], [one["name"] for one in found["items"]]


def codes(client: TestClient, user: SignedInUser) -> dict[str, str]:
    return {row["code"]: row["id"] for row in get(client, user, "categories")["items"]}


def test_a_place_and_an_item(client: TestClient, user_a: SignedInUser) -> None:
    assert offered(client, user_a) == ([], [])
    row = write(client, user_a, name="Kiosk", item="Coffee").json()
    assert (row["name"], row["item"]) == ("Kiosk", "Coffee")
    assert offered(client, user_a) == (["Kiosk"], ["Coffee"])

    # Typed in another way they are still the same ones.
    again = write(client, user_a, name=" kiosk ", item="COFFEE", amount_minor=100000).json()
    assert (again["name"], again["item"]) == ("Kiosk", "Coffee")
    assert offered(client, user_a) == (["Kiosk"], ["Coffee"])
    [shop] = get(client, user_a, "sellers")["items"]
    assert (shop["name"], shop["purchases"], shop["spent_minor"]) == ("Kiosk", 2, 190000)
    assert row["seller_id"] == shop["id"]

    # The item is a product: its price can be followed.
    [product] = get(client, user_a, "products")["items"]
    assert (product["name"], product["purchases"], product["spent_minor"]) == ("Coffee", 2, 190000)
    history = get(client, user_a, f"products/{product['id']}")["history"]
    assert sorted(one["total_minor"] for one in history) == [90000, 100000]
    assert {(one["seller"], one["quantity"]) for one in history} == {("Kiosk", 1)}
    assert get(client, user_a, f"sellers/{shop['id']}")["products"][0]["name"] == "Coffee"

    # Found by either word, also in the list.
    for word in ("kiosk", "coffee"):
        found = get(client, user_a, "transactions", q=word)["items"]
        assert [one["item"] for one in found] == ["Coffee", "Coffee"]


def test_the_place_may_be_unknown(client: TestClient, user_a: SignedInUser) -> None:
    row = write(client, user_a, item="Haircut").json()
    # The item stands for the name, but it is not a shop.
    assert (row["name"], row["item"], row["seller_id"]) == ("Haircut", "Haircut", None)
    assert offered(client, user_a) == ([], ["Haircut"])
    assert get(client, user_a, "sellers")["total"] == 0
    [product] = get(client, user_a, "products")["items"]
    [purchase] = get(client, user_a, f"products/{product['id']}")["history"]
    assert purchase["seller"] == ""

    place_only = write(client, user_a, name="Bazaar").json()
    assert (place_only["name"], place_only["item"]) == ("Bazaar", None)
    for nothing in ({}, {"name": " ", "item": ""}):
        assert write(client, user_a, **nothing).status_code == 422


def test_correcting_them(client: TestClient, user_a: SignedInUser) -> None:
    row = write(client, user_a, name="Kiosk", item="Cofee").json()
    fixed = change(client, user_a, row, item="Coffee").json()
    assert (fixed["name"], fixed["item"]) == ("Kiosk", "Coffee")
    # A slip of the finger is not offered any more.
    assert offered(client, user_a) == (["Kiosk"], ["Coffee"])
    assert change(client, user_a, row, name="").json()["name"] == "Coffee"
    # Its own spelling can be corrected.
    assert change(client, user_a, row, name="kiosk").json()["name"] == "kiosk"
    assert change(client, user_a, row, name="KIOSK").json()["name"] == "KIOSK"
    change(client, user_a, row, name="")
    # Something has to be left.
    assert change(client, user_a, row, item="").status_code == 422
    assert get(client, user_a, f"transactions/{row['id']}")["item"] == "Coffee"
    swapped = change(client, user_a, row, name="Bazaar", item="").json()
    assert (swapped["name"], swapped["item"]) == ("Bazaar", None)


def test_income_has_its_own(client: TestClient, user_a: SignedInUser) -> None:
    write(client, user_a, kind="income", name="Granny", item="Birthday")
    write(client, user_a, kind="income", name="Office")
    write(client, user_a, kind="income", name="office")
    assert offered(client, user_a, "income") == (["Office", "Granny"], ["Birthday"])
    # Nobody spends on what came.
    assert offered(client, user_a) == ([], [])
    assert get(client, user_a, "products")["total"] == 0


def test_categories_follow(client: TestClient, user_a: SignedInUser) -> None:
    by_code = codes(client, user_a)
    own = write(client, user_a, name="Birch", category_id=by_code["groceries"]).json()
    assert own["category_id"] == by_code["groceries"]
    [place] = get(client, user_a, "suggestions")["places"]
    assert place["category_id"] == by_code["groceries"]

    row = write(client, user_a, item="Cake").json()
    assert row["category_id"] is None
    [product] = get(client, user_a, "products")["items"]
    path = f"{API}/products/{product['id']}"
    client.patch(path, json={"category_id": by_code["cafes"]}, headers=user_a.headers)
    # The next one goes where the product belongs, unless the member says otherwise.
    assert write(client, user_a, item="Cake").json()["category_id"] == by_code["cafes"]
    gift = write(client, user_a, item="Cake", category_id=by_code["gifts"]).json()
    assert gift["category_id"] == by_code["gifts"]


def test_a_renamed_or_merged_product_stays_the_item(
    client: TestClient, user_a: SignedInUser
) -> None:
    row = write(client, user_a, item="Coffee").json()
    write(client, user_a, item="Latte")
    ids = {one["name"]: one["id"] for one in get(client, user_a, "products")["items"]}
    client.patch(
        f"{API}/products/{ids['Coffee']}", json={"name": "Black coffee"}, headers=user_a.headers
    )
    assert get(client, user_a, f"transactions/{row['id']}")["name"] == "Black coffee"
    # Typed as it is called now or as it was called before.
    for name in ("black coffee", "coffee"):
        assert write(client, user_a, item=name).json()["item"] == "Black coffee"
    client.post(
        f"{API}/products/{ids['Coffee']}/merge",
        json={"other_id": ids["Latte"]},
        headers=user_a.headers,
    )
    [product] = get(client, user_a, "products")["items"]
    assert (product["name"], product["purchases"]) == ("Black coffee", 4)


def test_a_receipt_knows_better(
    client: TestClient, user_a: SignedInUser, db_session: Session
) -> None:
    """A receipt of the same sum joins the entry: its products count, once, and it says
    where it was."""
    by_code = codes(client, user_a)
    row = write(client, user_a, item="Lunch", category_id=by_code["cafes"]).json()
    user = db_session.get(User, user_a.user.id)
    assert user is not None
    items = [ParsedItem("Soup", 1, 50000), ParsedItem("Tea", 1, 40000)]
    parsed = ParsedReceipt(
        seller="Canteen",
        seller_bin=None,
        address=None,
        date=user_today(user),
        time="13:00",
        total_minor=90000,
        refund=False,
        cash=False,
        items=items,
    )
    add_receipt(db_session, user, None, parsed)
    db_session.commit()
    joined = get(client, user_a, f"transactions/{row['id']}")
    assert (joined["name"], joined["items_count"]) == ("Canteen", 2)
    names = {one["name"] for one in get(client, user_a, "products")["items"]}
    assert names == {"Soup", "Tea"}
    assert offered(client, user_a) == (["Canteen"], ["Soup", "Tea"])
    assert "Canteen" in {one["name"] for one in get(client, user_a, "rules")["items"]}


def test_nobody_elses(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    row = write(client, user_a, name="Kiosk", item="Coffee").json()
    write(client, user_b, name="KIOSK", item="COFFEE")
    assert offered(client, user_b) == (["KIOSK"], ["COFFEE"])
    assert offered(client, user_a) == (["Kiosk"], ["Coffee"])
    assert change(client, user_b, row, item="x").status_code == 404
    assert change(client, user_a, {"id": uuid.uuid4()}, item="x").status_code == 404
