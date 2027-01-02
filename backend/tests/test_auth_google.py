"""Google sign-in, end to end through the API. Google is replaced by a fake.

Made-up demo values only (example.test addresses, fake client and tokens).
"""

import base64
import hashlib
import logging
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any
from urllib.parse import parse_qs, urlparse

import httpx2
import jwt
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.http import get_http_client
from app.models import (
    AllowedEmail,
    AppInvite,
    AuthSession,
    Provider,
    Role,
    Section,
    User,
    UserIdentity,
    WatchlistInvite,
    WatchlistMember,
)
from app.models.common import utc_now
from app.services import google_oidc
from app.services.app_invites import create_app_invite
from app.services.friends import are_friends
from app.services.google_oidc import TOKEN_ENDPOINT
from app.services.invites import create_invite
from app.services.one_time_links import find_open, find_open_link, use
from app.services.watchlists import create_watchlist

CLIENT_ID = "made-up-client-id.apps.googleusercontent.com"
START = "/api/v1/auth/google/start"
CALLBACK = "/api/v1/auth/google/callback"
SITE = "http://localhost:5173/"
EMAIL = "demo@example.test"
ORIGIN = {"Origin": "http://localhost:5173"}


@dataclass
class FakeGoogle:
    """Answers the token endpoint with an ID token built from `claims`."""

    claims: dict[str, Any] = field(default_factory=dict)
    status_code: int = 200
    fail_network: bool = False
    # Replaces the whole JSON answer when set.
    body: dict[str, Any] | None = None
    requests: list[dict[str, list[str]]] = field(default_factory=list)
    nonce: str = ""

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        assert str(request.url) == TOKEN_ENDPOINT
        self.requests.append(parse_qs(request.content.decode()))
        if self.fail_network:
            raise httpx2.ConnectError("unreachable")
        now = int(utc_now().timestamp())
        claims = {
            "iss": "https://accounts.google.com",
            "aud": CLIENT_ID,
            "sub": "google-subject-1",
            "email": EMAIL,
            "email_verified": True,
            "name": "Demo User",
            "nonce": self.nonce,
            "iat": now,
            "exp": now + 3600,
            **self.claims,
        }
        claims = {key: value for key, value in claims.items() if value is not None}
        # Any signing key: the backend does not check the signature (see google_oidc).
        id_token = jwt.encode(claims, "fake-google-key-0123456789abcdef", algorithm="HS256")
        return httpx2.Response(self.status_code, json=self.body or {"id_token": id_token})


@pytest.fixture
def google() -> FakeGoogle:
    return FakeGoogle()


@pytest.fixture
def client(
    app: FastAPI, db_session: Session, auth_settings: None, google: FakeGoogle
) -> Iterator[TestClient]:
    def fake_http_client() -> Iterator[httpx2.Client]:
        with httpx2.Client(transport=httpx2.MockTransport(google.handle)) as http:
            yield http

    app.dependency_overrides[get_http_client] = fake_http_client
    with TestClient(app) as test_client:
        yield test_client


def start(client: TestClient, google: FakeGoogle) -> dict[str, str]:
    response = client.get(START, follow_redirects=False)
    assert response.status_code == 302
    query = {
        key: values[0]
        for key, values in parse_qs(urlparse(response.headers["location"]).query).items()
    }
    google.nonce = query["nonce"]
    return query


def sign_in(client: TestClient, google: FakeGoogle, **params: str) -> httpx2.Response:
    query = start(client, google)
    response: httpx2.Response = client.get(
        CALLBACK,
        params={"code": "made-up-code", "state": query["state"], **params},
        follow_redirects=False,
    )
    return response


def error_of(response: httpx2.Response) -> str | None:
    assert response.status_code == 302
    location = urlparse(response.headers["location"])
    assert f"{location.scheme}://{location.netloc}{location.path}" == SITE
    return parse_qs(location.query).get("sign_in_error", [None])[0]


def count(db_session: Session, model: type[Any]) -> int:
    db_session.expire_all()
    return db_session.scalar(select(func.count()).select_from(model)) or 0


def set_setting(monkeypatch: pytest.MonkeyPatch, name: str, value: str) -> None:
    monkeypatch.setenv(name, value)
    get_settings.cache_clear()


