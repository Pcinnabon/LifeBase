"""Workout programs and practices: start, reschedule, archive, list. Functions do not
commit.

A member trains by any number of active programs and does any number of practices (up to
a limit of each kind), each on its own days of the week. Every query filters by the
member: a program is reachable only by its owner.
"""

import uuid
from collections.abc import Sequence
from datetime import date

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.models import Program, ProgramKind, ProgramStatus, User
from app.models.common import utc_now
from app.schemas.programs import PracticeDefinition, ProgramDefinition, kind_of


class ProgramLimitError(Exception):
    """The member keeps the most programs allowed (active and archived together)."""


class ActiveProgramLimitError(Exception):
    """The member already trains by the most programs (or does the most practices)
    allowed at the same time."""


class ProgramArchivedError(Exception):
    """The program is in the archive."""


class ProgramActiveError(Exception):
    """The program is active; archive it first."""


class ProgramKindMismatchError(Exception):
    """A program's document cannot become a practice's, or the other way round."""


class ScheduleMismatchError(Exception):
    """The days of the week repeat or do not match the program's workouts per week."""


def _checked_weekdays(weekdays: Sequence[int], workouts_per_week: int | None) -> list[int]:
    """Sorted days; a program needs as many as its workouts per week (None: any)."""
    days = sorted(set(weekdays))
    if len(days) != len(weekdays) or (
        workouts_per_week is not None and len(days) != workouts_per_week
    ):
        raise ScheduleMismatchError
    return days


def _per_week(program: Program) -> int | None:
    """A program's workouts per week; None for a practice, which takes any days."""
    if program.kind == ProgramKind.PRACTICE:
        return None
    return ProgramDefinition.model_validate(program.definition).workouts_per_week


def _active_of_kind(session: Session, user: User, kind: ProgramKind) -> int:
    return _count(session, user, Program.status == ProgramStatus.ACTIVE, Program.kind == kind)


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
    definition: ProgramDefinition | PracticeDefinition,
    weekdays: Sequence[int],
    start_date: date,
    *,
    max_programs: int,
    max_active: int,
) -> Program:
    """Start training by a program, or doing a practice, next to the member's others.
    `max_active` limits the active ones of the same kind."""
    kind = kind_of(definition)
    per_week = definition.workouts_per_week if isinstance(definition, ProgramDefinition) else None
    days = _checked_weekdays(weekdays, per_week)
    if _count(session, user) >= max_programs:
        raise ProgramLimitError
    if _active_of_kind(session, user, kind) >= max_active:
        raise ActiveProgramLimitError
    program = Program(
        user_id=user.id,
        kind=kind,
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
        program.weekdays = _checked_weekdays(weekdays, _per_week(program))
    if start_date is not None:
        program.start_date = start_date
    program.updated_at = utc_now()


def replace_definition(
    program: Program,
    definition: ProgramDefinition | PracticeDefinition,
    *,
    weekdays: Sequence[int] | None,
) -> None:
    """Edit an active program or practice in place. Logged workouts keep their own copy
    of what was planned, so only the coming ones follow the new document; the plan
    pointer (the counted workouts) stays. A program whose workouts per week change needs
    new days in the same change."""
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramArchivedError
    if kind_of(definition) != program.kind:
        raise ProgramKindMismatchError
    per_week = definition.workouts_per_week if isinstance(definition, ProgramDefinition) else None
    days = _checked_weekdays(program.weekdays if weekdays is None else weekdays, per_week)
    program.definition = definition.model_dump(mode="json")
    program.weekdays = days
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
    """Bring an archived program back to the active ones, optionally on other days.
    `max_active` limits the active ones of the program's kind."""
    if program.status != ProgramStatus.ARCHIVED:
        raise ProgramActiveError
    days = program.weekdays
    if weekdays is not None:
        days = _checked_weekdays(weekdays, _per_week(program))
    if _active_of_kind(session, user, program.kind) >= max_active:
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
    kind: ProgramKind | None = None,
    limit: int,
    offset: int,
) -> tuple[list[Program], int]:
    """The member's programs and practices, newest first, optionally of one kind."""
    where = [Program.user_id == user.id]
    if status is not None:
        where.append(Program.status == status)
    if kind is not None:
        where.append(Program.kind == kind)
    total = session.scalar(select(func.count()).select_from(Program).where(*where)) or 0
    programs = session.scalars(
        select(Program)
        .where(*where)
        .order_by(Program.created_at.desc(), Program.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return list(programs), total
