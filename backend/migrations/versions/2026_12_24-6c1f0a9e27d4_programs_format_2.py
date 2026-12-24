"""programs of format 2: one kind, no phases, versions by date

Converts every program and practice, their log and their plan shifts:

- The load of the phase the member is in becomes the program, its length the program's
  length in workouts. The former document is kept (`former_definition`), so the other
  phases can still be downloaded. A practice becomes a program of one workout without an
  end, its short version a short variant.
- The document and the days of the week move to `program_versions`. The workouts of the
  current phase belong to a version that starts over, so "8 of 12" counts them alone.
- Every logged workout keeps its own plan, in the new shape; what has no place there
  (the phase, the notes, the old reason of a missed day) stays under `former`.
- The warmup becomes a stage that does not count, with sets of its own.
- The turns are renumbered so that the next workout stays the same one.

There is no way back for a database with programs: the backup made before is.

Revision ID: 6c1f0a9e27d4
Revises: b555af46c93e
Create Date: 2026-12-24 12:00:00.000000

"""

import uuid
from collections.abc import Sequence
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "6c1f0a9e27d4"
down_revision: str | Sequence[str] | None = "b555af46c93e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_STATUSES = ("done", "partial", "skipped_lazy", "skipped_sick", "skipped_busy", "rest")
NEW_STATUSES = ("done", "partial", "skipped_unable", "skipped_unwilling")
STATUSES = {
    "done": "done",
    "partial": "partial",
    "skipped_lazy": "skipped_unwilling",
    "skipped_sick": "skipped_unable",
    "skipped_busy": "skipped_unable",
    "rest": "skipped_unable",
}
FINISHED = ("done", "partial")

# The names of the stages, in the member's language: warm-up and main part.
STAGE_NAMES = {
    "en": ("Warm-up", "Main part"),
    "ru": (
        "\u0420\u0430\u0437\u043c\u0438\u043d\u043a\u0430",
        "\u041e\u0441\u043d\u043e\u0432\u043d\u0430\u044f \u0447\u0430\u0441\u0442\u044c",
    ),
}

# The limits of format 2.
MAX_VARIANTS = 5
MAX_STAGES = 3
MAX_EXERCISES = 30
MAX_WORKOUTS_TOTAL = 200

