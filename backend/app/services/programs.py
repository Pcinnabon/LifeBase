"""Programs: start, change, archive, restore, list. Functions do not commit.

A member trains by any number of active programs (up to a limit), each on its own days
of the week. Every query filters by the member: a program is reachable only by its owner.

A program's document and days live in versions (`models/program.py`). A change is in
force from today or a later day: the version before it ends the day before, and past days
stay as they were planned. A change made on the day the current version began, before any
workout, corrects that version instead of adding one.
"""

import uuid
from collections.abc import Sequence
from datetime import date, timedelta

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session, undefer

from app.models import Program, ProgramStatus, ProgramVersion, User, WorkoutSession
from app.models.common import utc_now
from app.schemas.program_document import ProgramDocument


class ProgramLimitError(Exception):
    """The member keeps the most programs allowed (active and archived together)."""


class ActiveProgramLimitError(Exception):
    """The member already trains by the most programs allowed at the same time."""


class ProgramArchivedError(Exception):
    """The program is in the archive."""


class ProgramActiveError(Exception):
    """The program is active; archive it first."""


class ScheduleMismatchError(Exception):
    """The days of the week repeat."""


class StartDateError(Exception):
    """A program with workouts cannot change before today."""


def _checked_weekdays(weekdays: Sequence[int]) -> list[int]:
    days = sorted(set(weekdays))
    if len(days) != len(weekdays):
        raise ScheduleMismatchError
    return days


def _count(session: Session, user: User, *where: ColumnElement[bool]) -> int:
    query = select(func.count()).select_from(Program).where(Program.user_id == user.id, *where)
    return session.scalar(query) or 0


def _check_active_limit(session: Session, user: User, max_active: int) -> None:
    if _count(session, user, Program.status == ProgramStatus.ACTIVE) >= max_active:
        raise ActiveProgramLimitError


def get_program(session: Session, user: User, program_id: uuid.UUID) -> Program | None:
    """One of the member's programs; None for another member's or a missing one."""
    return session.scalars(
        select(Program).where(Program.id == program_id, Program.user_id == user.id)
    ).one_or_none()


def document_of(version: ProgramVersion) -> ProgramDocument:
    return ProgramDocument.stored(version.document)


def load_documents(session: Session, programs: Sequence[Program]) -> None:
    """Reads the current documents of several programs in one query, instead of one query
    for each when they are first used."""
    ids = [program.current.id for program in programs]
    if ids:
        session.scalars(
            select(ProgramVersion)
            .where(ProgramVersion.id.in_(ids))
            .options(undefer(ProgramVersion.document))
            .execution_options(populate_existing=True)
        ).all()


def start_program(
    session: Session,
    user: User,
    document: ProgramDocument,
    weekdays: Sequence[int],
    start_date: date,
    *,
    max_programs: int,
    max_active: int,
) -> Program:
    """Start training by a program, next to the member's others."""
    days = _checked_weekdays(weekdays)
    if _count(session, user) >= max_programs:
        raise ProgramLimitError
    _check_active_limit(session, user, max_active)
    program = Program(user_id=user.id, status=ProgramStatus.ACTIVE)
    program.versions.append(
        ProgramVersion(
            document=document.compact(), weekdays=days, first_day=start_date, starts_over=True
        )
    )
    session.add(program)
    session.flush()
    return program


def change_program(
    session: Session,
    program: Program,
    today: date,
    *,
    document: ProgramDocument | None = None,
    weekdays: Sequence[int] | None = None,
    start_date: date | None = None,
    starts_over: bool = False,
) -> None:
    """Changes an active program from today, or from `start_date`; days between now and a
    later start are free. A start before today is possible only while the program has no
    workouts: then it is simply the day the program began."""
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramArchivedError
    current = program.current
    days = current.weekdays if weekdays is None else _checked_weekdays(weekdays)
    new_document = current.document if document is None else document.compact()
    if start_date in (program.start_date, current.first_day):
        start_date = None
    program.updated_at = utc_now()

    if start_date is not None and not _has_log(session, program):
        # Not used yet: it begins on the given day, as if it had been started so.
        for version in program.versions[:-1]:
            session.delete(version)
        program.versions[:] = [current]
        current.first_day = start_date
    elif start_date is not None and start_date < today:
        raise StartDateError
    elif _is_new(session, current, today):
        if start_date is not None:
            current.first_day = start_date
    elif (
        start_date is None
        and not starts_over
        and days == current.weekdays
        and new_document == current.document
    ):
        return
    else:
        _add_version(
            program,
            today,
            document=new_document,
            weekdays=days,
            first_day=start_date or today,
            starts_over=starts_over,
        )
        session.flush()
        return
    current.document = new_document
    current.weekdays = days
    current.starts_over = current.starts_over or starts_over
    session.flush()


