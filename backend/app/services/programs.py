"""Workout programs: start, reschedule, stop, the archive. Functions do not commit.

Every query filters by the member: a program is reachable only by its owner.
"""

import uuid
from collections.abc import Sequence
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Program, ProgramStatus, User
from app.models.common import utc_now
from app.schemas.programs import ProgramDefinition


class ProgramNotFoundError(Exception):
    pass


class ProgramLimitError(Exception):
    """The member keeps the most programs allowed (active and archived together)."""


class ScheduleMismatchError(Exception):
    """The days of the week do not match the program's workouts per week."""


def _checked_weekdays(weekdays: Sequence[int], workouts_per_week: int) -> list[int]:
    days = sorted(set(weekdays))
    if len(days) != len(weekdays) or len(days) != workouts_per_week:
        raise ScheduleMismatchError
    return days


def get_active(session: Session, user: User) -> Program | None:
    return session.scalars(
        select(Program).where(Program.user_id == user.id, Program.status == ProgramStatus.ACTIVE)
    ).one_or_none()


def get_program(session: Session, user: User, program_id: uuid.UUID) -> Program | None:
    """One of the member's programs; None for another member's or a missing one."""
    return session.scalars(
        select(Program).where(Program.id == program_id, Program.user_id == user.id)
    ).one_or_none()


def _archive(program: Program) -> None:
    program.status = ProgramStatus.ARCHIVED
    program.archived_at = utc_now()


def start_program(
    session: Session,
    user: User,
    definition: ProgramDefinition,
    weekdays: Sequence[int],
    start_date: date,
    *,
    max_programs: int,
) -> Program:
    """Make this the member's active program; the current one goes to the archive."""
    days = _checked_weekdays(weekdays, definition.workouts_per_week)
    count = session.scalar(select(func.count()).where(Program.user_id == user.id)) or 0
    if count >= max_programs:
        raise ProgramLimitError
    current = get_active(session, user)
    if current is not None:
        _archive(current)
        # Before the insert: the database allows one active program per member.
        session.flush()
    program = Program(
        user_id=user.id,
        status=ProgramStatus.ACTIVE,
        definition=definition.model_dump(mode="json"),
        weekdays=days,
        start_date=start_date,
    )
    session.add(program)
    session.flush()
    return program


def update_schedule(
    program: Program, *, weekdays: Sequence[int] | None, start_date: date | None
) -> None:
    if weekdays is not None:
        per_week = ProgramDefinition.model_validate(program.definition).workouts_per_week
        program.weekdays = _checked_weekdays(weekdays, per_week)
    if start_date is not None:
        program.start_date = start_date
    program.updated_at = utc_now()


def stop_program(session: Session, user: User) -> None:
    """The member trains by no program; the active one goes to the archive."""
    current = get_active(session, user)
    if current is None:
        raise ProgramNotFoundError
    _archive(current)
    session.flush()


def list_programs(
    session: Session,
    user: User,
    *,
    status: ProgramStatus | None,
    limit: int,
    offset: int,
) -> tuple[list[Program], int]:
    """The member's programs, newest first."""
    where = [Program.user_id == user.id]
    if status is not None:
        where.append(Program.status == status)
    total = session.scalar(select(func.count()).select_from(Program).where(*where)) or 0
    programs = session.scalars(
        select(Program)
        .where(*where)
        .order_by(Program.created_at.desc(), Program.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return list(programs), total
