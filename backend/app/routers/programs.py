"""Workout programs: the active ones and the archive. Personal: only the owner sees them.

A member trains by any number of active programs (up to a limit), each on its own days
of the week, for example strength three days a week and sport-specific drills on two
other days.
"""

import uuid
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import Program, ProgramStatus
from app.routers.workouts import Today
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.programs import (
    ProgramDefinition,
    ProgramPage,
    ProgramResponse,
    ProgramRestore,
    ProgramStart,
    ProgramSummary,
    ScheduleUpdate,
)
from app.services.programs import (
    ActiveProgramLimitError,
    ProgramActiveError,
    ProgramArchivedError,
    ProgramLimitError,
    ScheduleMismatchError,
    archive_program,
    delete_program,
    get_program,
    list_programs,
    restore_program,
    start_program,
    update_schedule,
)
from app.services.workouts import completed_counts, position, upcoming

router = APIRouter(prefix="/programs", tags=["workouts"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No such program (code: program_not_found)"}
}
ARCHIVED: dict[int | str, dict[str, Any]] = {
    409: {
        "model": ErrorResponse,
        "description": "The program is in the archive (code: program_archived)",
    }
}
ACTIVE: dict[int | str, dict[str, Any]] = {
    409: {
        "model": ErrorResponse,
        "description": "The program is active; archive it first (code: program_active)",
    }
}
SCHEDULE_MISMATCH: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "The days of the week repeat or do not match the program's workouts "
        "per week (code: program_schedule_mismatch); an invalid program document "
        "(code: validation_error, details name the place)",
    }
}


def _program(
    program_id: uuid.UUID, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Program:
    """One of the signed-in member's programs; 404 for everyone else."""
    program = get_program(db, user, program_id)
    if program is None:
        raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    return program


OwnProgram = Annotated[Program, Depends(_program)]


def program_response(db: Session, program: Program, today: date) -> ProgramResponse:
    """A program with the member's position in it and the coming workouts."""
    completed = completed_counts(db, [program.id])[program.id]
    return ProgramResponse(
        id=program.id,
        status=program.status,
        definition=ProgramDefinition.model_validate(program.definition),
        weekdays=program.weekdays,
        start_date=program.start_date,
        archived_at=program.archived_at,
        created_at=program.created_at,
        updated_at=program.updated_at,
        position=position(program, completed),
        upcoming=upcoming(db, program, completed, today),
    )


@router.get("", response_model=ProgramPage, operation_id="list_programs")
def list_my_programs(
    user: CurrentUser,
    page: Pagination,
    _: Today,
    db: Annotated[Session, Depends(get_db)],
    status: Annotated[
        ProgramStatus | None, Query(description="Only active or only archived programs.")
    ] = None,
) -> ProgramPage:
    """The member's programs, newest first: `status=active` gives the programs the member
    trains by, `status=archived` the archive."""
    programs, total = list_programs(db, user, status=status, limit=page.limit, offset=page.offset)
    counts = completed_counts(db, [program.id for program in programs])
    db.commit()
    return ProgramPage(
        items=[
            ProgramSummary(
                id=program.id,
                name=str(program.definition.get("name", "")),
                status=program.status,
                weekdays=program.weekdays,
                start_date=program.start_date,
                archived_at=program.archived_at,
                created_at=program.created_at,
                position=position(program, counts[program.id]),
            )
            for program in programs
        ],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "",
    response_model=ProgramResponse,
    status_code=201,
    operation_id="start_program",
    responses={
        **SCHEDULE_MISMATCH,
        409: {
            "model": ErrorResponse,
            "description": "The member keeps the most programs allowed "
            "(code: program_limit_reached) or already trains by the most programs allowed "
            "at the same time (code: active_program_limit_reached)",
        },
    },
)
def start_my_program(
    body: ProgramStart,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    today: Today,
) -> ProgramResponse:
    """Start training by a program (uploaded, from the editor or a sample), next to the
    member's other active programs. To replace a program, archive the old one."""
    try:
        program = start_program(
            db,
            user,
            body.definition,
            body.weekdays,
            body.start_date or today,
            max_programs=settings.max_programs_per_user,
            max_active=settings.max_active_programs_per_user,
        )
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except ProgramLimitError:
        raise ApiError(409, ErrorCode.PROGRAM_LIMIT_REACHED) from None
    except ActiveProgramLimitError:
        raise ApiError(409, ErrorCode.ACTIVE_PROGRAM_LIMIT_REACHED) from None
    db.commit()
    return program_response(db, program, today)


@router.get(
    "/{program_id}",
    response_model=ProgramResponse,
    operation_id="get_program",
    responses=NOT_FOUND,
)
def get_one_program(
    program: OwnProgram, today: Today, db: Annotated[Session, Depends(get_db)]
) -> ProgramResponse:
    """One of the member's programs, active or archived. Saving `definition` as a file
    gives the program's JSON file (format: docs/program-format.md)."""
    response = program_response(db, program, today)
    db.commit()
    return response


@router.patch(
    "/{program_id}",
    response_model=ProgramResponse,
    operation_id="update_program_schedule",
    responses={**NOT_FOUND, **ARCHIVED, **SCHEDULE_MISMATCH},
)
def update_my_schedule(
    body: ScheduleUpdate,
    program: OwnProgram,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> ProgramResponse:
    """Change the days of the week or the start date of an active program."""
    try:
        update_schedule(program, weekdays=body.weekdays, start_date=body.start_date)
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except ProgramArchivedError:
        raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED) from None
    db.commit()
    return program_response(db, program, today)


@router.post(
    "/{program_id}/archive",
    response_model=ProgramResponse,
    operation_id="archive_program",
    responses={**NOT_FOUND, **ARCHIVED},
)
def archive_my_program(
    program: OwnProgram, today: Today, db: Annotated[Session, Depends(get_db)]
) -> ProgramResponse:
    """Stop training by the program; it goes to the archive with its statistics."""
    try:
        archive_program(program)
    except ProgramArchivedError:
        raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED) from None
    db.commit()
    return program_response(db, program, today)


