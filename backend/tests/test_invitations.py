"""Invitations to a watchlist addressed to a member. Made-up data only."""

import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.cli.manage_users import main as manage_users
from app.core.config import get_settings
from app.models import User, WatchlistInvitation
from app.models.common import utc_now
from app.services import invitations
from tests.conftest import SignedInUser

WATCHLISTS = "/api/v1/watchlists"
RECEIVED = "/api/v1/invitations"
SignIn = Callable[..., SignedInUser]


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


@pytest.fixture
def user_c(sign_in: SignIn) -> SignedInUser:
    return sign_in("user-c@example.test", "User C", username="user_c")


def set_setting(monkeypatch: pytest.MonkeyPatch, name: str, value: str) -> None:
    monkeypatch.setenv(name, value)
    get_settings.cache_clear()


def create_watchlist(client: TestClient, owner: SignedInUser, name: str = "Demo list") -> str:
    response = client.post(WATCHLISTS, json={"name": name}, headers=owner.headers)
    assert response.status_code == 201, response.text
    watchlist_id: str = response.json()["id"]
    return watchlist_id


def post_invitation(
    client: TestClient, watchlist_id: str, owner: SignedInUser, person: SignedInUser
) -> Any:
    return client.post(
        f"{WATCHLISTS}/{watchlist_id}/invitations",
        json={"user_id": str(person.user.id)},
        headers=owner.headers,
    )


def invite(
    client: TestClient, watchlist_id: str, owner: SignedInUser, person: SignedInUser
) -> dict[str, Any]:
    response = post_invitation(client, watchlist_id, owner, person)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def answer(client: TestClient, invitation_id: str, user: SignedInUser, how: str) -> Any:
    return client.post(f"{RECEIVED}/{invitation_id}/{how}", headers=user.headers)


def received(client: TestClient, user: SignedInUser) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = client.get(RECEIVED, headers=user.headers).json()["items"]
    return items


def people(client: TestClient, watchlist_id: str, owner: SignedInUser) -> dict[str, Any]:
    """The people the owner may invite, by nickname."""
    response = client.get(f"{WATCHLISTS}/{watchlist_id}/people-to-invite", headers=owner.headers)
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert response.json()["total"] == len(items)
    # Never the email.
    assert "example.test" not in response.text
    return {item["username"]: item for item in items}


def find(client: TestClient, watchlist_id: str, owner: SignedInUser, username: str) -> Any:
    return client.get(
        f"{WATCHLISTS}/{watchlist_id}/people-to-invite/search",
        params={"username": username},
        headers=owner.headers,
    )


def join(client: TestClient, watchlist_id: str, owner: SignedInUser, person: SignedInUser) -> None:
    created = invite(client, watchlist_id, owner, person)
    assert answer(client, created["id"], person, "accept").status_code == 200


def move_back(db_session: Session, by: timedelta) -> None:
    """Every invitation was sent `by` earlier."""
    for row in db_session.scalars(select(WatchlistInvitation)):
        row.created_at -= by
        row.expires_at -= by
    db_session.commit()


def error(response: Any) -> tuple[int, str]:
    return response.status_code, response.json()["error"]["code"]


# --- Whom the owner may invite ---------------------------------------------------------


def test_people_you_know_share_a_watchlist_or_came_by_an_invite(
    client: TestClient, db_session: Session, user_a: SignedInUser, sign_in: SignIn
) -> None:
    names = ("shares", "came_by_me", "brought_me", "stranger", "in_the_list")
    by_name = {name: sign_in(f"{name}@example.test", name, username=name) for name in names}
    shared = create_watchlist(client, user_a, "Shared")
    join(client, shared, user_a, by_name["shares"])
    by_name["came_by_me"].user.invited_by = user_a.user.id
    user_a.user.invited_by = by_name["brought_me"].user.id
    db_session.commit()
    watchlist_id = create_watchlist(client, user_a)
    join(client, watchlist_id, user_a, by_name["in_the_list"])

    known = people(client, watchlist_id, user_a)

    # Ordered by name; the member of this watchlist is not offered, though they are known.
    assert list(known) == ["brought_me", "came_by_me", "shares"]
    assert all(item["is_known"] and not item["is_member"] for item in known.values())
    assert all(item["invitation"] is None for item in known.values())
    assert "in_the_list" in people(client, shared, user_a)


