"""Workout programs: start, reschedule, archive, list. Functions do not commit.

A member trains by any number of active programs (up to a limit), each on its own days
of the week. Every query filters by the member: a program is reachable only by its owner.
"""

import uuid
from collections.abc import Sequence
from datetime import date

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.models import Program, ProgramStatus, User
from app.models.common import utc_now
from app.schemas.programs import ProgramDefinition


class ProgramLimitError(Exception):
    """The member keeps the most programs allowed (active and archived together)."""


class ActiveProgramLimitError(Exception):
    """The member already trains by the most programs allowed at the same time."""


class ProgramArchivedError(Exception):
    """The program is in the archive."""


class ProgramActiveError(Exception):
    """The program is active; archive it first."""


class ScheduleMismatchError(Exception):
    """The days of the week do not match the program's workouts per week."""


def _checked_weekdays(weekdays: Sequence[int], workouts_per_week: int) -> list[int]:
    days = sorted(set(weekdays))
    if len(days) != len(weekdays) or len(days) != workouts_per_week:
        raise ScheduleMismatchError
    return days


def _count(session: Session, user: User, *where: ColumnElement[bool]) -> int:
    query = select(func.count()).select_from(Program).where(Program.user_id == user.id, *where)
    return session.scalar(query) or 0


def get_program(session: Session, user: User, program_id: uuid.UUID) -> Program | None:
    """One of the member's programs; None for another member's or a missing one."""
    return session.scalars(
        select(Program).where(Program.id == program_id, Program.user_id == user.id)
    ).one_or_none()


def start_program(
    session: Session,
    user: User,
    definition: ProgramDefinition,
    weekdays: Sequence[int],
    start_date: date,
    *,
    max_programs: int,
    max_active: int,
) -> Program:
    """Start training by a program, next to the member's other active programs."""
    days = _checked_weekdays(weekdays, definition.workouts_per_week)
    if _count(session, user) >= max_programs:
        raise ProgramLimitError
    if _count(session, user, Program.status == ProgramStatus.ACTIVE) >= max_active:
        raise ActiveProgramLimitError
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
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramArchivedError
    if weekdays is not None:
        per_week = ProgramDefinition.model_validate(program.definition).workouts_per_week
        program.weekdays = _checked_weekdays(weekdays, per_week)
    if start_date is not None:
        program.start_date = start_date
    program.updated_at = utc_now()


def archive_program(program: Program) -> None:
    """The member stops training by the program; it stays with its statistics."""
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramArchivedError
    program.status = ProgramStatus.ARCHIVED
    program.archived_at = utc_now()
    program.updated_at = program.archived_at


def restore_program(
    session: Session,
    user: User,
    program: Program,
    *,
    weekdays: Sequence[int] | None,
    start_date: date | None,
    max_active: int,
) -> None:
    """Bring an archived program back to the active ones, optionally on other days."""
    if program.status != ProgramStatus.ARCHIVED:
        raise ProgramActiveError
    days = program.weekdays
    if weekdays is not None:
        per_week = ProgramDefinition.model_validate(program.definition).workouts_per_week
        days = _checked_weekdays(weekdays, per_week)
    if _count(session, user, Program.status == ProgramStatus.ACTIVE) >= max_active:
        raise ActiveProgramLimitError
    program.weekdays = days
    if start_date is not None:
        program.start_date = start_date
    program.status = ProgramStatus.ACTIVE
    program.archived_at = None
    program.updated_at = utc_now()


def delete_program(session: Session, program: Program) -> None:
    """Delete an archived program for good. Its logged workouts will go with it."""
    if program.status != ProgramStatus.ARCHIVED:
        raise ProgramActiveError
    session.delete(program)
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
