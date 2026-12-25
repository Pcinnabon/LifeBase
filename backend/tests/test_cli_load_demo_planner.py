"""The made-up plan of the day for a local account."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.cli.load_demo_planner import main
from app.core.config import get_settings
from tests.conftest import SignedInUser


def test_fills_the_plan_once(
    make_client: Callable[[], TestClient],
    user_a: SignedInUser,
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
) -> None:
    factory = sessionmaker(bind=db_session.get_bind())
    email = user_a.user.email

    assert main([email], session_factory=factory) == 0
    assert main([email], session_factory=factory) == 1
    assert "already loaded" in capsys.readouterr().err

    client = make_client()
    plan = client.get("/api/v1/plan/day", headers=user_a.headers).json()
    dinner = next(item for item in plan["timed"] if item["steps"])
    assert dinner["steps"][0]["assignee"]["username"] == "sasha_demo"
    assert dinner["waits_for"] == 1
    assert len(plan["handed"]) == len(plan["suggestions"]) == 1
    assert plan["done"] == 1


def test_refuses_without_an_account_and_on_the_server(
    db_session: Session, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    factory = sessionmaker(bind=db_session.get_bind())
    assert main(["nobody@example.test"], session_factory=factory) == 1
    settings = get_settings().model_copy(update={"app_env": "production"})
    assert main(["a@example.test"], session_factory=factory, settings=settings) == 1
    assert "never goes to the server" in capsys.readouterr().err
