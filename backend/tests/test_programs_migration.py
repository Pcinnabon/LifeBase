"""The conversion of programs to format 2 on a filled database: nothing is lost, the next
workout stays the same, past days stay as they were. Made-up data."""

import json
import uuid
from collections.abc import Callable, Iterator
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Connection, Engine, select, text
from sqlalchemy.orm import Session

from app.core.db import create_db_engine
from app.models import Program, User, WorkoutSession
from app.schemas.program_document import ProgramDocument
from app.services.program_log import load_logs, place_in, progress, streak
from app.services.program_plan import plan_workout
from app.services.programs import document_of
from app.services.workouts import counted_sets, plan_of
from tests.former import former_practice, former_program

BEFORE = "b555af46c93e"
MONDAY = date(2026, 11, 2)
NOW = datetime(2026, 11, 1, 9, tzinfo=UTC)

Upgrade = Callable[[], Session]


class OldDatabase:
    """Writes rows of the schema before the conversion."""

    def __init__(self, connection: Connection) -> None:
        self.connection = connection

    def _insert(self, table: str, **values: Any) -> None:
        columns = ", ".join(values)
        names = ", ".join(f":{name}" for name in values)
        row = {
            key: json.dumps(value)
            if isinstance(value, dict | list)
            else value.hex
            if isinstance(value, uuid.UUID)
            else value.replace(tzinfo=None).isoformat(" ")
            if isinstance(value, datetime)
            else value.isoformat()
            if isinstance(value, date)
            else value
            for key, value in values.items()
        }
        self.connection.execute(text(f"INSERT INTO {table} ({columns}) VALUES ({names})"), row)  # noqa: S608

    def user(self, locale: str = "en", timezone: str | None = "Pacific/Kiritimati") -> uuid.UUID:
        user_id = uuid.uuid4()
        self._insert(
            "users",
            id=user_id,
            email=f"{user_id.hex[:8]}@example.test",
            username=f"demo_{user_id.hex[:8]}",
            display_name="Demo User",
            locale=locale,
            role="user",
            is_active=True,
            timezone=timezone,
            created_at=NOW,
            updated_at=NOW,
        )
        return user_id

    def program(
        self,
        user_id: uuid.UUID,
        definition: dict[str, Any],
        *,
        weekdays: list[int] | None = None,
        archived_at: datetime | None = None,
        start_date: date = MONDAY,
    ) -> uuid.UUID:
        program_id = uuid.uuid4()
        self._insert(
            "programs",
            id=program_id,
            user_id=user_id,
            kind="practice" if "items" in definition else "program",
            status="archived" if archived_at else "active",
            definition=definition,
            weekdays=weekdays or [1, 3, 5],
            start_date=start_date,
            archived_at=archived_at,
            created_at=NOW,
            updated_at=NOW,
        )
        return program_id

    def workout(
        self,
        user_id: uuid.UUID,
        program_id: uuid.UUID,
        day: date,
        sequence: int,
        status: str | None = "done",
        *,
        place: tuple[int, str, int, str] = (0, "Day A", 0, "Classic"),
        phase: int = 0,
        warmup: int = 0,
        warmup_done: list[int] | None = None,
    ) -> uuid.UUID:
        """A logged workout of two exercises with two sets each; `done` has three done."""
        workout_id = uuid.uuid4()
        load = {"sets": 2, "reps_min": 8, "reps_max": 10, "note": "slowly", "rest_seconds": 60}
        self._insert(
            "workout_sessions",
            id=workout_id,
            user_id=user_id,
            program_id=program_id,
            date=day,
            sequence=sequence,
            planned={
                "sequence": sequence,
                "week": sequence // 3 + 1,
                "workout_in_week": sequence % 3 + 1,
                "phase_index": phase,
                "phase_name": f"Phase {phase}",
                "day_type_index": place[0],
                "day_type_name": place[1],
                "variant_index": place[2],
                "variant_name": place[3],
                "phase_note": "Learn the moves.",
                "focus": "",
                "warmup": [
                    {"name": f"Warm-up {i}", "tip": "", "dose": {"reps_min": 5}}
                    for i in range(warmup)
                ],
                "exercises": [
                    {"name": name, "tip": "How to", "load": load} for name in ("One", "Two")
                ],
            },
            warmup_done=warmup_done or [],
            status=status,
            note="My note",
            open_on=day if status is None else None,
            finished_at=None if status is None else NOW,
            created_at=NOW + timedelta(days=(day - MONDAY).days),
            updated_at=NOW,
        )
        if status in ("done", "partial", None):
            for index in range(4):
                self._insert(
                    "workout_sets",
                    id=uuid.uuid4(),
                    session_id=workout_id,
                    exercise_index=index // 2,
                    set_index=index % 2,
                    done=index < (3 if status == "done" else 1),
                )
        return workout_id

    def shift(self, user_id: uuid.UUID, program_id: uuid.UUID, day: date, workouts: int) -> None:
        self._insert(
            "plan_shifts",
            id=uuid.uuid4(),
            user_id=user_id,
            program_id=program_id,
            date=day,
            kind="manual",
            workouts=workouts,
            created_at=NOW,
            updated_at=NOW,
        )


