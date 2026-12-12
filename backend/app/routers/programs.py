"""Workout programs: the active one and the archive. Personal: only the owner sees them."""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import Program, ProgramStatus
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.programs import (
    ProgramPage,
    ProgramResponse,
    ProgramStart,
    ProgramSummary,
    ScheduleUpdate,
)
from app.services.local_dates import user_today
from app.services.programs import (
    ProgramLimitError,
    ProgramNotFoundError,
    ScheduleMismatchError,
    get_active,
    get_program,
    list_programs,
    start_program,
    stop_program,
    update_schedule,
)

router = APIRouter(tags=["workouts"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No such program (code: program_not_found)"}
}
SCHEDULE_MISMATCH: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "The days of the week repeat or do not match the program's workouts "
        "per week (code: program_schedule_mismatch); an invalid program document "
        "(code: validation_error, details name the place)",
    }
}


def _active(user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> Program:
    program = get_active(db, user)
    if program is None:
        raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    return program


ActiveProgram = Annotated[Program, Depends(_active)]


@router.get(
    "/program",
    response_model=ProgramResponse,
    operation_id="get_active_program",
    responses=NOT_FOUND,
)
def get_my_program(program: ActiveProgram) -> Program:
    """The program the member trains by. Saving `definition` as a file gives the
    program's JSON file (format: docs/program-format.md)."""
    return program


@router.post(
    "/program",
    response_model=ProgramResponse,
    status_code=201,
    operation_id="start_program",
    responses={
        **SCHEDULE_MISMATCH,
        409: {
            "model": ErrorResponse,
            "description": "The member keeps the most programs allowed "
            "(code: program_limit_reached); another change came at the same moment "
            "(code: conflict)",
        },
    },
)
def start_my_program(
    body: ProgramStart,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> Program:
    """Start training by a program (uploaded, from the editor or a sample). The current
    program, if any, goes to the archive with its statistics."""
    try:
        program = start_program(
            db,
            user,
            body.definition,
            body.weekdays,
            body.start_date or user_today(user),
            max_programs=settings.max_programs_per_user,
        )
        db.commit()
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except ProgramLimitError:
        raise ApiError(409, ErrorCode.PROGRAM_LIMIT_REACHED) from None
    except IntegrityError:
        # Two programs started at the same moment: the database keeps one active.
        db.rollback()
        raise ApiError(409, ErrorCode.CONFLICT) from None
    return program


@router.patch(
    "/program",
    response_model=ProgramResponse,
    operation_id="update_program_schedule",
    responses={**NOT_FOUND, **SCHEDULE_MISMATCH},
)
def update_my_schedule(
    body: ScheduleUpdate, program: ActiveProgram, db: Annotated[Session, Depends(get_db)]
) -> Program:
    """Change the days of the week or the start date of the active program."""
    try:
        update_schedule(program, weekdays=body.weekdays, start_date=body.start_date)
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    db.commit()
    return program


@router.delete("/program", status_code=204, operation_id="stop_program", responses=NOT_FOUND)
def stop_my_program(user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> Response:
    """Train by no program for now; the active one goes to the archive."""
    try:
        stop_program(db, user)
    except ProgramNotFoundError:
        raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND) from None
    db.commit()
    return Response(status_code=204)


@router.get("/programs", response_model=ProgramPage, operation_id="list_programs")
def list_my_programs(
    user: CurrentUser,
    page: Pagination,
    db: Annotated[Session, Depends(get_db)],
    status: Annotated[
        ProgramStatus | None, Query(description="Only active or only archived programs.")
    ] = None,
) -> ProgramPage:
    """The member's programs, newest first: the active one and the archive."""
    programs, total = list_programs(db, user, status=status, limit=page.limit, offset=page.offset)
    return ProgramPage(
        items=[
            ProgramSummary(
                id=program.id,
                name=str(program.definition.get("name", "")),
                status=program.status,
                start_date=program.start_date,
                archived_at=program.archived_at,
                created_at=program.created_at,
            )
            for program in programs
        ],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.get(
    "/programs/{program_id}",
    response_model=ProgramResponse,
    operation_id="get_program",
    responses=NOT_FOUND,
)
def get_one_program(
    program_id: uuid.UUID, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Program:
    """One of the member's programs, active or archived."""
    program = get_program(db, user, program_id)
    if program is None:
        raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    return program
