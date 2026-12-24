"""Body weight moves to the section Health: every record stays, and whoever has one gets the
section turned on. Made-up data."""

import uuid
from collections.abc import Iterator
from datetime import UTC, date, datetime

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from app.core.db import create_db_engine
from app.models import BodyWeight, BodyWeightGoal, Section, User

BEFORE = "6c1f0a9e27d4"
NOW = datetime(2026, 11, 1, 9, tzinfo=UTC).replace(tzinfo=None).isoformat(" ")


@pytest.fixture
def engine(alembic_config: Config, db_url: str) -> Iterator[Engine]:
    command.upgrade(alembic_config, BEFORE)
    engine = create_db_engine(db_url)
    yield engine
    engine.dispose()


def _member(engine: Engine, sections: tuple[str, ...] = ()) -> uuid.UUID:
    user_id = uuid.uuid4()
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO users (id, email, username, display_name, locale, role, is_active,"
                " created_at, updated_at) VALUES (:id, :email, :username, 'Demo User', 'en',"
                " 'user', 1, :now, :now)"
            ),
            {
                "id": user_id.hex,
                "email": f"{user_id.hex[:8]}@example.test",
                "username": f"demo_{user_id.hex[:8]}",
                "now": NOW,
            },
        )
        for section in sections:
            connection.execute(
                text(
                    "INSERT INTO user_sections (user_id, section, created_at) VALUES (:u, :s, :n)"
                ),
                {"u": user_id.hex, "s": section, "n": NOW},
            )
    return user_id


def _weigh(engine: Engine, user_id: uuid.UUID, *weights: tuple[str, float]) -> None:
    with engine.begin() as connection:
        for day, kg in weights:
            connection.execute(
                text(
                    "INSERT INTO body_weights (id, user_id, date, weight_kg, created_at,"
                    " updated_at) VALUES (:id, :user_id, :day, :kg, :now, :now)"
                ),
                {"id": uuid.uuid4().hex, "user_id": user_id.hex, "day": day, "kg": kg, "now": NOW},
            )


def _aim(engine: Engine, user_id: uuid.UUID, kg: float) -> None:
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO body_weight_goals (id, user_id, weight_kg, created_at, updated_at)"
                " VALUES (:id, :user_id, :kg, :now, :now)"
            ),
            {"id": uuid.uuid4().hex, "user_id": user_id.hex, "kg": kg, "now": NOW},
        )


def test_members_with_a_weight_get_the_section(engine: Engine, alembic_config: Config) -> None:
    weighed = _member(engine, ("workouts",))
    _weigh(engine, weighed, ("2026-10-30", 72.4), ("2026-10-31", 72.15))
    _aim(engine, weighed, 70)
    no_goal = _member(engine)
    _weigh(engine, no_goal, ("2026-10-29", 81.5))
    aiming = _member(engine)
    _aim(engine, aiming, 64.5)
    without = _member(engine, ("watchlist", "workouts"))

    command.upgrade(alembic_config, "head")

    with Session(engine) as session:
        user = session.get_one(User, weighed)
        assert user.enabled_sections == [Section.WORKOUTS, Section.HEALTH]
        # Nobody who has records is asked for a first one.
        assert user.completed_section_setups == [Section.HEALTH]
        for member in (no_goal, aiming):
            assert session.get_one(User, member).enabled_sections == [Section.HEALTH]
            assert session.get_one(User, member).completed_section_setups == [Section.HEALTH]
        # Nothing is imposed on the others.
        other = session.get_one(User, without)
        assert other.enabled_sections == [Section.WATCHLIST, Section.WORKOUTS]
        assert other.completed_section_setups == []
        # Every record is where it was.
        rows = session.scalars(select(BodyWeight).order_by(BodyWeight.date)).all()
        assert [(row.user_id, row.date, row.weight_kg) for row in rows] == [
            (no_goal, date(2026, 10, 29), 81.5),
            (weighed, date(2026, 10, 30), 72.4),
            (weighed, date(2026, 10, 31), 72.15),
        ]
        goals = session.scalars(select(BodyWeightGoal)).all()
        assert {row.user_id: row.weight_kg for row in goals} == {weighed: 70, aiming: 64.5}


def test_the_way_back_keeps_the_weights(engine: Engine, alembic_config: Config) -> None:
    member = _member(engine, ("workouts",))
    _weigh(engine, member, ("2026-10-30", 72.4))
    command.upgrade(alembic_config, "head")

    command.downgrade(alembic_config, BEFORE)

    with engine.connect() as connection:
        assert connection.scalars(text("SELECT section FROM user_sections")).all() == ["workouts"]
        assert connection.scalars(text("SELECT section FROM user_section_setups")).all() == []
        assert connection.scalars(text("SELECT weight_kg FROM body_weights")).all() == [72.4]
