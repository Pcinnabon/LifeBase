"""Workout programs: the active ones and the archive. Personal: only the owner sees them.

A member trains by any number of active programs (up to a limit), each on its own days
of the week, for example strength three days a week and a morning routine every day.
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
from app.schemas.assistant_requests import AssistantRequest
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.former_programs import AnyDefinition, PracticeDefinition, ProgramDefinition
from app.schemas.old_pages import ProgramKind
from app.schemas.pagination import Pagination
from app.schemas.program_check import ProgramCheck, ProgramText
from app.schemas.programs import (
    DefinitionReplace,
    ProgramChange,
    ProgramPage,
    ProgramResponse,
    ProgramRestore,
    ProgramStart,
    ProgramSummary,
)
from app.services.assistant_requests import create_request, update_request
from app.services.former_programs import ANY_DEFINITION, convert
from app.services.old_pages import (
    kind_of,
    new_document,
    old_definition,
    old_position,
    old_upcoming,
)
from app.services.program_check import check_program
from app.services.program_log import coming_workouts, load_logs, place_in, progress, streak
from app.services.program_plan import minutes
from app.services.programs import (
    ActiveProgramLimitError,
    ProgramActiveError,
    ProgramArchivedError,
    ProgramLimitError,
    ScheduleMismatchError,
    StartDateError,
    archive_program,
    change_program,
    delete_program,
    document_of,
    get_program,
    keep_program,
    list_programs,
    load_documents,
    restore_program,
    start_program,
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
INVALID: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "The days of the week repeat (code: program_schedule_mismatch); a "
        "program with workouts would change from a day in the past (code: "
        "program_start_in_past); an invalid document (code: validation_error, details name "
        "every place)",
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
    """A program with the member's place in it, the coming workouts and the streak."""
    log = load_logs(db, [program])[program.id]
    current = program.current
    document = document_of(current)
    place = place_in(program, log, current)
    done = progress(document, place)
    coming = coming_workouts(program, document, place, log, today)
    kind = kind_of(document)
    former = program.former_definition or {}
    return ProgramResponse(
        id=program.id,
        status=program.status,
        document=document,
        minutes=[
            [minutes(variant.stages) for variant in workout.variants]
            for workout in document.workouts
        ],
        weekdays=program.weekdays,
        start_date=program.start_date,
        version_from=current.first_day,
        archived_at=program.archived_at,
        created_at=program.created_at,
        updated_at=program.updated_at,
        progress=done,
        coming=coming,
        streak=streak(program, log, today),
        has_former_phases=len(former.get("phases", [])) > 1,
        kind=kind,
        definition=old_definition(document, program.weekdays),
        position=None
        if kind == ProgramKind.PRACTICE
        else old_position(done, place.sequence, program.weekdays),
        upcoming=old_upcoming(coming, done, place.sequence, program.weekdays),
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
    kind: Annotated[ProgramKind | None, Query(description="Old pages only.")] = None,
) -> ProgramPage:
    """The member's programs, newest first: `status=active` gives the ones the member
    trains by, `status=archived` the archive."""
    if kind is None:
        programs, total = list_programs(
            db, user, status=status, limit=page.limit, offset=page.offset
        )
        load_documents(db, programs)
    else:
        # The kind follows from the document, so it is told apart here, not in the query.
        # A member keeps at most `max_programs_per_user` programs.
        every, _ = list_programs(db, user, status=status, limit=None, offset=0)
        load_documents(db, every)
        of_kind = [item for item in every if kind_of(document_of(item.current)) == kind]
        programs, total = of_kind[page.offset : page.offset + page.limit], len(of_kind)
    logs = load_logs(db, programs)
    items = []
    for program in programs:
        document = document_of(program.current)
        place = place_in(program, logs[program.id], program.current)
        done = progress(document, place)
        old_kind = kind_of(document)
        items.append(
            ProgramSummary(
                id=program.id,
                name=document.name,
                status=program.status,
                workouts=len(document.workouts),
                weekdays=program.weekdays,
                start_date=program.start_date,
                archived_at=program.archived_at,
                created_at=program.created_at,
                progress=done,
                streak=streak(program, logs[program.id], today),
                kind=old_kind,
                position=None
                if old_kind == ProgramKind.PRACTICE
                else old_position(done, place.sequence, program.weekdays),
            )
        )
    db.commit()
    return ProgramPage(items=items, total=total, limit=page.limit, offset=page.offset)


@router.post("/check", response_model=ProgramCheck, operation_id="check_program")
def check_my_program(body: ProgramText, user: CurrentUser) -> ProgramCheck:
    """Look through a program brought from an assistant or a file, without storing it: the
    answer as it was copied, with or without words around the JSON. Gives the document
    ready to start, or what is wrong with it: every mistake at once, each with its place.
    A file of format 1 is converted."""
    return check_program(body.text, user.locale)


