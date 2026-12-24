"""PATCH /auth/me: the user changes their own profile. Made-up demo values only."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Role, Section, User, UserSection
from tests.conftest import SignedInUser
from tests.training import program_of

ME = "/api/v1/auth/me"


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def reload(db_session: Session, signed_in: SignedInUser) -> User:
    db_session.expire_all()
    return db_session.get_one(User, signed_in.user.id)


def test_workout_program_order(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    key = "workout_program_order"
    order = [program_of(client, user_a)["id"], program_of(client, user_a)["id"]]
    assert client.get(ME, headers=user_a.headers).json()[key] == []
    assert client.patch(ME, json={key: order}, headers=user_a.headers).json()[key] == order
    assert client.get(ME, headers=user_b.headers).json()[key] == []
    assert client.patch(ME, json={key: order}, headers=user_b.headers).status_code == 404
    for invalid in (None, [order[0], order[0]], ["bad"]):
        assert client.patch(ME, json={key: invalid}, headers=user_a.headers).status_code == 422
    assert client.get(ME, headers=user_a.headers).json()[key] == order
    assert client.patch(ME, json={key: []}, headers=user_a.headers).json()[key] == []


def test_change_language_and_name(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    before = reload(db_session, user_a).updated_at

    response = client.patch(
        ME, json={"locale": "ru", "display_name": "  New Name  "}, headers=user_a.headers
    )

    assert response.status_code == 200
    assert response.json()["locale"] == "ru"
    assert response.json()["display_name"] == "New Name"
    user = reload(db_session, user_a)
    assert (user.locale.value, user.display_name) == ("ru", "New Name")
    assert user.updated_at > before
    assert client.get(ME, headers=user_a.headers).json()["locale"] == "ru"


def test_only_sent_fields_change(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    client.patch(ME, json={"locale": "ru"}, headers=user_a.headers)

    assert reload(db_session, user_a).display_name == "User A"


def test_empty_update_changes_nothing(client: TestClient, user_a: SignedInUser) -> None:
    response = client.patch(ME, json={}, headers=user_a.headers)

    assert response.status_code == 200
    assert response.json()["display_name"] == "User A"


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"display_name": ""}, "display_name"),
        ({"display_name": "   "}, "display_name"),
        ({"display_name": "N" * 101}, "display_name"),
        ({"display_name": None}, "display_name"),
        ({"locale": "de"}, "locale"),
        ({"locale": None}, "locale"),
        ({"timezone": "Mars/Olympus_Mons"}, "timezone"),
        ({"timezone": "asia/karachi"}, "timezone"),
        ({"timezone": ""}, "timezone"),
        ({"timezone": "Z" * 65}, "timezone"),
        ({"timezone": None}, "timezone"),
        # Not editable by the user: email comes from Google, roles from administrators.
        ({"role": "admin"}, "role"),
        ({"email": "other@example.test"}, "email"),
        ({"is_active": False}, "is_active"),
    ],
)
def test_invalid_or_forbidden_changes_are_rejected(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    body: dict[str, Any],
    field: str,
) -> None:
    response = client.patch(ME, json=body, headers=user_a.headers)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"][0]["loc"] == ["body", field]
    user = reload(db_session, user_a)
    assert (user.display_name, user.role, user.email) == ("User A", Role.USER, user_a.user.email)


def test_time_zone_is_empty_until_set(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    assert client.get(ME, headers=user_a.headers).json()["timezone"] is None

    response = client.patch(ME, json={"timezone": " Asia/Karachi "}, headers=user_a.headers)

    assert response.status_code == 200
    assert response.json()["timezone"] == "Asia/Karachi"
    assert reload(db_session, user_a).timezone == "Asia/Karachi"


def test_time_zone_accepts_aliases_browsers_report(
    client: TestClient, user_a: SignedInUser
) -> None:
    response = client.patch(ME, json={"timezone": "Asia/Calcutta"}, headers=user_a.headers)

    assert response.json()["timezone"] == "Asia/Calcutta"


def test_users_change_only_their_own_profile(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    client.patch(ME, json={"display_name": "Changed", "locale": "ru"}, headers=user_a.headers)

    b = reload(db_session, user_b)
    assert (b.display_name, b.locale.value) == ("User B", "en")
    assert client.get(ME, headers=user_b.headers).json()["display_name"] == "User B"
    assert client.get(ME, headers=user_a.headers).json()["display_name"] == "Changed"


def test_each_user_sees_only_their_own_profile(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    assert client.get(ME, headers=user_a.headers).json()["email"] == "user-a@example.test"
    assert client.get(ME, headers=user_b.headers).json()["email"] == "user-b@example.test"


def test_anonymous_update_is_rejected(client: TestClient, user_a: SignedInUser) -> None:
    response = client.patch(ME, json={"display_name": "Hacker"})

    assert response.status_code == 401


def test_cookie_update_from_another_site_is_rejected(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    client.cookies.set("access_token", user_a.tokens.access_token, path="/api")

    foreign = client.patch(
        ME, json={"display_name": "Hacked"}, headers={"Origin": "https://evil.example.test"}
    )
    own = client.patch(ME, json={"locale": "ru"}, headers={"Origin": "http://localhost:5173"})

    assert foreign.status_code == 403
    assert own.status_code == 200
    assert reload(db_session, user_a).display_name == "User A"


def test_openapi_documents_the_update(client: TestClient) -> None:
    operation = client.get("/openapi.json").json()["paths"][ME]["patch"]

    assert operation["operationId"] == "update_current_user"
    assert {"200", "401", "422"} <= set(operation["responses"])


def test_new_user_has_neutral_settings(client: TestClient, user_a: SignedInUser) -> None:
    me = client.get(ME, headers=user_a.headers).json()

    assert me["theme"] == "system"
    assert me["default_avatar"] is None
    # Nothing is imposed: the user chooses sections in onboarding or later.
    assert me["enabled_sections"] == []
    assert me["onboarding_completed_at"] is None


def test_change_theme_and_avatar(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    response = client.patch(
        ME, json={"theme": "dark", "default_avatar": "avatar_07"}, headers=user_a.headers
    )

    assert response.status_code == 200
    assert (response.json()["theme"], response.json()["default_avatar"]) == ("dark", "avatar_07")
    user = reload(db_session, user_a)
    assert (user.theme.value, user.default_avatar) == ("dark", "avatar_07")

    cleared = client.patch(ME, json={"default_avatar": None}, headers=user_a.headers)
    assert cleared.json()["default_avatar"] is None


def test_enabled_sections_are_replaced_as_a_whole(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    first = client.patch(
        ME, json={"enabled_sections": ["workouts", "watchlist"]}, headers=user_a.headers
    )
    # Listed in the portal's order, whatever order was sent.
    assert first.json()["enabled_sections"] == ["watchlist", "workouts"]

    before = reload(db_session, user_a).updated_at
    second = client.patch(ME, json={"enabled_sections": ["workouts"]}, headers=user_a.headers)
    assert second.json()["enabled_sections"] == ["workouts"]
    assert reload(db_session, user_a).updated_at > before

    duplicates = client.patch(
        ME, json={"enabled_sections": ["workouts", "workouts"]}, headers=user_a.headers
    )
    assert duplicates.json()["enabled_sections"] == ["workouts"]

    empty = client.patch(ME, json={"enabled_sections": []}, headers=user_a.headers)
    assert empty.json()["enabled_sections"] == []
    assert reload(db_session, user_a).sections == []


def test_section_setups_are_kept_apart_from_enabled_sections(
    client: TestClient, user_a: SignedInUser
) -> None:
    assert client.get(ME, headers=user_a.headers).json()["completed_section_setups"] == []

    done = client.patch(
        ME,
        json={"enabled_sections": ["workouts"], "completed_section_setups": ["workouts"]},
        headers=user_a.headers,
    )

    assert done.json()["completed_section_setups"] == ["workouts"]
    # Turning the section off and on again does not show its setup again.
    client.patch(ME, json={"enabled_sections": []}, headers=user_a.headers)
    again = client.patch(ME, json={"enabled_sections": ["workouts"]}, headers=user_a.headers)
    assert again.json()["completed_section_setups"] == ["workouts"]
    # The list is replaced as a whole, like enabled sections.
    both = client.patch(
        ME, json={"completed_section_setups": ["workouts", "watchlist"]}, headers=user_a.headers
    )
    assert both.json()["completed_section_setups"] == ["watchlist", "workouts"]
    reset = client.patch(ME, json={"completed_section_setups": []}, headers=user_a.headers)
    assert reset.json()["completed_section_setups"] == []
    assert reset.json()["updated_at"] > done.json()["updated_at"]


def test_onboarding_completion_keeps_the_first_moment(
    client: TestClient, user_a: SignedInUser
) -> None:
    done = client.patch(ME, json={"onboarding_completed": True}, headers=user_a.headers)
    moment = done.json()["onboarding_completed_at"]
    assert moment is not None

    again = client.patch(ME, json={"onboarding_completed": True}, headers=user_a.headers)
    assert again.json()["onboarding_completed_at"] == moment

    reset = client.patch(ME, json={"onboarding_completed": False}, headers=user_a.headers)
    assert reset.json()["onboarding_completed_at"] is None


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"theme": "purple"}, "theme"),
        ({"theme": None}, "theme"),
        ({"default_avatar": "fox"}, "default_avatar"),
        ({"enabled_sections": ["notes"]}, "enabled_sections"),
        ({"enabled_sections": None}, "enabled_sections"),
        ({"enabled_sections": "workouts"}, "enabled_sections"),
        ({"enabled_sections": ["workouts"] * (len(Section) + 1)}, "enabled_sections"),
        ({"onboarding_completed": None}, "onboarding_completed"),
        ({"completed_section_setups": None}, "completed_section_setups"),
        ({"completed_section_setups": ["notes"]}, "completed_section_setups"),
        ({"onboarding_completed_at": "2026-01-01T00:00:00Z"}, "onboarding_completed_at"),
    ],
)
def test_invalid_settings_are_rejected(
    client: TestClient, user_a: SignedInUser, body: dict[str, Any], field: str
) -> None:
    response = client.patch(ME, json=body, headers=user_a.headers)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["loc"][:2] == ["body", field]
    me = client.get(ME, headers=user_a.headers).json()
    assert (me["theme"], me["enabled_sections"]) == ("system", [])


def test_settings_are_per_user(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    client.patch(
        ME,
        json={
            "theme": "dark",
            "default_avatar": "avatar_02",
            "enabled_sections": ["workouts"],
            "onboarding_completed": True,
        },
        headers=user_a.headers,
    )

    b = client.get(ME, headers=user_b.headers).json()
    assert b["theme"] == "system"
    assert b["default_avatar"] is None
    assert b["enabled_sections"] == []
    assert b["onboarding_completed_at"] is None


def test_deleting_a_user_deletes_their_sections(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    client.patch(ME, json={"enabled_sections": ["workouts"]}, headers=user_a.headers)
    db_session.delete(reload(db_session, user_a))
    db_session.commit()

    assert db_session.scalars(select(UserSection)).all() == []