users = sa.table(
    "users",
    sa.column("id", sa.Uuid),
    sa.column("locale", sa.String),
    sa.column("timezone", sa.String),
)
programs = sa.table(
    "programs",
    sa.column("id", sa.Uuid),
    sa.column("user_id", sa.Uuid),
    sa.column("kind", sa.String),
    sa.column("status", sa.String),
    sa.column("definition", sa.JSON),
    sa.column("weekdays", sa.JSON),
    sa.column("start_date", sa.Date),
    sa.column("archived_at", sa.DateTime(timezone=True)),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("former_definition", sa.JSON),
)
versions = sa.table(
    "program_versions",
    sa.column("id", sa.Uuid),
    sa.column("program_id", sa.Uuid),
    sa.column("document", sa.JSON),
    sa.column("weekdays", sa.JSON),
    sa.column("first_day", sa.Date),
    sa.column("last_day", sa.Date),
    sa.column("starts_over", sa.Boolean),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
sessions = sa.table(
    "workout_sessions",
    sa.column("id", sa.Uuid),
    sa.column("program_id", sa.Uuid),
    sa.column("version_id", sa.Uuid),
    sa.column("date", sa.Date),
    sa.column("sequence", sa.Integer),
    sa.column("planned", sa.JSON),
    sa.column("warmup_done", sa.JSON),
    sa.column("status", sa.String),
)
sets = sa.table(
    "workout_sets",
    sa.column("id", sa.Uuid),
    sa.column("session_id", sa.Uuid),
    sa.column("exercise_index", sa.Integer),
    sa.column("set_index", sa.Integer),
    sa.column("counts", sa.Boolean),
    sa.column("done", sa.Boolean),
)
shifts = sa.table(
    "plan_shifts", sa.column("program_id", sa.Uuid), sa.column("workouts", sa.Integer)
)


def _status_check(values: Sequence[str]) -> str:
    return "status IN (" + ", ".join(f"'{value}'" for value in values) + ")"


def upgrade() -> None:
    op.create_table(
        "program_versions",
        sa.Column("program_id", sa.Uuid(), nullable=False),
        sa.Column("document", sa.JSON(), nullable=False),
        sa.Column("weekdays", sa.JSON(), nullable=False),
        sa.Column("first_day", sa.Date(), nullable=False),
        sa.Column("last_day", sa.Date(), nullable=True),
        sa.Column("starts_over", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["program_id"],
            ["programs.id"],
            name=op.f("fk_program_versions_program_id_programs"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_program_versions")),
    )
    op.create_index(
        "ix_program_versions_program_id_first_day", "program_versions", ["program_id", "first_day"]
    )
    op.add_column("programs", sa.Column("break_kept_on", sa.Date(), nullable=True))
    op.add_column("programs", sa.Column("former_definition", sa.JSON(), nullable=True))
    op.add_column(
        "workout_sets",
        sa.Column("counts", sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    with op.batch_alter_table("workout_sessions") as batch_op:
        batch_op.add_column(sa.Column("version_id", sa.Uuid(), nullable=True))
        batch_op.drop_constraint("workout_status", type_="check")
        batch_op.alter_column(
            "status", existing_type=sa.String(12), type_=sa.String(17), existing_nullable=True
        )

    _convert(op.get_bind())

    with op.batch_alter_table("workout_sets") as batch_op:
        batch_op.alter_column("counts", existing_type=sa.Boolean(), server_default=None)
    with op.batch_alter_table("workout_sessions") as batch_op:
        batch_op.alter_column("version_id", existing_type=sa.Uuid(), nullable=False)
        batch_op.create_foreign_key(
            op.f("fk_workout_sessions_version_id_program_versions"),
            "program_versions",
            ["version_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_check_constraint("workout_status", _status_check(NEW_STATUSES))
        batch_op.drop_column("warmup_done")
    op.drop_index("ix_plan_shifts_program_id_date", table_name="plan_shifts")
    op.drop_table("plan_shifts")
    with op.batch_alter_table("programs") as batch_op:
        batch_op.drop_constraint("program_kind", type_="check")
        batch_op.drop_column("kind")
        batch_op.drop_column("definition")
        batch_op.drop_column("weekdays")
        batch_op.drop_column("start_date")


def downgrade() -> None:
    connection = op.get_bind()
    if connection.scalar(sa.select(sa.func.count()).select_from(programs)):
        raise RuntimeError(
            "Programs of format 2 cannot be converted back: restore the backup made before "
            "the upgrade (docs/OPERATIONS.md)."
        )
    with op.batch_alter_table("programs") as batch_op:
        batch_op.add_column(sa.Column("definition", sa.JSON(), nullable=False))
        batch_op.add_column(sa.Column("weekdays", sa.JSON(), nullable=False))
        batch_op.add_column(sa.Column("start_date", sa.Date(), nullable=False))
        batch_op.add_column(
            sa.Column(
                "kind",
                sa.Enum(
                    "program",
                    "practice",
                    name="program_kind",
                    native_enum=False,
                    create_constraint=True,
                ),
                server_default=sa.text("'program'"),
                nullable=False,
            )
        )
        batch_op.drop_column("former_definition")
        batch_op.drop_column("break_kept_on")
    op.create_table(
        "plan_shifts",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("program_id", sa.Uuid(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column(
            "kind",
            sa.Enum(
                "break", "manual", name="plan_shift_kind", native_enum=False, create_constraint=True
            ),
            nullable=False,
        ),
        sa.Column("workouts", sa.Integer(), nullable=False),
        sa.Column("break_days", sa.Integer(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["program_id"],
            ["programs.id"],
            name=op.f("fk_plan_shifts_program_id_programs"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_plan_shifts_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_plan_shifts")),
    )
    op.create_index("ix_plan_shifts_program_id_date", "plan_shifts", ["program_id", "date"])
    with op.batch_alter_table("workout_sessions") as batch_op:
        batch_op.drop_constraint(
            op.f("fk_workout_sessions_version_id_program_versions"), type_="foreignkey"
        )
        batch_op.drop_column("version_id")
        batch_op.drop_constraint("workout_status", type_="check")
        batch_op.alter_column(
            "status", existing_type=sa.String(17), type_=sa.String(12), existing_nullable=True
        )
        batch_op.create_check_constraint("workout_status", _status_check(OLD_STATUSES))
        batch_op.add_column(sa.Column("warmup_done", sa.JSON(), nullable=False))
    op.drop_column("workout_sets", "counts")
    op.drop_index("ix_program_versions_program_id_first_day", table_name="program_versions")
    op.drop_table("program_versions")


# ---- The data ----


def _convert(connection: sa.Connection) -> None:
    people = {row.id: row for row in connection.execute(sa.select(users))}
    moved = {
        row.program_id: int(row.moved)
        for row in connection.execute(
            sa.select(shifts.c.program_id, sa.func.sum(shifts.c.workouts).label("moved")).group_by(
                shifts.c.program_id
            )
        )
    }
    columns = [column for column in programs.c if column.name != "former_definition"]
    for program in connection.execute(sa.select(*columns)).all():
        person = people[program.user_id]
        log = connection.execute(
            sa.select(sessions).where(sessions.c.program_id == program.id).order_by(sessions.c.date)
        ).all()
        _convert_program(
            connection,
            program,
            log,
            moved.get(program.id, 0),
            STAGE_NAMES.get(person.locale, STAGE_NAMES["en"]),
            person.timezone,
        )


def _convert_program(
    connection: sa.Connection,
    program: Any,
    log: Sequence[Any],
    moved: int,
    names: tuple[str, str],
    time_zone: str | None,
) -> None:
    definition = program.definition
    practice = program.kind == "practice"
    done_days = [row.date for row in log if row.status == "done"]
    pointer = max(0, len(done_days) + moved)
    phase = phase_start = 0
    if practice:
        document = _practice_document(definition, names)
        variants = [1]
        next_turn = 0
    else:
        phase, phase_start = _phase_at(definition, pointer)
        document = _program_document(definition, phase, names)
        variants = [len(workout["variants"]) for workout in document["workouts"]]
        # The same workout and variant as before comes next. A turn repeats after every
        # workout has gone through its variants, so it is moved on by whole rounds, far
        # enough for the workouts already done to come before it.
        index = pointer % len(variants)
        week = pointer // definition["workouts_per_week"]
        variant = week % len(definition["day_types"][index]["variants"])
        next_turn = len(variants) * (variant % variants[index]) + index
        rounds = len(variants) * _product(variants)
        while next_turn < len(done_days):
            next_turn += rounds
    if practice:
        next_turn = len(done_days)

    # The day after which the workouts of the current phase begin. A plan moved back in
    # its first phase counts from there too.
    in_phase = pointer - phase_start
    boundary: date | None = None
    if not practice and len(done_days) > in_phase:
        boundary = done_days[-(in_phase + 1)]

    last_day = None
    if program.status == "archived" and program.archived_at is not None:
        last_day = _local_date(program.archived_at, time_zone)
        if not any(row.date == last_day and not _is_skip(row.status) for row in log):
            last_day -= timedelta(days=1)

    current_id = uuid.uuid4()
    earlier_id = current_id
    first_day = program.start_date
    if boundary is not None:
        earlier_id = uuid.uuid4()
        first_day = max(boundary + timedelta(days=1), program.start_date)
        _add_version(
            connection,
            program,
            earlier_id,
            _program_document(definition, max(0, phase - 1), names),
            program.start_date,
            first_day - timedelta(days=1),
            program.created_at,
        )
    if last_day is not None:
        last_day = max(last_day, first_day - timedelta(days=1))
    _add_version(
        connection,
        program,
        current_id,
        document,
        first_day,
        last_day,
        # Later than the version before it, also when both begin on one day.
        program.created_at + timedelta(microseconds=1),
    )
    connection.execute(
        sa.update(programs).where(programs.c.id == program.id).values(former_definition=definition)
    )

    total = document.get("total_workouts")
    left = len(done_days)  # counted workouts from this one on
    counted = 0  # counted workouts of the current phase before this one
    for row in log:
        earlier = boundary is not None and row.date <= boundary
        number = row.sequence + 1 if earlier else counted % (total or MAX_WORKOUTS_TOTAL) + 1
        if practice:
            number = counted + 1
        sequence = next_turn - left
        planned = _planned(row, sequence, number, None if earlier else total, variants, practice)
        connection.execute(
            sa.update(sessions)
            .where(sessions.c.id == row.id)
            .values(
                version_id=earlier_id if earlier else current_id,
                sequence=sequence,
                planned={**planned, "stages": _planned_stages(row.planned, names)}
                | {"former": _former(row)},
                status=STATUSES.get(row.status),
            )
        )
        _add_warmup_sets(connection, row)
        if row.status == "done":
            left -= 1
            counted += not earlier


def _add_version(
    connection: sa.Connection,
    program: Any,
    version_id: uuid.UUID,
    document: dict[str, Any],
    first_day: date,
    last_day: date | None,
    created_at: datetime,
) -> None:
    connection.execute(
        sa.insert(versions).values(
            id=version_id,
            program_id=program.id,
            document=document,
            weekdays=program.weekdays,
            first_day=first_day,
            last_day=last_day,
            starts_over=True,
            created_at=created_at,
            updated_at=created_at,
        )
    )


def _is_skip(status: str | None) -> bool:
    return status is not None and status not in FINISHED


def _product(values: Sequence[int]) -> int:
    result = 1
    for value in values:
        result *= value
    return result


def _local_date(moment: datetime, time_zone: str | None) -> date:
    aware = moment if moment.tzinfo else moment.replace(tzinfo=UTC)
    return aware.astimezone(ZoneInfo(time_zone or "UTC")).date()


def _phase_at(definition: dict[str, Any], pointer: int) -> tuple[int, int]:
    """The phase of a workout and the number of workouts before that phase. The last
    phase went on after its last week."""
    per_week = definition["workouts_per_week"]
    start = 0
    phases = definition["phases"]
    for index, phase in enumerate(phases[:-1]):
        end = start + phase["weeks"] * per_week
        if pointer < end:
            return index, start
        start = end
    return len(phases) - 1, start


# The document. The same rules as in services/former_programs.py, which converts files.


def _program_document(
    definition: dict[str, Any], phase: int, names: tuple[str, str]
) -> dict[str, Any]:
    chosen = definition["phases"][phase]
    per_week = definition["workouts_per_week"]
    description = "\n".join(
        text for text in (definition.get("description"), chosen.get("note")) if text
    )
    return _filled(
        {
            "format": "lifebase.program",
            "version": 2,
            "name": definition["name"],
            "description": description[:500].strip(),
            "days_per_week": per_week,
            "total_workouts": min(chosen["weeks"] * per_week, MAX_WORKOUTS_TOTAL),
            "workouts": [
                {
                    "name": day_type["name"][:60].strip(),
                    "variants": [
                        {
                            "stages": _stages(
                                [
                                    _exercise(item, item["dose"])
                                    for item in [
                                        *day_type.get("warmup", []),
                                        *variant.get("warmup", []),
                                    ]
                                ],
                                [
                                    _exercise(item, item["loads"][phase])
                                    for item in variant["exercises"]
                                ],
                                names,
                            )
                        }
                        for variant in day_type["variants"][:MAX_VARIANTS]
                    ],
                }
                for day_type in definition["day_types"]
            ],
        }
    )


def _practice_document(definition: dict[str, Any], names: tuple[str, str]) -> dict[str, Any]:
    def checklist(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return _stages([], [_exercise(item, item["dose"]) for item in items], names)

    variants: list[dict[str, Any]] = [{"stages": checklist(definition["items"])}]
    if definition.get("short_items"):
        variants.append({"short": True, "stages": checklist(definition["short_items"])})
    return _filled(
        {
            "format": "lifebase.program",
            "version": 2,
            "name": definition["name"],
            "description": (definition.get("description") or "")[:500].strip(),
            "workouts": [{"name": definition["name"][:60].strip(), "variants": variants}],
        }
    )


def _filled(document: dict[str, Any]) -> dict[str, Any]:
    """Without the fields left empty, as every document is stored."""
    return {
        key: value
        for key, value in document.items()
        if value is not None and value is not False and value != ""
    }


def _stages(
    warmup: list[dict[str, Any]], main: list[dict[str, Any]], names: tuple[str, str]
) -> list[dict[str, Any]]:
    """The warmup and the main part; a long one goes on in a stage of its own."""

    def parts(items: list[dict[str, Any]], name: str, required: bool) -> list[dict[str, Any]]:
        chunks = [items[i : i + MAX_EXERCISES] for i in range(0, len(items), MAX_EXERCISES)]
        return [
            {"name": name if len(chunks) == 1 else f"{name} {number}"}
            | ({} if required else {"required": False})
            | {"exercises": chunk}
            for number, chunk in enumerate(chunks, 1)
        ]

    main_parts = parts(main, names[1], True)
    stages = [*parts(warmup, names[0], False)[: MAX_STAGES - len(main_parts)], *main_parts]
    if len(stages) == 1:
        del stages[0]["name"]
    return stages


def _exercise(item: dict[str, Any], dose: dict[str, Any]) -> dict[str, Any]:
    count = dose.get("sets") or 1
    entry = ({"count": count} if count > 1 else {}) | _set(dose)
    return _filled(
        {
            "name": item["name"],
            "hint": dose.get("note"),
            "description": item.get("tip"),
            "per_side": dose.get("per_side"),
            "rest_seconds": dose.get("rest_seconds") or None,
            "sets": [entry],
        }
    )


def _set(dose: dict[str, Any]) -> dict[str, Any]:
    """Repetitions win over a time next to them; a note alone means to failure."""
    entry: dict[str, Any] = {}
    if dose.get("reps_min"):
        entry["reps"] = dose["reps_min"]
        if (dose.get("reps_max") or 0) > dose["reps_min"]:
            entry["reps_max"] = dose["reps_max"]
    elif dose.get("duration_seconds"):
        entry["duration_seconds"] = dose["duration_seconds"]
    else:
        entry["to_failure"] = True
    if dose.get("weight_kg"):
        entry["weight_kg"] = dose["weight_kg"]
    return entry


# The log.


def _planned(
    row: Any, sequence: int, number: int, total: int | None, variants: list[int], practice: bool
) -> dict[str, Any]:
    """The plan a workout keeps, in the shape of WorkoutPlan, without its stages."""
    old = row.planned
    index, variant = old["day_type_index"], old["variant_index"]
    turns = variants[index] if index < len(variants) else variant + 1
    short = practice and variant == 1
    return {
        "sequence": sequence,
        "number": number,
        "total": total,
        "workout_index": index,
        "workout_name": old["day_type_name"],
        "variant_index": variant,
        "letter_index": variant if not practice and max(turns, variant + 1) > 1 else None,
        "short": short,
        "minutes": _minutes(old),
    }


def _planned_stages(old: dict[str, Any], names: tuple[str, str]) -> list[dict[str, Any]]:
    def exercise(item: dict[str, Any], dose: dict[str, Any]) -> dict[str, Any]:
        count = dose.get("sets") or 1
        return _exercise(item, {**dose, "sets": 1}) | {"sets": [_set(dose)] * count}

    main = [exercise(item, item["load"]) for item in old["exercises"]]
    if not old.get("warmup"):
        return [{"name": "", "required": True, "exercises": main}]
    warmup = [exercise(item, item["dose"]) for item in old["warmup"]]
    return [
        {"name": names[0], "required": False, "exercises": warmup},
        {"name": names[1], "required": True, "exercises": main},
    ]


def _minutes(old: dict[str, Any]) -> int:
    """About how long it takes, as in services/program_plan.py."""
    seconds = rest = 0
    doses = [item["dose"] for item in old.get("warmup", [])]
    for dose in [*doses, *(item["load"] for item in old["exercises"])]:
        rest = dose.get("rest_seconds") or 0
        reps = dose.get("reps_max") or dose.get("reps_min")
        once = reps * 3 if reps else dose.get("duration_seconds") or 40
        seconds += (dose.get("sets") or 1) * (once * (2 if dose.get("per_side") else 1) + rest)
    return max(1, round((seconds - rest) / 60))


def _former(row: Any) -> dict[str, Any]:
    old = row.planned
    kept = {
        key: old.get(key)
        for key in (
            "sequence",
            "week",
            "workout_in_week",
            "phase_index",
            "phase_name",
            "phase_note",
            "focus",
            "variant_name",
        )
    }
    if _is_skip(row.status):
        kept["reason"] = row.status
    return _filled(kept)


def _add_warmup_sets(connection: sa.Connection, row: Any) -> None:
    """The warmup had only a list of ticks; now every item is a set, before the others."""
    count = len(row.planned.get("warmup") or [])
    if not count or _is_skip(row.status):
        return
    # The other exercises move behind the warmup, through negative numbers: a pair of an
    # exercise and a set never repeats on the way.
    here = sets.c.session_id == row.id
    connection.execute(
        sa.update(sets).where(here).values(exercise_index=-(sets.c.exercise_index + count) - 1)
    )
    connection.execute(
        sa.update(sets).where(here).values(exercise_index=-sets.c.exercise_index - 1)
    )
    ticked = set(row.warmup_done or [])
    connection.execute(
        sa.insert(sets),
        [
            {
                "id": uuid.uuid4(),
                "session_id": row.id,
                "exercise_index": index,
                "set_index": 0,
                "counts": False,
                "done": index in ticked,
            }
            for index in range(count)
        ],
    )