@router.get(
    "/assistant-request",
    response_model=AssistantRequest,
    operation_id="get_program_request",
)
def get_program_request(user: CurrentUser) -> AssistantRequest:
    """A text, in the member's language, that asks any assistant to build a first program:
    the member copies it there and brings the answer back to `POST /programs/check`. It
    holds rules only, nothing about the member."""
    return create_request(user.locale)


@router.post(
    "",
    response_model=ProgramResponse,
    status_code=201,
    operation_id="start_program",
    responses={
        **INVALID,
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
    """Start training by a program (from an assistant, the editor, a file or a sample),
    next to the member's other active ones. To replace one, archive the old one."""
    document = body.document
    if document is None:
        assert body.definition is not None  # ProgramStart holds exactly one of them
        document = convert(body.definition, user.locale)
    try:
        program = start_program(
            db,
            user,
            document,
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
    """One of the member's programs, active or archived. Saving `document` as a file
    gives the program's JSON file (format: docs/program-format.md)."""
    response = program_response(db, program, today)
    db.commit()
    return response


@router.get(
    "/{program_id}/assistant-request",
    response_model=AssistantRequest,
    operation_id="get_program_update_request",
    responses=NOT_FOUND,
)
def get_program_update_request(
    program: OwnProgram, user: CurrentUser, today: Today, db: Annotated[Session, Depends(get_db)]
) -> AssistantRequest:
    """A text that asks any assistant to update the program: the program as it is now and
    the member's results in it (days, sets done, notes, missed days with their reasons).
    Never the member's name or email. `results` says what is inside."""
    request = update_request(db, user, program, today)
    db.commit()
    return request


@router.get(
    "/{program_id}/former-definition",
    response_model=AnyDefinition,
    operation_id="get_former_definition",
    responses=NOT_FOUND,
)
def get_former_definition(program: OwnProgram) -> ProgramDefinition | PracticeDefinition:
    """The document of format 1 a program was converted from, with all its phases
    (`has_former_phases`), to keep as a file. 404 for a program without one."""
    if program.former_definition is None:
        raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    return ANY_DEFINITION.validate_python(program.former_definition)


@router.patch(
    "/{program_id}",
    response_model=ProgramResponse,
    operation_id="update_program",
    responses={**NOT_FOUND, **ARCHIVED, **INVALID},
)
def update_my_program(
    body: ProgramChange,
    program: OwnProgram,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> ProgramResponse:
    """Change an active program: its document, its days of the week, or both. The change
    is in force from today or from `start_date`; past days stay planned as they were, so
    neither the streak nor the statistics change backwards. Logged workouts keep what
    was planned for them, and an open one is planned again only when asked
    (`PATCH /sessions/{id}`). `starts_over` counts the workouts from the first again."""
    _change(db, program, today, body)
    return program_response(db, program, today)


def _change(db: Session, program: Program, today: date, change: ProgramChange) -> None:
    try:
        change_program(
            db,
            program,
            today,
            document=change.document,
            weekdays=change.weekdays,
            start_date=change.start_date,
            starts_over=change.starts_over,
        )
    except ProgramArchivedError:
        raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED) from None
    except ScheduleMismatchError:
        raise ApiError(422, ErrorCode.PROGRAM_SCHEDULE_MISMATCH) from None
    except StartDateError:
        raise ApiError(422, ErrorCode.PROGRAM_START_IN_PAST) from None
    db.commit()


@router.put(
    "/{program_id}/definition",
    response_model=ProgramResponse,
    operation_id="replace_program_definition",
    responses={**NOT_FOUND, **ARCHIVED, **INVALID},
)
def replace_my_definition(
    body: DefinitionReplace,
    program: OwnProgram,
    user: CurrentUser,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> ProgramResponse:
    """Old pages only: `PATCH /programs/{id}` with a document of format 1."""
    current = document_of(program.current)
    document = new_document(body.definition, current, program.weekdays, user.locale)
    change = (
        ProgramChange(document=document)
        if body.weekdays is None
        else ProgramChange(document=document, weekdays=body.weekdays)
    )
    _change(db, program, today, change)
    return program_response(db, program, today)


@router.post(
    "/{program_id}/keep",
    response_model=ProgramResponse,
    operation_id="keep_program",
    responses={**NOT_FOUND, **ARCHIVED},
)
def keep_my_program(
    program: OwnProgram, today: Today, db: Annotated[Session, Depends(get_db)]
) -> ProgramResponse:
    """After a break, keep the program as it is: the offer to make it easier
    (`break_days` in the member's today) does not come back until the next break."""
    try:
        keep_program(program, today)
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
        archive_program(db, program, today)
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
        **INVALID,
        409: {
            "model": ErrorResponse,
            "description": "The program is already active (code: program_active), or the "
            "member already trains by the most programs allowed at the same time (code: "
            "active_program_limit_reached)",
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
    """Bring an archived program back to the active ones, from today or a later day, on
    the same or other days of the week. The days in the archive are never missed ones.
    It goes on from the same place, or from the first workout with `starts_over`."""
    try:
        restore_program(
            db,
            user,
            program,
            today,
            weekdays=body.weekdays,
            start_date=body.start_date,
            starts_over=body.starts_over,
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