@pytest.fixture
def allowed(db_session: Session) -> None:
    db_session.add(AllowedEmail(email=EMAIL))
    db_session.commit()


# --- start --------------------------------------------------------------------------


def test_start_redirects_to_google_with_pkce(client: TestClient, google: FakeGoogle) -> None:
    response = client.get(START, follow_redirects=False)

    location = urlparse(response.headers["location"])
    query = {key: values[0] for key, values in parse_qs(location.query).items()}
    assert f"{location.scheme}://{location.netloc}{location.path}" == (
        google_oidc.AUTHORIZATION_ENDPOINT
    )
    assert query["client_id"] == CLIENT_ID
    assert query["redirect_uri"] == "http://localhost:5173/api/v1/auth/google/callback"
    assert query["response_type"] == "code"
    assert query["scope"] == "openid email profile"
    assert query["code_challenge_method"] == "S256"
    assert len(query["state"]) >= 32 and len(query["nonce"]) >= 32
    cookie = response.headers["set-cookie"]
    assert "google_sign_in=" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie


def test_every_start_uses_new_secrets(client: TestClient, google: FakeGoogle) -> None:
    first, second = start(client, google), start(client, google)

    for key in ("state", "nonce", "code_challenge"):
        assert first[key] != second[key]


def test_start_without_configuration_is_unavailable(
    app: FastAPI, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    response = TestClient(app).get(START, follow_redirects=False)

    assert response.status_code == 503
    assert response.json() == {"error": {"code": "sign_in_unavailable"}}


def test_callback_without_configuration_returns_to_site(app: FastAPI, db_session: Session) -> None:
    response = TestClient(app).get(
        CALLBACK, params={"code": "c", "state": "s"}, follow_redirects=False
    )

    assert error_of(response) == "sign_in_unavailable"


# --- successful sign-in -------------------------------------------------------------


def test_allowed_email_signs_up_and_is_signed_in(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    response = sign_in(client, google)

    assert error_of(response) is None
    cookies = response.headers.get_list("set-cookie")
    access = next(c for c in cookies if c.startswith("access_token="))
    refresh = next(c for c in cookies if c.startswith("refresh_token="))
    for cookie in (access, refresh):
        assert "HttpOnly" in cookie and "SameSite=lax" in cookie
        assert "Secure" not in cookie  # http://localhost in development
        assert "Path=/;" in cookie or cookie.endswith("Path=/")

    me = client.get("/api/v1/auth/me").json()
    assert me["email"] == EMAIL and me["display_name"] == "Demo User" and me["role"] == "user"
    identity = db_session.scalars(select(UserIdentity)).one()
    assert (identity.provider, identity.subject) == (Provider.GOOGLE, "google-subject-1")


def test_token_request_proves_pkce_and_sends_the_secret(
    client: TestClient, google: FakeGoogle, allowed: None
) -> None:
    query = start(client, google)
    client.get(CALLBACK, params={"code": "made-up-code", "state": query["state"]})

    sent = google.requests[0]
    verifier = sent["code_verifier"][0]
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=")
    assert challenge.decode() == query["code_challenge"]
    assert sent["code"] == ["made-up-code"]
    assert sent["client_secret"] == ["made-up-client-secret"]
    assert sent["redirect_uri"] == ["http://localhost:5173/api/v1/auth/google/callback"]


def test_existing_admin_is_linked_by_email(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    db_session.add(User(email=EMAIL, display_name="Admin", role=Role.ADMIN))
    db_session.commit()
    google.claims = {"email": "Demo@Example.TEST"}

    assert error_of(sign_in(client, google)) is None

    me = client.get("/api/v1/auth/me").json()
    assert me["role"] == "admin" and me["display_name"] == "Admin"
    assert count(db_session, User) == 1


def test_known_google_account_signs_in_even_after_its_email_changes(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    assert error_of(sign_in(client, google)) is None
    google.claims = {"email": "renamed@example.test"}

    assert error_of(sign_in(client, google)) is None
    assert count(db_session, User) == 1
    assert count(db_session, AuthSession) == 2


def schedule_deletion(db_session: Session, email: str, delta: timedelta) -> None:
    user = db_session.scalars(select(User).where(User.email == email)).one()
    user.deletion_scheduled_at = utc_now() + delta
    db_session.commit()


def test_signing_in_again_cancels_a_requested_deletion(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    db_session.add(
        User(
            email="other@example.test",
            display_name="Other",
            deletion_scheduled_at=utc_now() + timedelta(days=3),
        )
    )
    db_session.commit()
    assert error_of(sign_in(client, google)) is None
    client.post("/api/v1/auth/me/deletion", json={"confirm_email": EMAIL}, headers=ORIGIN)
    assert client.get("/api/v1/auth/me").status_code == 401

    response = sign_in(client, google)

    # The site is told, so it can say that the account stays.
    assert landing(response) == "/?deletion_cancelled=1"
    me = client.get("/api/v1/auth/me").json()
    assert me["email"] == EMAIL and me["deletion_scheduled_at"] is None
    assert client.patch("/api/v1/auth/me", json={"theme": "dark"}, headers=ORIGIN).is_success
    # Nobody else's deletion is touched.
    db_session.expire_all()
    other = db_session.scalars(select(User).where(User.email == "other@example.test")).one()
    assert other.deletion_scheduled_at is not None
    # The next sign-in has nothing to cancel.
    assert landing(sign_in(client, google)) == "/"


def test_an_account_linked_by_email_is_kept_too(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    db_session.add(User(email=EMAIL, display_name="Demo"))
    schedule_deletion(db_session, EMAIL, timedelta(days=1))

    assert landing(sign_in(client, google)) == "/?deletion_cancelled=1"
    assert client.get("/api/v1/auth/me").json()["deletion_scheduled_at"] is None


def test_signing_in_after_the_deadline_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    db_session.add(User(email=EMAIL, display_name="Demo"))
    schedule_deletion(db_session, EMAIL, timedelta(seconds=-1))

    assert_refused(sign_in(client, google), "account_pending_deletion", db_session)
    user = db_session.scalars(select(User)).one()
    assert user.deletion_scheduled_at is not None


def test_a_disabled_account_is_not_kept_by_signing_in(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    db_session.add(User(email=EMAIL, display_name="Demo", is_active=False))
    schedule_deletion(db_session, EMAIL, timedelta(days=1))

    assert_refused(sign_in(client, google), "account_disabled", db_session)
    user = db_session.scalars(select(User)).one()
    assert user.deletion_scheduled_at is not None

    # The same when the Google account is linked already.
    user.identities.append(UserIdentity(provider=Provider.GOOGLE, subject="google-subject-1"))
    db_session.commit()
    assert_refused(sign_in(client, google), "account_disabled", db_session)
    assert db_session.scalars(select(User.deletion_scheduled_at)).one() is not None


def test_open_mode_lets_anyone_sign_up(
    client: TestClient, google: FakeGoogle, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "open")

    assert error_of(sign_in(client, google)) is None
    assert count(db_session, User) == 1


@pytest.mark.parametrize(
    ("name", "expected"),
    [(None, "demo"), ("   ", "demo"), ("N" * 150, "N" * 100)],
)
def test_display_name_fallbacks(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    allowed: None,
    name: str | None,
    expected: str,
) -> None:
    google.claims = {"name": name}

    assert error_of(sign_in(client, google)) is None
    assert client.get("/api/v1/auth/me").json()["display_name"] == expected


# --- refused sign-in ----------------------------------------------------------------


def assert_refused(response: httpx2.Response, code: str, db_session: Session) -> None:
    assert error_of(response) == code
    assert not any(c.startswith("access_token=") for c in response.headers.get_list("set-cookie"))
    assert count(db_session, AuthSession) == 0


def test_email_not_on_the_allow_list_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    assert_refused(sign_in(client, google), "registration_closed", db_session)
    assert count(db_session, User) == 0


def test_invite_mode_refuses_new_people_without_an_invite(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    allowed: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")

    assert_refused(sign_in(client, google), "registration_closed", db_session)


def test_a_refusal_is_logged_with_its_reason_and_no_personal_data(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")
    caplog.set_level(logging.INFO, logger="app")

    assert_refused(sign_in(client, google), "registration_closed", db_session)

    assert (
        "Google sign-in refused: registration_closed (registration mode invite, invite absent)"
        in caplog.messages
    )
    assert EMAIL not in caplog.text


def test_disabled_user_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    assert error_of(sign_in(client, google)) is None
    user = db_session.scalars(select(User)).one()
    user.is_active = False
    db_session.query(AuthSession).delete()
    db_session.commit()

    assert_refused(sign_in(client, google), "account_disabled", db_session)


def test_disabled_user_is_refused_before_linking(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    db_session.add(User(email=EMAIL, display_name="Demo", is_active=False))
    db_session.commit()

    assert_refused(sign_in(client, google), "account_disabled", db_session)
    assert count(db_session, UserIdentity) == 0


def test_email_linked_to_another_google_account_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session
) -> None:
    user = User(email=EMAIL, display_name="Demo")
    user.identities.append(UserIdentity(provider=Provider.GOOGLE, subject="other-subject"))
    db_session.add(user)
    db_session.commit()

    assert_refused(sign_in(client, google), "account_conflict", db_session)

    # Nor does someone else's Google account cancel a deletion.
    schedule_deletion(db_session, EMAIL, timedelta(days=1))
    assert_refused(sign_in(client, google), "account_conflict", db_session)
    assert db_session.scalars(select(User.deletion_scheduled_at)).one() is not None


@pytest.mark.parametrize(
    "claims",
    [{"email_verified": False}, {"email_verified": None}, {"email": None}],
)
def test_unverified_email_is_refused(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    allowed: None,
    claims: dict[str, Any],
) -> None:
    google.claims = claims

    assert_refused(sign_in(client, google), "email_not_verified", db_session)


@pytest.mark.parametrize(
    "claims",
    [
        {"aud": "someone-elses-client"},
        {"iss": "https://evil.example.test"},
        {"nonce": "replayed-nonce"},
        {"exp": 1},
        {"sub": None},
    ],
)
def test_untrustworthy_id_token_is_refused(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    allowed: None,
    claims: dict[str, Any],
) -> None:
    google.claims = claims

    assert_refused(sign_in(client, google), "sign_in_failed", db_session)


def test_forged_state_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    assert_refused(sign_in(client, google, state="forged"), "sign_in_failed", db_session)
    assert google.requests == []  # The code is never sent to Google.


def test_callback_without_a_started_flow_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    response = client.get(
        CALLBACK, params={"code": "made-up-code", "state": "s"}, follow_redirects=False
    )

    assert_refused(response, "sign_in_failed", db_session)


def test_tampered_flow_cookie_is_refused(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    query = start(client, google)
    # Replace the real flow cookie (set by start) with a forged one.
    client.cookies.clear()
    client.cookies.set("google_sign_in", "tampered", path="/api/v1/auth/google")

    response = client.get(
        CALLBACK, params={"code": "c", "state": query["state"]}, follow_redirects=False
    )

    assert_refused(response, "sign_in_failed", db_session)


@pytest.mark.parametrize("body", [{"id_token": 123}, {"access_token": "no-id-token"}])
def test_malformed_token_response_is_refused(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    allowed: None,
    body: dict[str, Any],
) -> None:
    google.body = body

    assert_refused(sign_in(client, google), "sign_in_failed", db_session)


@pytest.mark.parametrize(("status", "network"), [(400, False), (200, True)])
def test_google_errors_are_refused(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    allowed: None,
    status: int,
    network: bool,
) -> None:
    google.status_code, google.fail_network = status, network

    assert_refused(sign_in(client, google), "sign_in_failed", db_session)


@pytest.mark.parametrize(
    ("params", "code"),
    [
        ({"error": "access_denied"}, "sign_in_cancelled"),
        ({"error": "server_error"}, "sign_in_failed"),
        ({"state": ""}, "sign_in_failed"),
    ],
)
def test_callback_errors_from_google(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    params: dict[str, str],
    code: str,
) -> None:
    assert_refused(sign_in(client, google, **params), code, db_session)


# --- pieces -------------------------------------------------------------------------


def test_cookies_are_secure_on_https(
    client: TestClient, google: FakeGoogle, allowed: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    set_setting(monkeypatch, "PUBLIC_URL", "https://lifebase.example.test")

    response = client.get(START, follow_redirects=False)

    assert "Secure" in response.headers["set-cookie"]


def test_http_client_dependency_yields_a_client() -> None:
    dependency = get_http_client()
    http = next(dependency)
    assert isinstance(http, httpx2.Client)
    http.close()


# --- Signing in with an invite ------------------------------------------------------


@dataclass
class Invite:
    watchlist_id: Any
    invite_id: Any
    token: str


@pytest.fixture
def owner_invite(db_session: Session) -> Invite:
    """A watchlist of another person with one open invite."""
    owner = User(email="owner@example.test", display_name="Owner", username="list_owner")
    db_session.add(owner)
    db_session.flush()
    view = create_watchlist(db_session, owner, "Demo list", max_owned=50)
    created = create_invite(
        db_session,
        view.watchlist,
        owner,
        lifetime=timedelta(days=7),
        max_open=20,
        max_members=50,
    )
    db_session.commit()
    return Invite(view.watchlist.id, created.invite.id, created.token)


def sign_in_with_invite(client: TestClient, google: FakeGoogle, token: str) -> httpx2.Response:
    response = client.get(START, params={"invite": token}, follow_redirects=False)
    assert response.status_code == 302
    query = parse_qs(urlparse(response.headers["location"]).query)
    google.nonce = query["nonce"][0]
    result: httpx2.Response = client.get(
        CALLBACK,
        params={"code": "made-up-code", "state": query["state"][0]},
        follow_redirects=False,
    )
    return result


def landing(response: httpx2.Response) -> str:
    assert response.status_code == 302
    location = urlparse(response.headers["location"])
    return location.path + (f"?{location.query}" if location.query else "")


def new_user(db_session: Session) -> User | None:
    db_session.expire_all()
    return db_session.scalars(select(User).where(User.email == EMAIL)).one_or_none()


def test_invite_mode_signs_up_a_new_person_who_joins_the_watchlist(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    owner_invite: Invite,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")

    response = sign_in_with_invite(client, google, owner_invite.token)

    # Straight to the site: the invite is already accepted (onboarding comes next).
    assert landing(response) == "/"
    user = new_user(db_session)
    assert user is not None
    assert db_session.get(WatchlistMember, (owner_invite.watchlist_id, user.id)) is not None
    assert [row.section for row in user.sections] == [Section.WATCHLIST]
    invite = db_session.get(WatchlistInvite, owner_invite.invite_id)
    assert invite is not None and invite.used_by == user.id
    # Whose link it was is remembered: the two are friends.
    assert user.invited_by == invite.created_by
    assert are_friends(db_session, user.id, invite.created_by)
    # The pending invite does not stay in the browser.
    cookies = response.headers.get_list("set-cookie")
    assert any(c.startswith("pending_invite=") and "Max-Age=0" in c for c in cookies)


def test_invite_mode_refuses_a_used_or_expired_invite(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    owner_invite: Invite,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")
    invite = db_session.get(WatchlistInvite, owner_invite.invite_id)
    assert invite is not None
    invite.expires_at = utc_now() - timedelta(seconds=1)
    db_session.commit()

    caplog.set_level(logging.INFO, logger="app")

    assert_refused(
        sign_in_with_invite(client, google, owner_invite.token), "registration_closed", db_session
    )
    assert new_user(db_session) is None
    # The invite reached the callback, so the log tells it was not open any more.
    assert any("invite present" in message for message in caplog.messages)
    assert owner_invite.token not in caplog.text


def test_invite_mode_refuses_sign_up_into_a_full_watchlist(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    owner_invite: Invite,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")
    set_setting(monkeypatch, "MAX_WATCHLIST_MEMBERS", "1")

    response = sign_in_with_invite(client, google, owner_invite.token)

    assert_refused(response, "watchlist_member_limit_reached", db_session)
    # Nothing is left half-done: no account, the invite stays open.
    assert new_user(db_session) is None
    invite = db_session.get(WatchlistInvite, owner_invite.invite_id)
    assert invite is not None and invite.used_at is None


@pytest.fixture
def app_link(db_session: Session) -> Invite:
    """An open link to LifeBase from another member."""
    member = User(email="member@example.test", display_name="Member", username="a_member")
    db_session.add(member)
    db_session.flush()
    created = create_app_invite(db_session, member, lifetime=timedelta(days=7), max_open=5)
    db_session.commit()
    return Invite(None, created.invite.id, created.token)


@pytest.mark.parametrize("mode", ["invite", "open"])
def test_a_link_to_lifebase_signs_up_one_new_person(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    app_link: Invite,
    monkeypatch: pytest.MonkeyPatch,
    mode: str,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", mode)

    response = sign_in_with_invite(client, google, app_link.token)

    assert landing(response) == "/"
    user = new_user(db_session)
    invite = db_session.get(AppInvite, app_link.invite_id)
    assert user is not None and invite is not None
    assert (invite.used_by, user.invited_by) == (user.id, invite.created_by)
    assert are_friends(db_session, user.id, invite.created_by)
    # No watchlist and no section: the person chooses in onboarding.
    assert list(db_session.scalars(select(WatchlistMember))) == []
    assert user.sections == []


def test_a_used_link_to_lifebase_lets_nobody_else_in(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    app_link: Invite,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")
    member = db_session.scalars(select(User)).one()
    use(db_session, find_open(db_session, AppInvite, app_link.token), member.id, utc_now())
    db_session.commit()

    response = sign_in_with_invite(client, google, app_link.token)

    assert_refused(response, "registration_closed", db_session)
    assert new_user(db_session) is None


def test_of_two_people_signing_up_with_one_link_the_second_is_refused(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    app_link: Invite,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    set_setting(monkeypatch, "REGISTRATION_MODE", "invite")
    other = db_session.scalars(select(User)).one()

    def used_right_after_reading(session: Session, token: str) -> Any:
        link = find_open_link(session, token)
        use(session, link, other.id, utc_now())
        return link

    monkeypatch.setattr("app.services.sign_in.find_open_link", used_right_after_reading)

    response = sign_in_with_invite(client, google, app_link.token)

    assert_refused(response, "invite_not_found", db_session)
    assert new_user(db_session) is None


def test_a_link_to_lifebase_does_not_open_the_allow_list(
    client: TestClient, google: FakeGoogle, db_session: Session, app_link: Invite
) -> None:
    assert_refused(
        sign_in_with_invite(client, google, app_link.token), "registration_closed", db_session
    )
    invite = db_session.get(AppInvite, app_link.invite_id)
    assert invite is not None and invite.used_at is None


def test_a_member_does_not_use_up_a_link_to_lifebase(
    client: TestClient, google: FakeGoogle, db_session: Session, app_link: Invite
) -> None:
    db_session.add(User(email=EMAIL, display_name="Demo"))
    db_session.commit()

    response = sign_in_with_invite(client, google, app_link.token)

    # The page says that they are in LifeBase already.
    assert landing(response) == f"/invite/{app_link.token}"
    user = new_user(db_session)
    invite = db_session.get(AppInvite, app_link.invite_id)
    assert user is not None and user.invited_by is None
    assert invite is not None and invite.used_at is None


def test_an_existing_user_with_an_invite_lands_on_the_invite_page(
    client: TestClient,
    google: FakeGoogle,
    db_session: Session,
    owner_invite: Invite,
    allowed: None,
) -> None:
    response = sign_in_with_invite(client, google, owner_invite.token)

    # They see where the invite leads and accept it there.
    assert landing(response) == f"/invite/{owner_invite.token}"
    user = new_user(db_session)
    assert user is not None
    assert db_session.get(WatchlistMember, (owner_invite.watchlist_id, user.id)) is None


def test_an_invite_and_a_cancelled_deletion_go_together(
    client: TestClient, google: FakeGoogle, db_session: Session, owner_invite: Invite
) -> None:
    db_session.add(User(email=EMAIL, display_name="Demo"))
    schedule_deletion(db_session, EMAIL, timedelta(days=1))

    response = sign_in_with_invite(client, google, owner_invite.token)

    assert landing(response) == f"/invite/{owner_invite.token}?deletion_cancelled=1"
    # Somebody who was a member before is not made a friend by a link.
    user, invite = new_user(db_session), db_session.get(WatchlistInvite, owner_invite.invite_id)
    assert user is not None and invite is not None
    assert not are_friends(db_session, user.id, invite.created_by)


def test_a_malformed_invite_is_not_kept(
    client: TestClient, google: FakeGoogle, db_session: Session, allowed: None
) -> None:
    response = client.get(START, params={"invite": "bad token!"}, follow_redirects=False)

    cookies = response.headers.get_list("set-cookie")
    assert not any(c.startswith("pending_invite=") and "Max-Age=0" not in c for c in cookies)
    assert landing(sign_in(client, google)) == "/"