@router.post(
    "/{program_id}/restore",
    response_model=ProgramResponse,
    operation_id="restore_program",
    responses={
        **NOT_FOUND,
        **SCHEDULE_MISMATCH,
        409: {
            "model": ErrorResponse,
            "description": "The program is already active (code: program_active), or the "
            "member already trains by the most programs allowed at the same time "
            "(code: active_program_limit_reached)",
        },
    },
)
def restore_my_program(
    body: ProgramRestore,
    program: OwnProgram,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
    today: Today,
) -> ProgramResponse:
    """Bring an archived program back to the active ones, on the same or other days.
    To go through it again from the first week, start its `definition` as a new program."""
    try:
        restore_program(
            db,
            user,
            program,
            weekdays=body.weekdays,
            start_date=body.start_date,
            max_active=settings.max_active_programs_per_user,
        )
    except ProgramActiveError:
        raise ApiError(409, ErrorCode.PROGRAM_ACTIVE) from None
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except ActiveProgramLimitError:
        raise ApiError(409, ErrorCode.ACTIVE_PROGRAM_LIMIT_REACHED) from None
    db.commit()
    return program_response(db, program, today)


@router.delete(
    "/{program_id}",
    status_code=204,
    operation_id="delete_program",
    responses={**NOT_FOUND, **ACTIVE},
)
def delete_my_program(program: OwnProgram, db: Annotated[Session, Depends(get_db)]) -> Response:
    """Delete an archived program for good, with its statistics. Clients ask for
    confirmation first; an active program has to be archived before."""
    try:
        delete_program(db, program)
    except ProgramActiveError:
        raise ApiError(409, ErrorCode.PROGRAM_ACTIVE) from None
    db.commit()
    return Response(status_code=204)
