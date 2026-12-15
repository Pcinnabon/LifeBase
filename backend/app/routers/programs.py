"""Workout programs and practices: the active ones and the archive. Personal: only the
owner sees them.

A member trains by any number of active programs (up to a limit), each on its own days
of the week, for example strength three days a week and sport-specific drills on two
other days. A practice (morning exercises, stretching) is a program of the `practice`
kind: a checklist on its own days with no plan, so it has no position and no shifts.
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
from app.models import PlanShift, Program, ProgramKind, ProgramStatus
from app.routers.workouts import Today
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.programs import (
    DefinitionReplace,
    PlanShiftCreate,
    PlanShiftPage,
    PlanShiftResponse,
    PracticeDefinition,
    ProgramDefinition,
    ProgramPage,
    ProgramResponse,
    ProgramRestore,
    ProgramStart,
    ProgramSummary,
    ScheduleUpdate,
    kind_of,
)
from app.services.programs import (
    ActiveProgramLimitError,
    ProgramActiveError,
    ProgramArchivedError,
    ProgramKindMismatchError,
    ProgramLimitError,
    ScheduleMismatchError,
    archive_program,
    delete_program,
    get_program,
    list_programs,
    replace_definition,
    restore_program,
    start_program,
    update_schedule,
)
from app.services.workouts import (
    NoBreakOfferError,
    PlanAtStartError,
    PracticeHasNoPlanError,
    ProgramNotActiveError,
    ShiftNotLatestError,
    WorkoutOpenError,
    get_shift,
    is_practice,
    latest_undoable_shift,
    list_shifts,
    plan_pointers,
    position,
    shift_plan,
    streaks,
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
        "per week (code: program_schedule_mismatch); an invalid program or practice document "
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


def document_of(program: Program) -> ProgramDefinition | PracticeDefinition:
    """The document as the member gave it: the downloadable file."""
    if is_practice(program):
        return PracticeDefinition.model_validate(program.definition)
    return ProgramDefinition.model_validate(program.definition)


def active_limit(settings: Settings, kind: ProgramKind) -> int:
    if kind == ProgramKind.PRACTICE:
        return settings.max_active_practices_per_user
    return settings.max_active_programs_per_user


def active_limit_error(kind: ProgramKind) -> ApiError:
    if kind == ProgramKind.PRACTICE:
        return ApiError(409, ErrorCode.ACTIVE_PRACTICE_LIMIT_REACHED)
    return ApiError(409, ErrorCode.ACTIVE_PROGRAM_LIMIT_REACHED)


def program_response(db: Session, program: Program, today: date) -> ProgramResponse:
    """A program with the member's position in it, the coming workouts and the streak."""
    completed, pointer = plan_pointers(db, [program.id])[program.id]
    return ProgramResponse(
        id=program.id,
        kind=program.kind,
        status=program.status,
        definition=document_of(program),
        weekdays=program.weekdays,
        start_date=program.start_date,
        archived_at=program.archived_at,
        created_at=program.created_at,
        updated_at=program.updated_at,
        position=None if is_practice(program) else position(program, completed, pointer),
        upcoming=upcoming(db, program, pointer, today),
        streak=streaks(db, [program], today)[program.id],
    )


@router.get("", response_model=ProgramPage, operation_id="list_programs")
def list_my_programs(
    user: CurrentUser,
    page: Pagination,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
    status: Annotated[
        ProgramStatus | None, Query(description="Only active or only archived programs.")
    ] = None,
    kind: Annotated[
        ProgramKind | None, Query(description="Only programs or only practices.")
    ] = None,
) -> ProgramPage:
    """The member's programs and practices, newest first: `status=active` gives the ones
    the member does, `status=archived` the archive; `kind` keeps one kind."""
    programs, total = list_programs(
        db, user, status=status, kind=kind, limit=page.limit, offset=page.offset
    )
    pointers = plan_pointers(db, [program.id for program in programs])
    streak = streaks(db, programs, today)
    db.commit()
    return ProgramPage(
        items=[
            ProgramSummary(
                id=program.id,
                kind=program.kind,
                name=str(program.definition.get("name", "")),
                status=program.status,
                weekdays=program.weekdays,
                start_date=program.start_date,
                archived_at=program.archived_at,
                created_at=program.created_at,
                position=None if is_practice(program) else position(program, *pointers[program.id]),
                streak=streak[program.id],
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
            "(code: program_limit_reached) or already trains by the most programs (code: "
            "active_program_limit_reached) or does the most practices (code: "
            "active_practice_limit_reached) allowed at the same time",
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
    """Start training by a program, or doing a practice (uploaded, from the editor or a
    sample), next to the member's other active ones. To replace one, archive the old one."""
    try:
        program = start_program(
            db,
            user,
            body.definition,
            body.weekdays,
            body.start_date or today,
            max_programs=settings.max_programs_per_user,
            max_active=active_limit(settings, kind_of(body.definition)),
        )
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except ProgramLimitError:
        raise ApiError(409, ErrorCode.PROGRAM_LIMIT_REACHED) from None
    except ActiveProgramLimitError:
        raise active_limit_error(kind_of(body.definition)) from None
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


@router.put(
    "/{program_id}/definition",
    response_model=ProgramResponse,
    operation_id="replace_program_definition",
    responses={
        **NOT_FOUND,
        **ARCHIVED,
        422: {
            "model": ErrorResponse,
            "description": "The days of the week repeat or do not match the new workouts "
            "per week (code: program_schedule_mismatch); a practice's document for a "
            "program or the other way round (code: program_kind_mismatch); an invalid "
            "document (code: validation_error, details name the place)",
        },
    },
)
def replace_my_definition(
    body: DefinitionReplace,
    program: OwnProgram,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> ProgramResponse:
    """Edit an active program or practice: its whole document is replaced. Logged
    workouts keep what was planned for them; the coming ones follow the new document from
    the member's current place in the plan (the counted workouts stay counted). Changing
    the number of day types, variants or phases can therefore change which workout comes
    next. A program whose workouts per week change needs new `weekdays` too."""
    try:
        replace_definition(program, body.definition, weekdays=body.weekdays)
    except ProgramArchivedError:
        raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED) from None
    except ProgramKindMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_KIND_MISMATCH) from None
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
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
            "member already trains by the most programs (code: "
            "active_program_limit_reached) or does the most practices (code: "
            "active_practice_limit_reached) allowed at the same time",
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
            max_active=active_limit(settings, program.kind),
        )
    except ProgramActiveError:
        raise ApiError(409, ErrorCode.PROGRAM_ACTIVE) from None
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except ActiveProgramLimitError:
        raise active_limit_error(program.kind) from None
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
            "(code: plan_at_start), there is no break offer to answer (code: "
            "no_break_offer) or it is a practice, which has no plan (code: "
            "practice_has_no_plan)",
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
    except PracticeHasNoPlanError:
        raise ApiError(409, ErrorCode.PRACTICE_HAS_NO_PLAN) from None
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
