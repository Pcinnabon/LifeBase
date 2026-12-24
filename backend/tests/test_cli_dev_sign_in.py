"""dev_sign_in: a made-up test user signs in to the local website without Google."""

import re
from collections.abc import Callable
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.cli.dev_sign_in import main
from app.core.config import get_settings
from app.models import User
from app.models.common import utc_now
from app.services.users import get_user_by_email, set_active

ME = "/api/v1/auth/me"
REFRESH = "/api/v1/auth/refresh"


@pytest.fixture
def factory(db_session: Session, auth_settings: None) -> sessionmaker[Session]:
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)
    return sessionmaker(bind=engine)


def refresh_token_from(output: str) -> str:
    match = re.search(r'document\.cookie = "refresh_token=([^;]+); path=/"', output)
    assert match, output
    return match.group(1)


def test_creates_a_test_user_whose_session_works(
    factory: sessionmaker[Session],
    db_session: Session,
    make_client: Callable[[], TestClient],
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert main([], session_factory=factory) == 0

    output = capsys.readouterr().out
    user = get_user_by_email(db_session, "tester@example.test")
    assert user is not None
    assert (user.display_name, user.onboarding_completed_at is not None) == ("Test User", True)
    # The website refreshes with the printed token and gets ordinary session cookies.
    client = make_client()
    client.cookies.set("refresh_token", refresh_token_from(output))
    response = client.post(REFRESH, headers={"Origin": get_settings().public_url})
    assert response.status_code == 200, response.text
    assert client.get(ME).json()["email"] == "tester@example.test"


def test_reuses_the_user_and_starts_a_new_session(
    factory: sessionmaker[Session], db_session: Session, capsys: pytest.CaptureFixture[str]
) -> None:
    assert (
        main(["--email", "Second@Example.test", "--name", "Second"], session_factory=factory) == 0
    )
    first = refresh_token_from(capsys.readouterr().out)
    assert main(["--email", "second@example.test"], session_factory=factory) == 0

    assert refresh_token_from(capsys.readouterr().out) != first
    users = db_session.query(User).filter(User.email == "second@example.test").all()
    assert [user.display_name for user in users] == ["Second"]


def test_a_new_user_may_start_with_onboarding(
    factory: sessionmaker[Session], db_session: Session
) -> None:
    assert main(["--new-user-onboarding"], session_factory=factory) == 0

    user = get_user_by_email(db_session, "tester@example.test")
    assert user is not None and user.onboarding_completed_at is None


def test_a_disabled_user_is_refused(
    factory: sessionmaker[Session], db_session: Session, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main([], session_factory=factory) == 0
    set_active(db_session, "tester@example.test", active=False)
    db_session.commit()
    capsys.readouterr()

    assert main([], session_factory=factory) == 1
    assert "disabled" in capsys.readouterr().err


def test_signing_in_cancels_a_requested_deletion(
    factory: sessionmaker[Session], db_session: Session, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main([], session_factory=factory) == 0
    user = db_session.scalars(select(User)).one()
    user.deletion_scheduled_at = utc_now() + timedelta(days=1)
    db_session.commit()

    assert main([], session_factory=factory) == 0
    db_session.expire_all()
    assert user.deletion_scheduled_at is None

    user.deletion_scheduled_at = utc_now() - timedelta(days=1)
    db_session.commit()
    assert main([], session_factory=factory) == 1
    assert "due for deletion" in capsys.readouterr().err


@pytest.mark.parametrize(
    "changes",
    [{"app_env": "production"}, {"public_url": "https://lifebase.example.test"}],
)
def test_never_runs_outside_local_development(
    factory: sessionmaker[Session],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
    changes: dict[str, str],
) -> None:
    # model_copy skips validation: a real production configuration needs more settings.
    settings = get_settings().model_copy(update=changes)

    assert main([], session_factory=factory, settings=settings) == 1
    assert "local development only" in capsys.readouterr().err
    assert get_user_by_email(db_session, "tester@example.test") is None


def test_needs_a_secret_key(
    factory: sessionmaker[Session], capsys: pytest.CaptureFixture[str]
) -> None:
    settings = get_settings().model_copy(update={"secret_key": None})

    assert main([], session_factory=factory, settings=settings) == 1
    assert "SECRET_KEY" in capsys.readouterr().err