@pytest.fixture
def engine(db_url: str) -> Iterator[Engine]:
    engine = create_db_engine(db_url)
    yield engine
    engine.dispose()


@pytest.fixture
def old(alembic_config: Config, engine: Engine) -> Iterator[OldDatabase]:
    command.upgrade(alembic_config, BEFORE)
    with engine.connect() as connection:
        yield OldDatabase(connection)


@pytest.fixture
def convert(alembic_config: Config, engine: Engine, old: OldDatabase) -> Iterator[Upgrade]:
    opened: list[Session] = []

    def _convert() -> Session:
        old.connection.commit()
        command.upgrade(alembic_config, "head")
        session = Session(engine)
        opened.append(session)
        return session

    yield _convert
    for session in opened:
        session.close()


def _turn(session: Session, program: Program) -> tuple[int, int, int]:
    """The next workout, its variant and its number."""
    log = load_logs(session, [program])[program.id]
    document = document_of(program.current)
    place = place_in(program, log, program.current)
    plan = plan_workout(document, place.sequence, place.done)
    return plan.workout_index, plan.variant_index, plan.number


# Day A has two variants that took turns week by week, Day B one; three workouts a week.
A1, A2, B = (0, "Day A", 0, "Classic"), (0, "Day A", 1, "Wide grip"), (1, "Day B", 0, "Legs")


