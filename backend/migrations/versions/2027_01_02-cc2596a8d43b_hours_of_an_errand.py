"""hours of an errand

An errand may last until a time and may only take up its hours, as work does. The working
hours of the plan go: whoever had changed them gets the errand "Work" instead, and the items
of the plan that were work become such errands.

Revision ID: cc2596a8d43b
Revises: e814a31b53ed
Create Date: 2027-01-02 16:12:40.118204

"""

import uuid
from collections.abc import Sequence
from datetime import UTC, date, datetime, time, timedelta, tzinfo
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "cc2596a8d43b"
down_revision: str | Sequence[str] | None = "e814a31b53ed"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

Row = sa.RowMapping
MIDNIGHT = 24 * 60
# What the plan had for everybody: only other hours are the member's own.
USUAL_WORK = (10 * 60, 19 * 60, [1, 2, 3, 4, 5])
# "Work" in Russian, as the other migrations write it.
TITLES = {"ru": "\u0420\u0430\u0431\u043e\u0442\u0430"}
TITLE = "Work"
WEEKDAYS = ("MO", "TU", "WE", "TH", "FR", "SA", "SU")

users = sa.table(
    "users",
    sa.column("id", sa.Uuid),
    sa.column("locale", sa.String),
    sa.column("timezone", sa.String),
)
user_sections = sa.table(
    "user_sections",
    sa.column("user_id", sa.Uuid),
    sa.column("section", sa.String),
    sa.column("created_at", sa.DateTime(timezone=True)),
)
user_section_setups = sa.table(
    "user_section_setups",
    sa.column("user_id", sa.Uuid),
    sa.column("section", sa.String),
    sa.column("completed_at", sa.DateTime(timezone=True)),
)
plan_settings = sa.table(
    "plan_settings",
    sa.column("user_id", sa.Uuid),
    sa.column("work_start", sa.Integer),
    sa.column("work_end", sa.Integer),
    sa.column("work_days", sa.JSON),
)
plan_items = sa.table(
    "plan_items",
    sa.column("source_section", sa.String),
    sa.column("source_ref", sa.String),
    sa.column("kind", sa.String),
    sa.column("status", sa.String),
    sa.column("duration_min", sa.Integer),
)
errands = sa.table(
    "errands",
    sa.column("id", sa.Uuid),
    sa.column("owner_user_id", sa.Uuid),
    sa.column("accepted", sa.Boolean),
    sa.column("title", sa.String),
    sa.column("notes", sa.String),
    sa.column("importance", sa.String),
    sa.column("status", sa.String),
    sa.column("on_date", sa.Date),
    sa.column("at", sa.DateTime(timezone=True)),
    sa.column("deadline", sa.Boolean),
    sa.column("duration_min", sa.Integer),
    sa.column("busy", sa.Boolean),
    sa.column("series_id", sa.Uuid),
    sa.column("occurs_on", sa.Date),
    sa.column("origin", sa.String),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
series = sa.table(
    "errand_series",
    sa.column("id", sa.Uuid),
    sa.column("owner_user_id", sa.Uuid),
    sa.column("rrule", sa.String),
    sa.column("starts_on", sa.Date),
    sa.column("content", sa.JSON),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
templates = sa.table("errand_templates", sa.column("id", sa.Uuid), sa.column("content", sa.JSON))


def upgrade() -> None:
    with op.batch_alter_table("errands", schema=None) as batch_op:
        batch_op.add_column(sa.Column("duration_min", sa.Integer(), nullable=True))
        batch_op.add_column(
            sa.Column("busy", sa.Boolean(), server_default=sa.text("0"), nullable=False)
        )
        batch_op.create_check_constraint("errand_duration_range", "duration_min BETWEEN 1 AND 1440")
    connection = op.get_bind()
    now = datetime.now(UTC)
    _keep_work_items(connection)
    for row in (
        connection.execute(
            sa.select(plan_settings, users.c.locale, users.c.timezone).join_from(
                plan_settings, users, users.c.id == plan_settings.c.user_id
            )
        )
        .mappings()
        .all()
    ):
        if row["work_days"] and _hours(row) != USUAL_WORK:
            _add_work(connection, row, now)


def _hours(row: Row) -> tuple[int, int, list[int]]:
    return row["work_start"], row["work_end"], sorted(row["work_days"])


def _clock(minutes: int) -> str:
    """Midnight at the end of a day is 00:00."""
    minutes %= MIDNIGHT
    return f"{minutes // 60:02}:{minutes % 60:02}"


def _zone(name: str | None) -> tzinfo:
    if name is None:
        return UTC
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return UTC


def _keep_work_items(connection: sa.Connection) -> None:
    """The plan had items of the kind "work", which it did not ask about. They are errands."""
    for row in connection.execute(
        sa.select(plan_items.c.source_ref, plan_items.c.duration_min).where(
            plan_items.c.source_section == "personal",
            plan_items.c.kind == "work",
            plan_items.c.status == "planned",
        )
    ).all():
        errand_id = uuid.UUID(row.source_ref.removeprefix("errand:"))
        found = connection.execute(
            sa.select(errands.c.series_id).where(
                errands.c.id == errand_id,
                errands.c.status == "open",
                errands.c.at.is_not(None),
                errands.c.deadline.is_(False),
            )
        ).one_or_none()
        if found is None:
            continue
        connection.execute(
            errands.update()
            .where(errands.c.id == errand_id)
            .values(busy=True, duration_min=row.duration_min)
        )
        if found.series_id is not None:
            _keep_work_series(connection, found.series_id, row.duration_min)


def _keep_work_series(connection: sa.Connection, series_id: uuid.UUID, minutes: int) -> None:
    content: dict[str, Any] = connection.execute(
        sa.select(series.c.content).where(series.c.id == series_id)
    ).scalar_one()
    if "time" not in content or content.get("deadline"):
        return
    hours, rest = content["time"].split(":")
    end = min(int(hours) * 60 + int(rest) + minutes, MIDNIGHT)
    connection.execute(
        series.update()
        .where(series.c.id == series_id)
        .values(content={**content, "end": _clock(end), "busy": True})
    )


def _add_work(connection: sa.Connection, row: Row, now: datetime) -> None:
    start, end, days = _hours(row)
    user_id = row["user_id"]
    title = TITLES.get(row["locale"], TITLE)
    known = connection.execute(
        sa.select(errands.c.title).where(
            errands.c.owner_user_id == user_id,
            errands.c.status == "open",
            errands.c.series_id.is_not(None),
        )
    ).scalars()
    if any(one.strip().casefold() == title.casefold() for one in known):
        # They have written it down themselves.
        return
    zone = _zone(row["timezone"])
    day: date = now.astimezone(zone).date()
    while day.isoweekday() not in days:
        day += timedelta(days=1)
    at = datetime.combine(day, time(start // 60, start % 60), tzinfo=zone).astimezone(UTC)
    stamps = {"created_at": now, "updated_at": now}
    series_id = uuid.uuid4()
    connection.execute(
        series.insert().values(
            id=series_id,
            owner_user_id=user_id,
            rrule="FREQ=WEEKLY;BYDAY=" + ",".join(WEEKDAYS[one - 1] for one in days),
            starts_on=day,
            content={"title": title, "time": _clock(start), "end": _clock(end), "busy": True},
            **stamps,
        )
    )
    connection.execute(
        errands.insert().values(
            id=uuid.uuid4(),
            owner_user_id=user_id,
            accepted=False,
            title=title,
            notes="",
            importance="normal",
            status="open",
            on_date=day,
            at=at,
            deadline=False,
            duration_min=end - start,
            busy=True,
            series_id=series_id,
            occurs_on=day,
            origin="user",
            **stamps,
        )
    )
    # The errand is in the plan only while its section is on.
    for table, stamp in ((user_sections, "created_at"), (user_section_setups, "completed_at")):
        is_there = connection.execute(
            sa.select(table.c.section).where(
                table.c.user_id == user_id, table.c.section == "personal"
            )
        ).first()
        if is_there is None:
            connection.execute(
                table.insert().values(user_id=user_id, section="personal", **{stamp: now})
            )


def downgrade() -> None:
    connection = op.get_bind()
    for table in (series, templates):
        for row in connection.execute(sa.select(table.c.id, table.c.content)).all():
            content = {
                name: value for name, value in row.content.items() if name not in {"end", "busy"}
            }
            if content != row.content:
                connection.execute(
                    table.update().where(table.c.id == row.id).values(content=content)
                )
    with op.batch_alter_table("errands", schema=None) as batch_op:
        batch_op.drop_constraint("errand_duration_range", type_="check")
        batch_op.drop_column("busy")
        batch_op.drop_column("duration_min")
