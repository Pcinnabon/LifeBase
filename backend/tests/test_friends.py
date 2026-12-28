"""Friends: asking, answering, parting. Made-up people only."""

import uuid
from collections.abc import Callable, Iterator
from datetime import timedelta
from functools import partial

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.cli.manage_users import main as manage_users
from app.core.config import get_settings
from app.core.storage import get_storage
from app.models import Friendship, HouseholdMember
from app.models.common import utc_now
from app.services import friends
from app.services.account_deletion import purge_due_accounts
from app.services.household import ensure_household
from app.services.watchlists import create_watchlist, join_watchlist
from tests.conftest import SignedInUser

API = "/api/v1/friends"
NOBODY = (404, "person_not_found")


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
    assert "example.test" not in answer.text
    return str(answer.json()["state"])


def find(client: TestClient, user: SignedInUser, name: str | None) -> tuple[int, str]:
    """The status and the state between the two, or the code of the error."""
    answer = client.get(f"{API}/search", params={"username": name}, headers=user.headers)
    assert "example.test" not in answer.text
    body = answer.json()
    return answer.status_code, body.get("state") or body["error"]["code"]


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


def test_whom_the_pause_does_not_stop(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    def ask_too_often() -> None:
        for _ in range(get_settings().max_invitations_per_person):
            assert add(client, user_a, user_b) == "sent"
            remove(client, user_b, user_a)
        answer = client.put(f"{API}/{user_b.user.id}", headers=user_a.headers)
        assert answer.status_code == 409

    ask_too_often()
    # The other person may ask, and with that the count starts again: they want to be friends.
    assert add(client, user_b, user_a) == "sent"
    remove(client, user_b, user_a)
    ask_too_often()
    # So it does after a friendship.
    add(client, user_b, user_a)
    assert add(client, user_a, user_b) == "friend"
    remove(client, user_b, user_a)
    assert add(client, user_a, user_b) == "sent"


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
    name = user_b.user.username
    assert name is not None
    assert find(client, user_a, name) == (200, "none")
    add(client, user_b, user_a)
    assert find(client, user_a, name.upper()) == (200, "received")
    assert find(client, user_a, user_a.user.username) == NOBODY
    assert find(client, user_a, "nobody_here") == NOBODY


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


@pytest.mark.parametrize("hidden", [{"is_active": False}, {"deletion_scheduled_at": utc_now()}])
@pytest.mark.parametrize("before", ["friends", "received", "sent", "known"])
def test_a_blocked_or_closing_account_is_nowhere(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    before: str,
    hidden: dict[str, object],
) -> None:
    user_b.user.invited_by = user_a.user.id
    db_session.commit()
    if before in ("friends", "sent"):
        add(client, user_a, user_b)
    if before in ("friends", "received"):
        add(client, user_b, user_a)
    shown = {before: [user_b.user.display_name]}
    assert lists(client, user_a) == shown
    for name, value in hidden.items():
        setattr(user_b.user, name, value)
    db_session.commit()
    assert lists(client, user_a) == {}
    assert find(client, user_a, user_b.user.username) == NOBODY
    # Neither asked nor accepted while hidden.
    answer = client.put(f"{API}/{user_b.user.id}", headers=user_a.headers)
    assert (answer.status_code, answer.json()["error"]["code"]) == NOBODY
    # Nothing was lost when the account is back.
    user_b.user.is_active, user_b.user.deletion_scheduled_at = True, None
    db_session.commit()
    assert lists(client, user_a) == shown


def test_people_of_one_watchlist_know_each_other(
    client: TestClient,
    db_session: Session,
    sign_in: Callable[..., SignedInUser],
    user_a: SignedInUser,
    user_b: SignedInUser,
) -> None:
    third = sign_in("third@example.test", "Third")
    for guest in (user_b, third):
        shared = create_watchlist(db_session, user_a.user, "Evening", max_owned=9).watchlist
        join_watchlist(db_session, shared.id, guest.user, max_members=9, moment=utc_now())
    db_session.commit()
    a = user_a.user.display_name
    assert lists(client, user_a) == {"known": ["Third", user_b.user.display_name]}
    # Each of them is in another list of user A and learns nothing of the other.
    assert lists(client, user_b) == {"known": [a]}
    assert lists(client, third) == {"known": [a]}


def test_people_the_member_knows(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    user_b.user.invited_by = user_a.user.id
    db_session.commit()
    assert lists(client, user_a) == {"known": [user_b.user.display_name]}
    assert lists(client, user_b) == {"known": [user_a.user.display_name]}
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


def test_others_see_nothing_of_a_request(
    client: TestClient,
    sign_in: Callable[..., SignedInUser],
    user_a: SignedInUser,
    user_b: SignedInUser,
) -> None:
    a, b = user_a.user.display_name, user_b.user.display_name
    add(client, user_a, user_b)
    third = sign_in("third@example.test", "Third")
    assert lists(client, third) == {}
    for one in (user_a, user_b):
        assert find(client, third, one.user.username) == (200, "none")
        assert remove(client, third, one) == 404
    # A request of their own is another one: it neither answers nor changes the first.
    assert add(client, third, user_b) == "sent"
    assert lists(client, user_a) == {"sent": [b]}
    assert lists(client, user_b) == {"received": ["Third", a]}
    assert remove(client, third, user_b) == 204
    assert lists(client, user_b) == {"received": [a]}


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
    for one in (user_a, user_b):
        assert find(client, third, one.user.username) == (200, "none")
        assert remove(client, third, one) == 404
    assert add(client, third, user_a) == "sent"
    assert lists(client, user_a) == {
        "friends": [user_b.user.display_name],
        "received": [third.user.display_name],
    }


Act = Callable[[Session], object]


@pytest.fixture
def meanwhile(db_session: Session, monkeypatch: pytest.MonkeyPatch) -> Callable[[str, Act], None]:
    """The other person does something after the row was read and before it is written."""
    engine = db_session.get_bind()

    def _meanwhile(write: str, act: Act) -> None:
        original = getattr(friends, write)

        def late(*args: object, **values: object) -> object:
            monkeypatch.setattr(friends, write, original)
            with Session(engine) as other:
                act(other)
                other.commit()
            return original(*args, **values)

        monkeypatch.setattr(friends, write, late)

    return _meanwhile


ask = partial(friends.ask, max_friends=9, max_repeats=3)


def test_two_ask_at_the_same_moment(
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    meanwhile: Callable[[str, Act], None],
) -> None:
    a, b = user_a.user, user_b.user
    meanwhile("_add", lambda other: ask(other, b, a.id))
    assert ask(db_session, a, b.id) == "friend"
    db_session.commit()
    assert friends.are_friends(db_session, a.id, b.id)


@pytest.mark.parametrize("asked_before", [False, True])
def test_accepting_and_taking_back_at_the_same_moment(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    meanwhile: Callable[[str, Act], None],
    asked_before: bool,
) -> None:
    a, b = user_a.user, user_b.user
    if asked_before:
        # An older request, so the row is written again and not for the first time.
        add(client, user_a, user_b)
        remove(client, user_a, user_b)
    add(client, user_a, user_b)
    # Taken back first: the late answer is a request of user B, and nobody is a friend yet.
    meanwhile("_change", lambda other: friends.part(other, a.id, b.id))
    assert ask(db_session, b, a.id) == "sent"
    db_session.commit()
    assert not friends.are_friends(db_session, a.id, b.id)
    assert lists(client, user_a) == {"received": [b.display_name]}
    assert lists(client, user_b) == {"sent": [a.display_name]}


def test_taking_back_what_was_just_accepted(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    meanwhile: Callable[[str, Act], None],
    parted: list[set[uuid.UUID]],
) -> None:
    a, b = user_a.user, user_b.user
    add(client, user_a, user_b)
    meanwhile("_change", lambda other: ask(other, b, a.id))
    friends.part(db_session, a.id, b.id)
    db_session.commit()
    # They were friends for a moment, so the sections hear about the end of it.
    assert parted == [{a.id, b.id}]
    assert not friends.are_friends(db_session, a.id, b.id)
    assert (lists(client, user_a), lists(client, user_b)) == ({}, {})
    assert add(client, user_a, user_b) == "sent"


def test_a_closed_request_is_never_a_friendship(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    add(client, user_a, user_b)
    with pytest.raises(IntegrityError):
        db_session.execute(update(Friendship).values(accepted_at=utc_now(), closed_at=utc_now()))
    db_session.rollback()


@pytest.mark.parametrize("name", ["people_search", "invites"])
def test_searching_and_asking_are_rate_limited(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
    name: str,
) -> None:
    monkeypatch.setenv(f"RATE_LIMIT_{name.upper()}", "2/1h")
    get_settings.cache_clear()
    method, path, params = {
        "people_search": ("GET", f"{API}/search", {"username": user_b.user.username}),
        "invites": ("PUT", f"{API}/{user_b.user.id}", None),
    }[name]
    codes = [
        client.request(method, path, params=params, headers=user_a.headers).status_code
        for _ in range(3)
    ]
    assert codes == [200, 200, 429]


def test_a_deleted_account_parts_with_everybody(
    client: TestClient,
    db_session: Session,
    sign_in: Callable[..., SignedInUser],
    user_a: SignedInUser,
    user_b: SignedInUser,
    parted: list[set[uuid.UUID]],
) -> None:
    third = sign_in("third@example.test", "Third")
    add(client, user_a, user_b)
    add(client, user_b, user_a)
    add(client, third, user_a)
    a_id, b_id = user_a.user.id, user_b.user.id
    user_a.user.deletion_scheduled_at = utc_now()
    db_session.commit()
    purge_due_accounts(db_session, get_storage(), now=utc_now() + timedelta(days=31))
    db_session.commit()
    # A section hears about friends only: nothing was handed over with a mere request.
    assert parted == [{a_id, b_id}]
    assert db_session.scalar(select(func.count()).select_from(Friendship)) == 0
    assert (lists(client, user_b), lists(client, third)) == ({}, {})


def test_the_daily_cleanup_forgets_old_answers(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)

    def left() -> int | None:
        assert manage_users(["purge-deleted"], session_factory=sessionmaker(bind=engine)) == 0
        return db_session.scalar(select(func.count()).select_from(Friendship))

    add(client, user_a, user_b)
    remove(client, user_b, user_a)
    assert left() == 1
    db_session.execute(update(Friendship).values(counted_from=utc_now() - timedelta(days=8)))
    db_session.commit()
    assert left() == 0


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