def test_the_current_phase_becomes_the_program(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user()
    program_id = old.program(user_id, former_program())
    # The first phase, two weeks, is over: six workouts. Then two of the second one.
    places = [A1, B, A1, B, A2, B, A1, B]
    for number, place in enumerate(places):
        old.workout(
            user_id,
            program_id,
            MONDAY + timedelta(days=number * 2),
            number,
            place=place,
            phase=0 if number < 6 else 1,
        )

    session = convert()

    program = session.get_one(Program, program_id)
    earlier, current = program.versions
    split = MONDAY + timedelta(days=11)
    assert (earlier.first_day, earlier.last_day) == (MONDAY, split - timedelta(days=1))
    assert (current.first_day, current.last_day) == (split, None)
    assert (earlier.starts_over, current.starts_over) == (True, True)
    assert program.weekdays == [1, 3, 5]
    # Four weeks of three workouts, with the load of the second phase.
    document = ProgramDocument.model_validate(current.document)
    assert document.compact() == current.document
    assert (document.total_workouts, document.days_per_week) == (12, 3)
    push_ups = document.workouts[0].variants[0].stages[1].exercises[0]
    assert (push_ups.name, push_ups.sets[0].count, push_ups.sets[0].reps) == ("Push-ups", 3, 8)
    assert [stage.name for stage in document.workouts[0].variants[0].stages] == [
        "Warm-up",
        "Main part",
    ]
    assert ProgramDocument.model_validate(earlier.document).total_workouts == 6
    # Two of twelve are done. The old plan waited for workout 9: Day A in week 3, whose
    # variant is the first one.
    log = load_logs(session, [program])[program_id]
    done = progress(document, place_in(program, log, current))
    assert (done.done, done.total, done.number) == (2, 12, 3)
    assert _turn(session, program) == (0, 0, 3)
    # The former document can still be downloaded.
    assert program.former_definition == former_program()


@pytest.mark.parametrize("count", range(1, 7))
def test_the_next_workout_stays_the_same(old: OldDatabase, convert: Upgrade, count: int) -> None:
    user_id = old.user()
    program_id = old.program(user_id, former_program())
    turns = [(number % 2, number // 3 % 2 if number % 2 == 0 else 0) for number in range(8)]
    names = {(0, 0): A1, (0, 1): A2, (1, 0): B}
    for number in range(count):
        day = MONDAY + timedelta(days=number)
        old.workout(user_id, program_id, day, number, place=names[turns[number]])

    session = convert()

    program = session.get_one(Program, program_id)
    if count < 6:
        assert _turn(session, program) == (*turns[count], count + 1)
    else:
        # A new phase begins with the first workout.
        assert _turn(session, program) == (0, 0, 1)
        assert program.current.first_day == MONDAY + timedelta(days=6)


def test_a_partial_workout_is_still_repeated(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user()
    program_id = old.program(user_id, former_program())
    old.workout(user_id, program_id, MONDAY, 0, place=A1)
    old.workout(user_id, program_id, MONDAY + timedelta(days=2), 1, "partial", place=B)

    session = convert()

    assert _turn(session, session.get_one(Program, program_id)) == (1, 0, 2)


def test_a_moved_plan_counts_from_its_place(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user()
    program_id = old.program(user_id, former_program())
    for number in range(5):
        day = MONDAY + timedelta(days=number)
        old.workout(user_id, program_id, day, number, place=A1 if number % 2 == 0 else B)
    # A week back: the plan waited for the third workout again.
    old.shift(user_id, program_id, MONDAY + timedelta(days=5), -3)

    session = convert()

    program = session.get_one(Program, program_id)
    assert _turn(session, program) == (0, 0, 3)
    assert len(program.versions) == 2


def test_logged_workouts_keep_their_plan_and_sets(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user(locale="ru")
    program_id = old.program(user_id, former_program())
    workout_id = old.workout(user_id, program_id, MONDAY, 0, place=A1, warmup=3, warmup_done=[0, 2])
    open_id = old.workout(user_id, program_id, MONDAY + timedelta(days=2), 1, None, place=B)

    session = convert()

    workout = session.get_one(WorkoutSession, workout_id)
    plan = plan_of(workout)
    assert (plan.workout_name, plan.letter_index, plan.number, plan.total) == ("Day A", 0, 1, 6)
    warmup, main = plan.stages
    assert (warmup.required, main.required) == (False, True)
    # The names of the stages are in the member's language.
    assert warmup.name.startswith("\u0420\u0430\u0437")
    assert [(item.name, item.hint, item.description) for item in main.exercises] == [
        ("One", "slowly", "How to"),
        ("Two", "slowly", "How to"),
    ]
    assert [(item.reps, item.reps_max) for item in main.exercises[0].sets] == [(8, 10), (8, 10)]
    assert plan.minutes > 1
    # The warm-up has sets of its own now, before the others; they do not count.
    assert [(row.exercise_index, row.set_index, row.counts, row.done) for row in workout.sets] == [
        (0, 0, False, True),
        (1, 0, False, False),
        (2, 0, False, True),
        (3, 0, True, True),
        (3, 1, True, True),
        (4, 0, True, True),
        (4, 1, True, False),
    ]
    assert counted_sets(session)[workout_id] == (3, 4)
    assert (workout.status, workout.note) == ("done", "My note")
    # What the new shape has no place for is kept next to it.
    former = workout.planned["former"]
    assert (former["phase_index"], former["phase_name"], former["variant_name"]) == (
        0,
        "Phase 0",
        "Classic",
    )
    still_open = session.get_one(WorkoutSession, open_id)
    assert (still_open.status, still_open.open_on) == (None, MONDAY + timedelta(days=2))


def test_missed_days_get_one_of_two_reasons(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user()
    program_id = old.program(user_id, former_program(), weekdays=[1, 2, 3, 4, 5, 6, 7])
    for number, status in enumerate(["skipped_lazy", "skipped_sick", "skipped_busy", "rest"]):
        old.workout(user_id, program_id, MONDAY + timedelta(days=number), 0, status, warmup=1)

    session = convert()

    rows = session.scalars(select(WorkoutSession).order_by(WorkoutSession.date)).all()
    assert [row.status for row in rows] == ["skipped_unwilling", *["skipped_unable"] * 3]
    assert [row.planned["former"]["reason"] for row in rows] == [
        "skipped_lazy",
        "skipped_sick",
        "skipped_busy",
        "rest",
    ]
    assert all(row.sets == [] for row in rows)


def test_a_practice_becomes_a_program_without_an_end(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user()
    program_id = old.program(user_id, former_practice(), weekdays=[1, 2, 3, 4, 5, 6, 7])
    full, short = (0, "Demo practice", 0, "full"), (0, "Demo practice", 1, "short")
    old.workout(user_id, program_id, MONDAY, 0, place=full)
    short_id = old.workout(user_id, program_id, MONDAY + timedelta(days=1), 0, place=short)

    session = convert()

    program = session.get_one(Program, program_id)
    [version] = program.versions
    document = ProgramDocument.model_validate(version.document)
    assert document.compact() == version.document
    assert (document.total_workouts, len(document.workouts)) == (None, 1)
    assert [variant.short for variant in document.workouts[0].variants] == [False, True]
    assert _turn(session, program) == (0, 0, 3)
    plan = plan_of(session.get_one(WorkoutSession, short_id))
    assert (plan.short, plan.letter_index, plan.number, plan.total) == (True, None, 2, None)
    log = load_logs(session, [program])[program_id]
    assert streak(program, log, MONDAY + timedelta(days=2)).current == 2


def test_archived_programs_end_on_their_last_day(old: OldDatabase, convert: Upgrade) -> None:
    user_id = old.user()
    # 20:00 UTC on Wednesday is Thursday morning at UTC+14.
    archived_at = datetime(2026, 11, 4, 20, tzinfo=UTC)
    thursday = MONDAY + timedelta(days=3)
    trained = old.program(user_id, former_program(), archived_at=archived_at)
    old.workout(user_id, trained, thursday, 0)
    idle = old.program(user_id, former_program(), archived_at=archived_at)
    unused = old.program(
        user_id, former_program(), archived_at=archived_at, start_date=date(2026, 12, 1)
    )

    session = convert()

    def last_day(program_id: uuid.UUID) -> date | None:
        return session.get_one(Program, program_id).current.last_day

    assert last_day(trained) == thursday
    assert last_day(idle) == thursday - timedelta(days=1)
    assert last_day(unused) == date(2026, 11, 30)


def test_every_member_keeps_their_own(old: OldDatabase, convert: Upgrade) -> None:
    owners = {}
    for locale, timezone in (("en", None), ("ru", "Europe/Berlin")):
        user_id = old.user(locale, timezone)
        program_id = old.program(user_id, former_program())
        old.workout(user_id, program_id, MONDAY, 0)
        owners[program_id] = user_id

    session = convert()

    assert {row.id: row.user_id for row in session.scalars(select(Program))} == owners
    for workout in session.scalars(select(WorkoutSession)):
        assert workout.user_id == owners[workout.program_id]
        version_ids = [item.id for item in session.get_one(Program, workout.program_id).versions]
        assert workout.version_id in version_ids
    assert len(session.scalars(select(User)).all()) == 2


def test_no_way_back_with_programs(
    old: OldDatabase, convert: Upgrade, alembic_config: Config
) -> None:
    old.program(old.user(), former_program())
    session = convert()

    with pytest.raises(RuntimeError, match="restore the backup"):
        command.downgrade(alembic_config, BEFORE)

    # The refusal changed nothing.
    assert len(session.scalars(select(Program)).all()) == 1


def test_a_failed_conversion_changes_nothing(
    old: OldDatabase, alembic_config: Config, engine: Engine
) -> None:
    broken = former_program()
    del broken["day_types"][1]["variants"][0]["exercises"][0]["loads"]
    user_id = old.user()
    old.program(user_id, former_program())
    old.program(user_id, broken)
    old.connection.commit()

    with pytest.raises(KeyError):
        command.upgrade(alembic_config, "head")

    with engine.connect() as connection:
        tables = connection.execute(text("SELECT name FROM sqlite_master")).scalars().all()
        assert "plan_shifts" in tables
        assert "program_versions" not in tables
        assert connection.scalar(text("SELECT version_num FROM alembic_version")) == BEFORE
        assert connection.scalar(text("SELECT count(kind) FROM programs")) == 2