def test_accounts_that_are_closing_or_disabled_are_not_offered(
    client: TestClient, db_session: Session, user_a: SignedInUser, sign_in: SignIn
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    leaving = sign_in("d@example.test", "D", username="leaving", deletion_scheduled_at=utc_now())
    disabled = sign_in("e@example.test", "E", username="disabled", is_active=False)
    for person in (leaving, disabled):
        person.user.invited_by = user_a.user.id
    db_session.commit()

    assert people(client, watchlist_id, user_a) == {}
    for person in (leaving, disabled):
        found = find(client, watchlist_id, user_a, person.user.username)
        assert error(found) == (404, "person_not_found")
        assert error(post_invitation(client, watchlist_id, user_a, person)) == (
            404,
            "person_not_found",
        )


def test_a_stranger_is_found_by_the_exact_nickname_only(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)

    response = find(client, watchlist_id, user_a, "User_C")

    body = response.json()
    assert body["user_id"] == str(user_c.user.id)
    assert body["display_name"] == "User C"
    assert (body["is_known"], body["is_member"], body["invitation"]) == (False, False, None)
    # Never the email.
    assert "example.test" not in response.text
    for part in ("user", "user_", "ser_c", "user_cc"):
        assert error(find(client, watchlist_id, user_a, part)) == (404, "person_not_found")
    # Finding a person does not make them known.
    assert people(client, watchlist_id, user_a) == {}


def test_a_found_person_may_be_in_the_watchlist_already(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    join(client, watchlist_id, user_a, user_c)

    for username in ("user_c", user_a.user.username):
        assert find(client, watchlist_id, user_a, username).json()["is_member"] is True


def test_the_search_is_rate_limited(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_setting(monkeypatch, "RATE_LIMIT_PEOPLE_SEARCH", "2/1h")
    watchlist_id = create_watchlist(client, user_a)

    codes = [find(client, watchlist_id, user_a, "user_c").status_code for _ in range(3)]

    assert codes == [200, 200, 429]


# --- Inviting --------------------------------------------------------------------------


def test_an_invited_person_sees_who_invites_and_where(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a, "Weekend films")
    before = utc_now()

    created = invite(client, watchlist_id, user_a, user_c)

    response = client.get(RECEIVED, headers=user_c.headers)
    (item,) = response.json()["items"]
    assert item["id"] == created["id"]
    assert (item["watchlist_name"], item["member_count"]) == ("Weekend films", 1)
    assert item["inviter"]["username"] == user_a.user.username
    assert "example.test" not in response.text
    assert item["expires_at"] > (before + timedelta(days=7)).isoformat()[:19]
    # The owner sees that it waits, also for a person they do not know otherwise.
    waiting = people(client, watchlist_id, user_a)["user_c"]
    assert waiting["is_known"] is False
    assert waiting["invitation"]["id"] == created["id"]


def test_inviting_twice_keeps_the_invitation_that_waits(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    first = invite(client, watchlist_id, user_a, user_c)

    assert invite(client, watchlist_id, user_a, user_c) == first

    # The same when both requests come at one moment and neither sees the other's row yet.
    real, calls = invitations._find_waiting, []

    def first_look_finds_nothing(*args: Any) -> Any:
        calls.append(args)
        return None if len(calls) == 1 else real(*args)

    monkeypatch.setattr(invitations, "_find_waiting", first_look_finds_nothing)
    assert invite(client, watchlist_id, user_a, user_c)["id"] == first["id"]
    assert len(received(client, user_c)) == 1


def test_a_member_cannot_be_invited_again(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    join(client, watchlist_id, user_a, user_c)

    for person in (user_c, user_a):
        response = post_invitation(client, watchlist_id, user_a, person)
        assert error(response) == (409, "already_watchlist_member")


def test_unknown_people_cannot_be_invited(client: TestClient, user_a: SignedInUser) -> None:
    watchlist_id = create_watchlist(client, user_a)

    response = client.post(
        f"{WATCHLISTS}/{watchlist_id}/invitations",
        json={"user_id": str(uuid.uuid4())},
        headers=user_a.headers,
    )

    assert error(response) == (404, "person_not_found")


def test_links_and_invitations_share_one_limit(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    user_c: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "MAX_OPEN_INVITES_PER_WATCHLIST", "2")
    watchlist_id = create_watchlist(client, user_a)
    links = f"{WATCHLISTS}/{watchlist_id}/invites"
    assert client.post(links, headers=user_a.headers).status_code == 201
    created = invite(client, watchlist_id, user_a, user_c)

    assert error(post_invitation(client, watchlist_id, user_a, user_b)) == (
        409,
        "invite_limit_reached",
    )
    assert error(client.post(links, headers=user_a.headers)) == (409, "invite_limit_reached")
    # The list of links counts links only.
    assert client.get(links, headers=user_a.headers).json()["total"] == 1
    # An answered invitation makes room.
    assert answer(client, created["id"], user_c, "decline").status_code == 204
    invite(client, watchlist_id, user_a, user_b)


def test_a_full_watchlist_neither_invites_nor_lets_in(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    user_c: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "MAX_WATCHLIST_MEMBERS", "2")
    watchlist_id = create_watchlist(client, user_a)
    late = invite(client, watchlist_id, user_a, user_c)
    join(client, watchlist_id, user_a, user_b)

    full = (409, "watchlist_member_limit_reached")
    assert error(answer(client, late["id"], user_c, "accept")) == full
    # The invitation still waits: there may be room later.
    assert [item["id"] for item in received(client, user_c)] == [late["id"]]
    answer(client, late["id"], user_c, "decline")
    assert error(post_invitation(client, watchlist_id, user_a, user_c)) == full


def test_the_same_person_is_invited_at_most_3_times_in_7_days(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    user_c: SignedInUser,
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    for _ in range(3):
        created = invite(client, watchlist_id, user_a, user_c)
        assert answer(client, created["id"], user_c, "decline").status_code == 204

    # Another watchlist of the same owner does not help, nor does deleting this one.
    for list_id in (watchlist_id, create_watchlist(client, user_a, "Second")):
        response = post_invitation(client, list_id, user_a, user_c)
        assert error(response) == (409, "person_invited_too_often")

    client.delete(f"{WATCHLISTS}/{watchlist_id}", headers=user_a.headers)
    watchlist_id = create_watchlist(client, user_a, "Again")
    assert error(post_invitation(client, watchlist_id, user_a, user_c))[0] == 409

    # The limit is about one person and one inviter.
    invite(client, watchlist_id, user_a, user_b)
    invite(client, create_watchlist(client, user_b), user_b, user_c)
    move_back(db_session, timedelta(days=7, seconds=1))
    invite(client, watchlist_id, user_a, user_c)


# --- Answering -------------------------------------------------------------------------


def test_accepting_joins_the_watchlist_and_turns_the_section_on(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    created = invite(client, watchlist_id, user_a, user_c)

    response = answer(client, created["id"], user_c, "accept")

    body = response.json()
    assert (body["id"], body["my_role"], body["member_count"]) == (watchlist_id, "member", 2)
    me = client.get("/api/v1/auth/me", headers=user_c.headers).json()
    assert me["enabled_sections"] == ["watchlist"]
    assert received(client, user_c) == []
    assert error(answer(client, created["id"], user_c, "accept")) == (404, "invitation_not_found")


def test_a_declined_invitation_disappears_and_may_be_sent_again(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    user_list = create_watchlist(client, user_a)
    created = invite(client, user_list, user_a, user_c)

    assert answer(client, created["id"], user_c, "decline").status_code == 204

    assert received(client, user_c) == []
    # Nothing tells the owner about the refusal: the person is as they were before.
    assert people(client, user_list, user_a) == {}
    assert find(client, user_list, user_a, "user_c").json()["invitation"] is None
    assert error(answer(client, created["id"], user_c, "accept")) == (404, "invitation_not_found")
    assert invite(client, user_list, user_a, user_c)["id"] != created["id"]


def test_joining_by_a_link_answers_the_invitation_too(
    client: TestClient, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    invite(client, watchlist_id, user_a, user_c)
    link = client.post(f"{WATCHLISTS}/{watchlist_id}/invites", headers=user_a.headers).json()

    accepted = client.post(f"/api/v1/invites/{link['token']}/accept", headers=user_c.headers)

    assert accepted.status_code == 200
    assert received(client, user_c) == []


def test_an_expired_invitation_is_gone_and_gives_way_to_a_new_one(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    old = invite(client, watchlist_id, user_a, user_c)
    db_session.execute(
        update(WatchlistInvitation).values(expires_at=utc_now() - timedelta(seconds=1))
    )
    db_session.commit()

    assert received(client, user_c) == []
    assert people(client, watchlist_id, user_a) == {}
    for how in ("accept", "decline"):
        assert error(answer(client, old["id"], user_c, how)) == (404, "invitation_not_found")
    assert invite(client, watchlist_id, user_a, user_c)["id"] != old["id"]


def test_invitations_are_listed_the_first_to_expire_first(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, user_c: SignedInUser
) -> None:
    first = invite(client, create_watchlist(client, user_a), user_a, user_c)
    second = invite(client, create_watchlist(client, user_b), user_b, user_c)

    page = client.get(RECEIVED, params={"limit": 1}, headers=user_c.headers).json()

    assert (page["total"], [item["id"] for item in page["items"]]) == (2, [first["id"]])
    assert [item["id"] for item in received(client, user_c)] == [first["id"], second["id"]]


# --- Who may do what -------------------------------------------------------------------


def test_only_the_invited_person_sees_and_answers(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    created = invite(client, watchlist_id, user_a, user_c)

    for other in (user_a, user_b):
        assert received(client, other) == []
        for how in ("accept", "decline"):
            assert error(answer(client, created["id"], other, how)) == (
                404,
                "invitation_not_found",
            )
    assert [item["id"] for item in received(client, user_c)] == [created["id"]]


def test_only_the_owner_invites_and_revokes(
    client: TestClient,
    user_a: SignedInUser,
    user_b: SignedInUser,
    user_c: SignedInUser,
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    join(client, watchlist_id, user_a, user_b)
    created = invite(client, watchlist_id, user_a, user_c)
    base = f"{WATCHLISTS}/{watchlist_id}"

    # A member is told that only the owner may; for a stranger there is no watchlist.
    for person, expected in (
        (user_b, (403, "watchlist_owner_only")),
        (user_c, (404, "watchlist_not_found")),
    ):
        for response in (
            client.get(f"{base}/people-to-invite", headers=person.headers),
            find(client, watchlist_id, person, "user_c"),
            post_invitation(client, watchlist_id, person, user_c),
            client.delete(f"{base}/invitations/{created['id']}", headers=person.headers),
        ):
            assert error(response) == expected
    assert len(received(client, user_c)) == 1

    revoke = f"{base}/invitations/{created['id']}"
    assert client.delete(revoke, headers=user_a.headers).status_code == 204
    assert error(client.delete(revoke, headers=user_a.headers)) == (404, "invitation_not_found")
    assert received(client, user_c) == []


def test_an_invitation_to_another_watchlist_cannot_be_revoked_through_this_one(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, user_c: SignedInUser
) -> None:
    mine = create_watchlist(client, user_a)
    theirs = invite(client, create_watchlist(client, user_b), user_b, user_c)

    response = client.delete(
        f"{WATCHLISTS}/{mine}/invitations/{theirs['id']}", headers=user_a.headers
    )

    assert error(response) == (404, "invitation_not_found")
    assert len(received(client, user_c)) == 1


def test_after_a_transfer_the_new_owner_manages_the_invitations(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    join(client, watchlist_id, user_a, user_b)
    created = invite(client, watchlist_id, user_a, user_c)
    url = f"{WATCHLISTS}/{watchlist_id}/invitations/{created['id']}"
    client.put(
        f"{WATCHLISTS}/{watchlist_id}/owner",
        json={"user_id": str(user_b.user.id)},
        headers=user_a.headers,
    )

    assert error(client.delete(url, headers=user_a.headers)) == (403, "watchlist_owner_only")
    waiting = people(client, watchlist_id, user_b)["user_c"]["invitation"]
    assert waiting["id"] == created["id"]
    assert client.delete(url, headers=user_b.headers).status_code == 204


@pytest.mark.parametrize("closed", [{"is_active": False}, {"deletion_scheduled_at": utc_now()}])
def test_a_closed_account_neither_invites_nor_takes_a_place(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    user_c: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
    closed: dict[str, Any],
) -> None:
    set_setting(monkeypatch, "MAX_OPEN_INVITES_PER_WATCHLIST", "1")
    from_a = invite(client, create_watchlist(client, user_a), user_a, user_c)
    list_of_b = create_watchlist(client, user_b)
    invite(client, list_of_b, user_b, user_a)
    db_session.execute(update(User).where(User.id == user_a.user.id).values(**closed))
    db_session.commit()

    # The invitation from the closed account is not shown and does not work.
    assert client.get(RECEIVED, headers=user_c.headers).json()["total"] == 0
    assert error(answer(client, from_a["id"], user_c, "accept")) == (404, "invitation_not_found")
    # The invitation to it is hidden from the owner, so it does not hold a place either.
    assert people(client, list_of_b, user_b) == {}
    invite(client, list_of_b, user_b, user_c)


def test_the_owner_does_not_see_invitations_to_other_peoples_watchlists(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    user_c: SignedInUser,
) -> None:
    user_c.user.invited_by = user_a.user.id
    db_session.commit()
    mine = create_watchlist(client, user_a)
    invite(client, create_watchlist(client, user_b), user_b, user_c)

    assert people(client, mine, user_a)["user_c"]["invitation"] is None
    assert find(client, mine, user_a, "user_c").json()["invitation"] is None


# --- Lifecycle -------------------------------------------------------------------------


def test_deleting_the_watchlist_takes_its_invitations_away(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    created = invite(client, watchlist_id, user_a, user_c)

    client.delete(f"{WATCHLISTS}/{watchlist_id}", headers=user_a.headers)

    assert received(client, user_c) == []
    assert error(answer(client, created["id"], user_c, "accept")) == (404, "invitation_not_found")
    # The rest of the row only counts and goes with the daily cleanup.
    move_back(db_session, timedelta(days=7, seconds=1))
    assert invitations.purge_closed(db_session) == 1


def test_daily_cleanup_keeps_what_still_counts(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_c: SignedInUser
) -> None:
    watchlist_id = create_watchlist(client, user_a)
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)

    def cleanup() -> int:
        assert manage_users(["purge-deleted"], session_factory=sessionmaker(bind=engine)) == 0
        db_session.expire_all()
        return len(db_session.scalars(select(WatchlistInvitation)).all())

    answer(client, invite(client, watchlist_id, user_a, user_c)["id"], user_c, "decline")
    # A declined invitation counts for 7 days, then nothing remembers it.
    assert cleanup() == 1
    move_back(db_session, timedelta(days=7, seconds=1))
    invite(client, watchlist_id, user_a, user_c)
    assert cleanup() == 1
    assert len(received(client, user_c)) == 1