def _add_version(
    program: Program,
    today: date,
    *,
    document: dict[str, object],
    weekdays: list[int],
    first_day: date,
    starts_over: bool,
) -> None:
    """The version before it ends yesterday, also when the new one begins later."""
    previous = program.current
    yesterday = today - timedelta(days=1)
    if previous.last_day is None or previous.last_day > yesterday:
        previous.last_day = yesterday
    program.versions.append(
        ProgramVersion(
            document=document, weekdays=weekdays, first_day=first_day, starts_over=starts_over
        )
    )


def _has_log(session: Session, program: Program) -> bool:
    """Whether anything was logged for the program: a workout or a missed day."""
    return bool(
        session.scalar(
            select(func.count())
            .select_from(WorkoutSession)
            .where(WorkoutSession.program_id == program.id)
        )
    )


def _is_new(session: Session, version: ProgramVersion, today: date) -> bool:
    """The version began today or begins later, and nothing was logged by it."""
    return version.first_day >= today and not session.scalar(
        select(func.count())
        .select_from(WorkoutSession)
        .where(WorkoutSession.version_id == version.id)
    )


def keep_program(program: Program, today: date) -> None:
    """After a break the member keeps the program as it is: the offer to make it easier
    does not come back until the next break."""
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramArchivedError
    program.break_kept_on = today
    program.updated_at = utc_now()


def archive_program(session: Session, program: Program, today: date) -> None:
    """The member stops training by the program; it stays with its statistics. Today is
    its last day if there was a workout, otherwise yesterday: the day a program goes to
    the archive is never a missed one."""
    if program.status != ProgramStatus.ACTIVE:
        raise ProgramArchivedError
    program.status = ProgramStatus.ARCHIVED
    program.archived_at = utc_now()
    program.updated_at = program.archived_at
    trained = session.scalar(
        select(func.count())
        .select_from(WorkoutSession)
        .where(WorkoutSession.program_id == program.id, WorkoutSession.date == today)
    )
    program.current.last_day = today if trained else today - timedelta(days=1)


def restore_program(
    session: Session,
    user: User,
    program: Program,
    today: date,
    *,
    weekdays: Sequence[int] | None,
    start_date: date | None,
    starts_over: bool,
    max_active: int,
) -> None:
    """Bring an archived program back to the active ones, from today or a later day and
    optionally on other days of the week. The days in the archive are free."""
    if program.status != ProgramStatus.ARCHIVED:
        raise ProgramActiveError
    current = program.current
    days = current.weekdays if weekdays is None else _checked_weekdays(weekdays)
    _check_active_limit(session, user, max_active)
    first_day = max(start_date or today, today)
    _add_version(
        program,
        today,
        document=current.document,
        weekdays=days,
        first_day=first_day,
        starts_over=starts_over,
    )
    program.status = ProgramStatus.ACTIVE
    program.archived_at = None
    program.updated_at = utc_now()
    session.flush()


def delete_program(session: Session, program: Program) -> None:
    """Delete an archived program for good. Its logged workouts go with it."""
    if program.status != ProgramStatus.ARCHIVED:
        raise ProgramActiveError
    session.delete(program)
    session.flush()


def list_programs(
    session: Session, user: User, *, status: ProgramStatus | None, limit: int | None, offset: int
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


def active_programs(session: Session, user: User) -> list[Program]:
    """The programs the member trains by, in the order they were started."""
    return list(
        session.scalars(
            select(Program)
            .where(Program.user_id == user.id, Program.status == ProgramStatus.ACTIVE)
            .order_by(Program.created_at)
        ).all()
    )
