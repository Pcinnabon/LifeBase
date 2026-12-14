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
from app.models import PlanShift, Program, ProgramStatus
from app.routers.workouts import Today
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.programs import (
    PlanShiftCreate,
    PlanShiftPage,
    PlanShiftResponse,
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
from app.services.workouts import (
    NoBreakOfferError,
    PlanAtStartError,
    ProgramNotActiveError,
    ShiftNotLatestError,
    WorkoutOpenError,
    get_shift,
    latest_undoable_shift,
    list_shifts,
    plan_pointers,
    position,
    shift_plan,
    undo_shift,
    upcoming,
)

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
    completed, pointer = plan_pointers(db, [program.id])[program.id]
    return ProgramResponse(
        id=program.id,
        status=program.status,
        definition=ProgramDefinition.model_validate(program.definition),
        weekdays=program.weekdays,
        start_date=program.start_date,
        archived_at=program.archived_at,
        created_at=program.created_at,
        updated_at=program.updated_at,
        position=position(program, completed, pointer),
        upcoming=upcoming(db, program, pointer, today),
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
    pointers = plan_pointers(db, [program.id for program in programs])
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
                position=position(program, *pointers[program.id]),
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


def _shift_response(shift: PlanShift, undoable: uuid.UUID | None) -> PlanShiftResponse:
    return PlanShiftResponse(
        id=shift.id,
        program_id=shift.program_id,
        date=shift.date,
        kind=shift.kind,
        workouts=shift.workouts,
        break_days=shift.break_days,
        undoable=shift.id == undoable,
        created_at=shift.created_at,
    )


@router.get(
    "/{program_id}/shifts",
    response_model=PlanShiftPage,
    operation_id="list_plan_shifts",
    responses=NOT_FOUND,
)
def list_my_plan_shifts(
    program: OwnProgram, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> PlanShiftPage:
    """The program's plan shifts, newest first: weeks moved by hand and the answers to
    the offers made after breaks."""
    items, total = list_shifts(db, program, limit=page.limit, offset=page.offset)
    undoable = latest_undoable_shift(db, program)
    db.commit()
    return PlanShiftPage(
        items=[_shift_response(item, undoable) for item in items],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/{program_id}/shifts",
    response_model=PlanShiftResponse,
    status_code=201,
    operation_id="shift_plan",
    responses={
        **NOT_FOUND,
        409: {
            "model": ErrorResponse,
            "description": "The program is in the archive (code: program_archived), a "
            "workout of it is open (code: workout_open), the plan is at the first workout "
            "(code: plan_at_start) or there is no break offer to answer (code: "
            "no_break_offer)",
        },
    },
)
def shift_my_plan(
    body: PlanShiftCreate,
    program: OwnProgram,
    user: CurrentUser,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> PlanShiftResponse:
    """Move the plan a week of workouts back (to repeat it) or forward (to skip it), or
    answer the offer to go back after a break. Every shift goes into the history."""
    try:
        shift = shift_plan(db, user, program, body.action, today)
    except ProgramNotActiveError:
        raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED) from None
    except WorkoutOpenError:
        raise ApiError(409, ErrorCode.WORKOUT_OPEN) from None
    except PlanAtStartError:
        raise ApiError(409, ErrorCode.PLAN_AT_START) from None
    except NoBreakOfferError:
        raise ApiError(409, ErrorCode.NO_BREAK_OFFER) from None
    db.commit()
    return _shift_response(shift, shift.id)


@router.delete(
    "/{program_id}/shifts/{shift_id}",
    status_code=204,
    operation_id="undo_plan_shift",
    responses={
        404: {
            "model": ErrorResponse,
            "description": "No such program (code: program_not_found) or shift "
            "(code: plan_shift_not_found)",
        },
        409: {
            "model": ErrorResponse,
            "description": "A later shift or workout exists (code: plan_shift_not_latest)",
        },
    },
)
def undo_my_plan_shift(
    shift_id: uuid.UUID, program: OwnProgram, db: Annotated[Session, Depends(get_db)]
) -> Response:
    """Undo the program's latest shift, as long as no workout was logged after it. An
    undone answer to a break offer is asked again."""
    shift = get_shift(db, program, shift_id)
    if shift is None:
        raise ApiError(404, ErrorCode.PLAN_SHIFT_NOT_FOUND)
    try:
        undo_shift(db, program, shift)
    except ShiftNotLatestError:
        raise ApiError(409, ErrorCode.PLAN_SHIFT_NOT_LATEST) from None
    db.commit()
    return Response(status_code=204)
