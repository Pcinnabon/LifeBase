"""Links to LifeBase and who sent a link. Made-up data only."""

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
from app.models import AppInvite, User
from app.models.common import utc_now
from app.services.one_time_links import InviteNotFoundError, find_open, hash_token, use
from tests.conftest import SignedInUser

APP_INVITES = "/api/v1/app-invites"
INVITES = "/api/v1/invites"
NOT_FOUND = {"error": {"code": "invite_not_found"}}


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def set_setting(monkeypatch: pytest.MonkeyPatch, name: str, value: str) -> None:
    monkeypatch.setenv(name, value)
    get_settings.cache_clear()


def create(client: TestClient, user: SignedInUser) -> dict[str, Any]:
    response = client.post(APP_INVITES, headers=user.headers)
    assert response.status_code == 201, response.text
    body: dict[str, Any] = response.json()
    return body


def open_ids(client: TestClient, user: SignedInUser) -> set[str]:
    return {item["id"] for item in client.get(APP_INVITES, headers=user.headers).json()["items"]}


def expire(db_session: Session, invite_id: str) -> None:
    stored = db_session.get(AppInvite, uuid.UUID(invite_id))
    assert stored is not None
    stored.expires_at = utc_now() - timedelta(seconds=1)
    db_session.commit()


def bring_in(db_session: Session, inviter: SignedInUser, person: SignedInUser) -> None:
    person.user.invited_by = inviter.user.id
    db_session.commit()


