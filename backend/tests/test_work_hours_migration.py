"""The working hours of the plan become the errand "Work" of whoever had changed them. Made-up
data."""

import json
import uuid
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from app.core.db import create_db_engine
from app.models import Errand, ErrandSeries, Section, User

BEFORE = "e814a31b53ed"
AFTER = "cc2596a8d43b"
NOW = datetime(2027, 1, 1, 9).isoformat(" ")
# "Work" in Russian.
WORK = "\u0420\u0430\u0431\u043e\u0442\u0430"


@pytest.fixture
def engine(alembic_config: Config, db_url: str) -> Iterator[Engine]:
    command.upgrade(alembic_config, BEFORE)
    engine = create_db_engine(db_url)
    yield engine
    engine.dispose()


def _run(engine: Engine, statement: str, **values: Any) -> None:
    with engine.begin() as connection:
        connection.execute(text(statement), {"now": NOW, **values})


def _member(engine: Engine, start: int, end: int, days: list[int], locale: str = "en") -> uuid.UUID:
    user_id = uuid.uuid4()
    short = user_id.hex[:8]
    _run(
        engine,
        "INSERT INTO users (id, email, username, display_name, locale, timezone, role, is_active,"
        " created_at, updated_at) VALUES (:id, :email, :username, 'Demo User', :locale,"
        " 'Asia/Almaty', 'user', 1, :now, :now)",
        id=user_id.hex,
        email=f"{short}@example.test",
        username=f"demo_{short}",
        locale=locale,
    )
    _run(
        engine,
        "INSERT INTO plan_settings (user_id, day_start, day_end, work_start, work_end, work_days,"
        " created_at, updated_at) VALUES (:id, 480, 1380, :start, :end, :days, :now, :now)",
        id=user_id.hex,
        start=start,
        end=end,
        days=json.dumps(days),
    )
    return user_id


def _errand(engine: Engine, user_id: uuid.UUID, title: str, at: str, series: bool) -> uuid.UUID:
    """An errand with an item of the plan that was marked as work."""
    errand_id, series_id = uuid.uuid4(), uuid.uuid4()
    if series:
        _run(
            engine,
            "INSERT INTO errand_series (id, owner_user_id, rrule, starts_on, content, created_at,"
            " updated_at) VALUES (:id, :user, 'FREQ=DAILY', '2027-01-04', :content, :now, :now)",
            id=series_id.hex,
            user=user_id.hex,
            content=json.dumps({"title": title, "time": "10:00"}),
        )
    _run(
        engine,
        "INSERT INTO errands (id, owner_user_id, accepted, title, notes, importance, status,"
        " on_date, at, deadline, series_id, occurs_on, origin, created_at, updated_at) VALUES"
        " (:id, :user, 0, :title, '', 'normal', 'open', '2027-01-04', :at, 0, :series, :occurs,"
        " 'user', :now, :now)",
        id=errand_id.hex,
        user=user_id.hex,
        title=title,
        at=at,
        series=series_id.hex if series else None,
        occurs="2027-01-04" if series else None,
    )
    _run(
        engine,
        "INSERT INTO plan_items (id, user_id, source_section, source_ref, kind, title, note,"
        " status, day, start_at, placed, duration_min, window, importance, place, fixed_day,"
        " completion, created_by, checklist_done, checklist_total, handover_note, created_at,"
        " updated_at) VALUES (:id, :user, 'personal', :ref, 'work', :title, '', 'planned',"
        " '2027-01-04', :at, 0, 45, 'any', 'normal', 'any', 0, 'plan', 'section', 0, 0, '', :now,"
        " :now)",
        id=uuid.uuid4().hex,
        user=user_id.hex,
        ref=f"errand:{errand_id}",
        title=title,
        at=at,
    )
    return errand_id


def _work_of(session: Session, user_id: uuid.UUID) -> Errand | None:
    return session.scalars(select(Errand).where(Errand.owner_user_id == user_id)).one_or_none()


def test_only_changed_hours_become_an_errand(engine: Engine, alembic_config: Config) -> None:
    usual = _member(engine, 600, 1140, [5, 4, 3, 2, 1])
    nobody = _member(engine, 540, 1080, [])
    own = _member(engine, 540, 1440, [6, 2], locale="ru")

    command.upgrade(alembic_config, AFTER)

    with Session(engine) as session:
        assert _work_of(session, usual) is None
        assert _work_of(session, nobody) is None
        work = _work_of(session, own)
        assert work is not None and work.series_id is not None
        assert (work.title, work.busy, work.duration_min) == (WORK, True, 900)
        today = datetime.now(UTC).date()
        assert work.on_date is not None and work.on_date.isoweekday() in {2, 6}
        assert today - timedelta(days=1) <= work.on_date <= today + timedelta(days=7)
        # Nine in the morning in Almaty.
        assert work.at is not None and work.at.hour == 4
        series = session.get_one(ErrandSeries, work.series_id)
        assert (series.rrule, series.starts_on) == ("FREQ=WEEKLY;BYDAY=TU,SA", work.occurs_on)
        assert series.content == {"title": WORK, "time": "09:00", "end": "00:00", "busy": True}
        # The errand is in the plan only while its section is on.
        assert session.get_one(User, own).enabled_sections == [Section.PERSONAL]
        assert session.get_one(User, usual).enabled_sections == []


def test_work_of_the_plan_becomes_an_errand_that_takes_up_its_hours(
    engine: Engine, alembic_config: Config
) -> None:
    user_id = _member(engine, 540, 1080, [1])
    at = "2027-01-04 05:00:00"
    meeting = _errand(engine, user_id, "Meeting", at, series=False)
    # They have written their work down themselves: a second one is not added.
    work = _errand(engine, user_id, " work", at, series=True)

    command.upgrade(alembic_config, AFTER)

    with Session(engine) as session:
        found = {one.id: one for one in session.scalars(select(Errand))}
        assert found.keys() == {meeting, work}
        assert all((one.busy, one.duration_min) == (True, 45) for one in found.values())
        assert found[meeting].on_date == date(2027, 1, 4)
        [series] = session.scalars(select(ErrandSeries))
        assert series.content == {"title": " work", "time": "10:00", "end": "10:45", "busy": True}

    command.downgrade(alembic_config, BEFORE)
    with engine.connect() as connection:
        content = connection.execute(text("SELECT content FROM errand_series")).scalar_one()
        assert json.loads(content) == {"title": " work", "time": "10:00"}
