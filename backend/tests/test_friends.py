"""Friends: asking, answering, parting. Made-up people only."""

import uuid
from collections.abc import Callable, Iterator
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Friendship, HouseholdMember
from app.models.common import utc_now
from app.services import friends
from app.services.household import ensure_household
from tests.conftest import SignedInUser

API = "/api/v1/friends"


@pytest.fixture
def client(make_client: Callable[[], TestClient], db_session: Session) -> TestClient:
    return make_client()


@pytest.fixture
def parted() -> Iterator[list[set[uuid.UUID]]]:
    """Whom a section was told about."""
    heard: list[set[uuid.UUID]] = []

    def handler(session: Session, one: uuid.UUID, other: uuid.UUID) -> None:
        heard.append({one, other})

    friends.on_parting(handler)
    friends.on_parting(handler)
    yield heard
    friends._parting.remove(handler)


def add(client: TestClient, user: SignedInUser, other: SignedInUser) -> str:
    answer = client.put(f"{API}/{other.user.id}", headers=user.headers)
    assert answer.status_code == 200, answer.text
    assert answer.json()["person"]["display_name"] == other.user.display_name
    return str(answer.json()["state"])


def remove(client: TestClient, user: SignedInUser, other: SignedInUser) -> int:
    return client.delete(f"{API}/{other.user.id}", headers=user.headers).status_code


def lists(client: TestClient, user: SignedInUser) -> dict[str, list[str]]:
    answer = client.get(API, headers=user.headers)
    assert answer.status_code == 200, answer.text
    return {
        name: [one["display_name"] for one in people]
        for name, people in answer.json().items()
        if people
    }