def test_a_member_creates_a_one_time_link_that_expires_in_7_days(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    before = utc_now()

    body = create(client, user_a)

    assert body["url"] == f"http://localhost:5173/invite/{body['token']}"
    stored = db_session.get(AppInvite, uuid.UUID(body["id"]))
    assert stored is not None
    # Only the hash is kept, never the token.
    assert stored.token_hash == hash_token(body["token"])
    assert timedelta(days=7) <= stored.expires_at - before < timedelta(days=7, minutes=1)
    assert stored.created_by == user_a.user.id


def test_only_open_links_are_listed_and_never_the_link_itself(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    first, second = create(client, user_a), create(client, user_a)
    used, expired = create(client, user_a), create(client, user_a)
    use(db_session, find_open(db_session, AppInvite, used["token"]), user_b.user.id, utc_now())
    expire(db_session, expired["id"])

    body = client.get(APP_INVITES, headers=user_a.headers).json()

    assert body["total"] == 2
    assert [item["id"] for item in body["items"]] == [second["id"], first["id"]]
    assert all(set(item) == {"id", "created_at", "expires_at"} for item in body["items"])


def test_the_number_of_open_links_is_limited(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    created = [create(client, user_a) for _ in range(5)]

    response = client.post(APP_INVITES, headers=user_a.headers)

    assert response.status_code == 409
    assert response.json() == {"error": {"code": "invite_limit_reached"}}
    # The limit is each member's own, and an expired link does not count.
    create(client, user_b)
    expire(db_session, created[0]["id"])
    create(client, user_a)


def test_creating_links_is_rate_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_setting(monkeypatch, "RATE_LIMIT_INVITES", "1/1h")
    create(client, user_a)

    assert client.post(APP_INVITES, headers=user_a.headers).status_code == 429


def test_a_revoked_link_stops_working(client: TestClient, user_a: SignedInUser) -> None:
    created = create(client, user_a)
    url = f"{APP_INVITES}/{created['id']}"

    assert client.delete(url, headers=user_a.headers).status_code == 204

    again = client.delete(url, headers=user_a.headers)
    assert (again.status_code, again.json()) == (404, NOT_FOUND)
    assert client.get(f"{INVITES}/{created['token']}/sender").status_code == 404


def test_links_and_invited_people_of_another_member_are_not_visible(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    created = create(client, user_a)
    bring_in(db_session, user_a, sign_in("user-c@example.test", "User C"))

    assert open_ids(client, user_b) == set()
    assert client.get(f"{APP_INVITES}/people", headers=user_b.headers).json()["total"] == 0
    response = client.delete(f"{APP_INVITES}/{created['id']}", headers=user_b.headers)
    assert (response.status_code, response.json()) == (404, NOT_FOUND)
    assert open_ids(client, user_a) == {created["id"]}


def test_the_people_who_joined_are_listed_newest_first(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    later = sign_in("user-c@example.test", "User C", username="user_c")
    leaving = sign_in("user-d@example.test", "User D", deletion_scheduled_at=utc_now())
    disabled = sign_in("user-e@example.test", "User E", is_active=False)
    for person in (user_b, later, leaving, disabled):
        bring_in(db_session, user_a, person)

    response = client.get(f"{APP_INVITES}/people", headers=user_a.headers)

    body = response.json()
    assert body["total"] == 2
    assert [item["display_name"] for item in body["items"]] == ["User C", "User B"]
    assert body["items"][0]["username"] == "user_c"
    assert body["items"][0]["joined_at"]
    assert "example.test" not in response.text


# --- Who sent a link: public -------------------------------------------------------------


def test_a_visitor_sees_only_the_nickname_behind_a_working_link(
    client: TestClient, user_a: SignedInUser
) -> None:
    to_app = create(client, user_a)["token"]
    watchlist = client.post(
        "/api/v1/watchlists", json={"name": "Secret name"}, headers=user_a.headers
    ).json()
    to_watchlist = client.post(
        f"/api/v1/watchlists/{watchlist['id']}/invites", headers=user_a.headers
    ).json()["token"]

    # No sign-in. The name of the watchlist is shown after it only.
    username = user_a.user.username
    assert client.get(f"{INVITES}/{to_app}/sender").json() == {"username": username, "kind": "app"}
    assert client.get(f"{INVITES}/{to_watchlist}/sender").json() == {
        "username": username,
        "kind": "watchlist",
    }
    # Looking does not use the link up.
    assert client.get(f"{INVITES}/{to_app}/sender").status_code == 200


def test_a_link_that_does_not_work_tells_nothing(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    expired, used, of_closed = (create(client, user_a) for _ in range(3))
    expire(db_session, expired["id"])
    use(db_session, find_open(db_session, AppInvite, used["token"]), user_b.user.id, utc_now())
    db_session.commit()

    for token in (expired["token"], used["token"], "made-up-token-that-never-existed"):
        response = client.get(f"{INVITES}/{token}/sender")
        assert (response.status_code, response.json()) == (404, NOT_FOUND)

    # The account is about to be deleted or was disabled: its links let nobody in.
    url = f"{INVITES}/{of_closed['token']}/sender"
    for field, closed, opened in (
        ("deletion_scheduled_at", utc_now(), None),
        ("is_active", False, True),
    ):
        for value, status in ((closed, 404), (opened, 200)):
            db_session.execute(update(User).where(User.id == user_a.user.id).values({field: value}))
            db_session.commit()
            assert client.get(url).status_code == status


def test_asking_who_sent_a_link_is_rate_limited(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_setting(monkeypatch, "RATE_LIMIT_INVITE_VIEWS", "2/1m")
    token = create(client, user_a)["token"]
    url = f"{INVITES}/{token}/sender"
    assert [client.get(url).status_code for _ in range(3)] == [200, 200, 429]


def test_a_link_to_lifebase_leads_to_no_watchlist(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    token = create(client, user_a)["token"]

    assert client.get(f"{INVITES}/{token}", headers=user_b.headers).status_code == 404
    assert client.post(f"{INVITES}/{token}/accept", headers=user_b.headers).status_code == 404
    # A member who opened it did not use it up.
    assert client.get(f"{INVITES}/{token}/sender").status_code == 200


# --- Lifecycle -------------------------------------------------------------------------


def test_of_two_people_with_one_link_only_the_first_gets_in(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    link = find_open(db_session, AppInvite, create(client, user_a)["token"])
    use(db_session, link, user_b.user.id, utc_now())

    # The second request read the link while it was still open.
    with pytest.raises(InviteNotFoundError):
        use(db_session, link, user_a.user.id, utc_now())
    assert link.used_by == user_b.user.id


def test_daily_cleanup_deletes_used_and_expired_links(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    used, expired, open_one = (create(client, user_a) for _ in range(3))
    use(db_session, find_open(db_session, AppInvite, used["token"]), user_b.user.id, utc_now())
    expire(db_session, expired["id"])
    bring_in(db_session, user_a, user_b)
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)

    assert manage_users(["purge-deleted"], session_factory=sessionmaker(bind=engine)) == 0

    db_session.expire_all()
    assert [str(id_) for id_ in db_session.scalars(select(AppInvite.id))] == [open_one["id"]]
    # Who invited whom does not depend on the link.
    person = db_session.get(User, user_b.user.id)
    assert person is not None and person.invited_by == user_a.user.id
