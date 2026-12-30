"""Made-up errands for a local account."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.cli.load_demo_errands import main
from app.core.config import Settings
from app.models import Errand, Friendship
from tests.conftest import SignedInUser


def test_load_demo_errands(
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    capsys: pytest.CaptureFixture[str],
) -> None:
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)
    factory = sessionmaker(bind=engine)
    a, b = user_a.user.email, user_b.user.email

    assert main(["nobody@example.test"], session_factory=factory) == 1
    assert main([a, "nobody@example.test"], session_factory=factory) == 1
    production = Settings.model_construct(app_env="production")
    assert main([a], session_factory=factory, settings=production) == 1
    assert main([a, b], session_factory=factory) == 0
    assert "Added 18 errands." in capsys.readouterr().out
    assert main([a], session_factory=factory) == 1

    assert db_session.scalar(select(func.count()).select_from(Errand)) == 18
    assert db_session.scalar(select(func.count()).select_from(Friendship)) == 1