def test_ask_and_accept(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    a, b = user_a.user.display_name, user_b.user.display_name
    assert lists(client, user_a) == {}
    assert add(client, user_a, user_b) == "sent"
    # Asking again changes nothing, and it is not an answer to oneself.
    assert add(client, user_a, user_b) == "sent"
    assert lists(client, user_a) == {"sent": [b]}
    assert lists(client, user_b) == {"received": [a]}
    assert add(client, user_b, user_a) == "friend"
    assert lists(client, user_a) == {"friends": [b]}
    assert lists(client, user_b) == {"friends": [a]}
    assert "email" not in client.get(API, headers=user_a.headers).text


def test_a_declined_request(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    parted: list[set[uuid.UUID]],
) -> None:
    a, b = user_a.user.display_name, user_b.user.display_name
    add(client, user_a, user_b)
    assert remove(client, user_b, user_a) == 204
    # It is gone for both, without a word to user A.
    assert (lists(client, user_a), lists(client, user_b)) == ({}, {})
    assert (remove(client, user_b, user_a), remove(client, user_a, user_b)) == (404, 404)
    # User A may ask once more.
    assert add(client, user_a, user_b) == "sent"
    assert lists(client, user_b) == {"received": [a]}
    remove(client, user_b, user_a)
    # User B asks after all: a new request, which user A answers.
    assert add(client, user_b, user_a) == "sent"
    assert lists(client, user_a) == {"received": [b]}
    assert add(client, user_a, user_b) == "friend"
    assert parted == []


def test_one_person_is_not_asked_too_often(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    # Declined or taken back: every request counts.
    for number in range(get_settings().max_invitations_per_person):
        assert add(client, user_a, user_b) == "sent"
        one, other = (user_a, user_b) if number % 2 else (user_b, user_a)
        assert remove(client, one, other) == 204
    answer = client.put(f"{API}/{user_b.user.id}", headers=user_a.headers)
    assert (answer.status_code, answer.json()["error"]["code"]) == (
        409,
        "person_invited_too_often",
    )
    assert lists(client, user_b) == {}
    assert friends.purge_closed(db_session) == 0
    # A week after the first of them they may ask again.
    db_session.execute(update(Friendship).values(counted_from=utc_now() - timedelta(days=7)))
    db_session.commit()
    assert add(client, user_a, user_b) == "sent"
    in_a_week = utc_now() + timedelta(days=8)
    assert friends.purge_closed(db_session, in_a_week) == 0
    db_session.commit()
    remove(client, user_a, user_b)
    assert friends.purge_closed(db_session, in_a_week) == 1


def test_taking_back_and_parting(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    parted: list[set[uuid.UUID]],
) -> None:
    add(client, user_a, user_b)
    assert remove(client, user_a, user_b) == 204
    assert lists(client, user_b) == {}
    assert parted == []
    add(client, user_b, user_a)
    add(client, user_a, user_b)
    assert remove(client, user_a, user_b) == 204
    assert parted == [{user_a.user.id, user_b.user.id}]
    assert (lists(client, user_a), lists(client, user_b)) == ({}, {})


def test_find_by_nickname(client: TestClient, user_a: SignedInUser, user_b: SignedInUser) -> None:
    def find(name: str) -> tuple[int, str]:
        answer = client.get(f"{API}/search", params={"username": name}, headers=user_a.headers)
        body = answer.json()
        return answer.status_code, body.get("state") or body["error"]["code"]

    name = user_b.user.username
    assert find(name) == (200, "none")
    add(client, user_b, user_a)
    assert find(name.upper()) == (200, "received")
    assert find(user_a.user.username) == (404, "person_not_found")
    assert find("nobody_here") == (404, "person_not_found")


def test_whom_one_cannot_ask(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    for person_id in (user_a.user.id, uuid.uuid4()):
        answer = client.put(f"{API}/{person_id}", headers=user_a.headers)
        assert (answer.status_code, answer.json()["error"]["code"]) == (404, "person_not_found")
    add(client, user_a, user_b)
    user_b.user.deletion_scheduled_at = utc_now()
    db_session.commit()
    assert lists(client, user_a) == {}
    assert client.put(f"{API}/{user_b.user.id}", headers=user_a.headers).status_code == 404


def test_people_the_member_knows(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    user_b.user.invited_by = user_a.user.id
    db_session.commit()
    assert lists(client, user_a) == {"known": [user_b.user.display_name]}
    add(client, user_b, user_a)
    assert lists(client, user_a) == {"received": [user_b.user.display_name]}
    # Declined, but still somebody the member knows and may add later.
    remove(client, user_a, user_b)
    assert lists(client, user_a) == {"known": [user_b.user.display_name]}


def test_people_of_one_home_know_each_other(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    home = ensure_household(db_session, user_a.user)
    ensure_household(db_session, user_b.user)
    db_session.commit()
    assert lists(client, user_a) == {}
    db_session.execute(
        update(HouseholdMember)
        .where(HouseholdMember.user_id == user_b.user.id)
        .values(household_id=home.id)
    )
    db_session.commit()
    assert lists(client, user_a) == {"known": [user_b.user.display_name]}
    assert lists(client, user_b) == {"known": [user_a.user.display_name]}


def test_a_friend_can_be_invited_to_a_watchlist(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    for one, other in ((user_a, user_b), (user_b, user_a)):
        created = client.post("/api/v1/watchlists", json={"name": "Evening"}, headers=one.headers)
        people = f"/api/v1/watchlists/{created.json()['id']}/people-to-invite"

        def known(people: str = people, one: SignedInUser = one) -> list[str]:
            answer = client.get(people, headers=one.headers)
            assert answer.status_code == 200, answer.text
            return [person["display_name"] for person in answer.json()["items"]]

        assert known() == []
        add(client, one, other)
        # A request alone makes nobody known: it was not answered.
        assert known() == []
        add(client, other, one)
        assert known() == [other.user.display_name]
        remove(client, one, other)


def test_others_see_nothing_of_a_friendship(
    client: TestClient,
    sign_in: Callable[..., SignedInUser],
    user_a: SignedInUser,
    user_b: SignedInUser,
) -> None:
    add(client, user_a, user_b)
    add(client, user_b, user_a)
    third = sign_in("third@example.test", "Third")
    assert lists(client, third) == {}
    found = client.get(
        f"{API}/search", params={"username": user_a.user.username}, headers=third.headers
    )
    assert found.json()["state"] == "none"
    assert remove(client, third, user_a) == 404
    assert add(client, third, user_a) == "sent"
    assert lists(client, user_a) == {
        "friends": [user_b.user.display_name],
        "received": [third.user.display_name],
    }


def test_two_ask_at_the_same_moment(
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert (
        friends.ask(db_session, user_b.user, user_a.user.id, max_friends=9, max_repeats=3) == "sent"
    )
    db_session.commit()
    looked = friends._between
    answers = iter([None])
    monkeypatch.setattr(friends, "_between", lambda *args: next(answers, None) or None)
    assert (
        friends.ask(db_session, user_a.user, user_b.user.id, max_friends=9, max_repeats=3)
        == "friend"
    )
    monkeypatch.setattr(friends, "_between", looked)
    assert friends.are_friends(db_session, user_a.user.id, user_b.user.id)


def test_the_limit(
    client: TestClient,
    sign_in: Callable[..., SignedInUser],
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def refused(person: SignedInUser) -> bool:
        answer = client.put(f"{API}/{person.user.id}", headers=user_a.headers)
        if answer.status_code == 200:
            return False
        assert (answer.status_code, answer.json()["error"]["code"]) == (
            409,
            "friend_limit_reached",
        )
        return True

    third, fourth = sign_in("third@example.test", "Third"), sign_in("fourth@example.test", "Fourth")
    monkeypatch.setattr(get_settings(), "max_friends", 1)
    # Requests of others take no place, but answering one does.
    add(client, third, user_a)
    assert not refused(user_b)
    assert not refused(user_b)
    assert refused(third)
    assert refused(fourth)
    remove(client, user_a, user_b)
    assert not refused(third)


def test_only_the_newest_requests_are_shown(
    client: TestClient,
    sign_in: Callable[..., SignedInUser],
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(friends, "RECEIVED_SHOWN", 1)
    add(client, user_b, user_a)
    third = sign_in("third@example.test", "Third")
    add(client, third, user_a)
    assert lists(client, user_a) == {"received": [third.user.display_name]}
