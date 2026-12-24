"""Logged workouts and the member's today. Personal: only the owner sees them.

Every request first finishes the member's open workouts whose day is over (with what
was ticked off), so the backend needs no scheduled job for it and every client sees
the same log.
"""

import uuid
from datetime import date, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import Program, ProgramStatus, WorkoutSession, WorkoutStatus
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.old_pages import PracticeVersion
from app.schemas.pagination import Pagination
from app.schemas.stats import StatsPeriod, WorkoutStats
from app.schemas.workouts import (
    BulkStatusResult,
    BulkStatusUpdate,
    CalendarResponse,
    TodayProgram,
    TodayResponse,
    WorkoutMark,
    WorkoutPlan,
    WorkoutSessionPage,
    WorkoutSessionResponse,
    WorkoutSetsUpdate,
    WorkoutStart,
    WorkoutUpdate,
)
from app.services.local_dates import user_today
from app.services.old_pages import kind_of, old_marks, old_planned
from app.services.program_log import (
    LogRow,
    break_days,
    is_scheduled,
    load_logs,
    next_scheduled_day,
    place_in,
    progress,
    streak,
)
from app.services.program_plan import NoSuchWorkoutError, choices
from app.services.programs import active_programs, document_of, get_program, load_documents
from app.services.workout_stats import workout_stats
from app.services.workouts import (
    DeviceTimeError,
    InvalidDateError,
    InvalidPeriodError,
    ProgramNotActiveError,
    SetNotFoundError,
    WorkoutExistsError,
    WorkoutFinishedError,
    WorkoutNotLatestError,
    WorkoutOpenError,
    WorkoutSkippedError,
    calendar,
    check_made_at,
    close_due_workouts,
    current_workout,
    delete_workout,
    get_workout,
    is_latest,
    list_workouts,
    mark_missed,
    mark_sets,
    places_of,
    plan_of,
    start_workout,
    update_workout,
    was_open_at,
)

router = APIRouter(tags=["workouts"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No such workout (code: workout_not_found)"}
}
FINISHED: dict[int | str, dict[str, Any]] = {
    409: {
        "model": ErrorResponse,
        "description": "The workout is finished; reopen it first (code: workout_finished), "
        "a later workout of the program exists (code: workout_not_latest), or the day is "
        "marked as missed and has no workout (code: workout_skipped)",
    }
}
NO_ITEM: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "No such stage, exercise or set (code: workout_item_not_found); the "
        "program has no such variant (code: workout_choice_invalid); `made_at` in the "
        "future or more than 48 hours ago (code: device_time_invalid)",
    }
}


def _made_at(made_at: datetime | None) -> datetime | None:
    """The moment a queued change was made on the device, within bounds."""
    if made_at is None:
        return None
    try:
        return check_made_at(made_at)
    except DeviceTimeError:
        raise ApiError(422, ErrorCode.DEVICE_TIME_INVALID) from None


def _today(user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> date:
    """The member's today, after finishing the workouts whose day is over."""
    today = user_today(user)
    close_due_workouts(db, user, today)
    return today


Today = Annotated[date, Depends(_today)]


def _workout(
    workout_id: uuid.UUID, user: CurrentUser, db: Annotated[Session, Depends(get_db)], _: Today
) -> WorkoutSession:
    """One of the signed-in member's workouts; 404 for everyone else."""
    workout = get_workout(db, user, workout_id)
    if workout is None:
        raise ApiError(404, ErrorCode.WORKOUT_NOT_FOUND)
    return workout


OwnWorkout = Annotated[WorkoutSession, Depends(_workout)]


def session_response(db: Session, workout: WorkoutSession) -> WorkoutSessionResponse:
    finished = workout.open_on is None
    # A workout is deleted with its program, so the program is there.
    program = db.get_one(Program, workout.program_id)
    plan = plan_of(workout)
    places = places_of(plan)
    warmup, old_sets = old_marks(
        [(row.exercise_index, row.set_index, row.counts, row.done) for row in workout.sets]
    )
    return WorkoutSessionResponse(
        id=workout.id,
        program_id=workout.program_id,
        program_name=program.name,
        date=workout.date,
        workout=plan,
        marks=[
            WorkoutMark(
                stage=places[row.exercise_index][0],
                exercise=places[row.exercise_index][1],
                set=row.set_index,
                done=row.done,
            )
            for row in workout.sets
        ],
        done_sets=sum(1 for row in workout.sets if row.counts and row.done),
        total_sets=sum(1 for row in workout.sets if row.counts),
        status=workout.status,
        open=not finished,
        reopenable=finished
        and workout.status in (WorkoutStatus.DONE, WorkoutStatus.PARTIAL)
        and is_latest(db, workout),
        note=workout.note,
        finished_at=workout.finished_at,
        created_at=workout.created_at,
        updated_at=workout.updated_at,
        kind=kind_of(document_of(program.current)),
        planned=old_planned(plan, program.weekdays),
        warmup_done=warmup,
        sets=old_sets,
    )


@router.get("/workouts/today", response_model=TodayResponse, operation_id="get_workouts_today")
def get_my_today(
    user: CurrentUser, today: Today, db: Annotated[Session, Depends(get_db)]
) -> TodayResponse:
    """The member's today: every active program with today's workout (started or not),
    what can be started, whether today is one of its days, its next day and its streak.
    A workout can be started on any day; outside the program's days it is the same next
    workout."""
    programs = active_programs(db, user)
    load_documents(db, programs)
    logs = load_logs(db, programs)
    items = [_today_program(db, program, logs[program.id], today) for program in programs]
    db.commit()
    return TodayResponse(date=today, programs=items)


def _today_program(db: Session, program: Program, log: list[LogRow], today: date) -> TodayProgram:
    workout = current_workout(db, program, today)
    document = document_of(program.current)
    place = place_in(program, log, program.current)
    options: list[WorkoutPlan] = choices(document, place.sequence, place.done)
    # Old pages know the short version of a one-workout program only.
    short = next((item for item in options if item.short), None)
    if short is not None and short.workout_index != options[0].workout_index:
        short = None
    return TodayProgram(
        program_id=program.id,
        name=document.name,
        weekdays=program.weekdays,
        scheduled=is_scheduled(program, today),
        session=session_response(db, workout) if workout else None,
        choices=options,
        next_date=next_scheduled_day(program, today + timedelta(days=1)),
        progress=progress(document, place),
        break_days=break_days(program, document, log, today),
        streak=streak(program, log, today),
        kind=kind_of(document),
        next_workout=old_planned(options[0], program.weekdays),
        has_short_version=short is not None,
        short_workout=None if short is None else old_planned(short, program.weekdays),
    )


@router.get("/sessions", response_model=WorkoutSessionPage, operation_id="list_workout_sessions")
def list_my_workouts(
    user: CurrentUser,
    page: Pagination,
    _: Today,
    db: Annotated[Session, Depends(get_db)],
    program_id: Annotated[uuid.UUID | None, Query(description="Only this program's.")] = None,
    from_: Annotated[date | None, Query(alias="from", description="From this day on.")] = None,
    to: Annotated[date | None, Query(description="Up to this day.")] = None,
) -> WorkoutSessionPage:
    """The member's logged workouts, newest first."""
    items, total = list_workouts(
        db,
        user,
        program_id=program_id,
        first=from_,
        last=to,
        limit=page.limit,
        offset=page.offset,
    )
    response = WorkoutSessionPage(
        items=[session_response(db, item) for item in items],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )
    db.commit()
    return response


@router.post(
    "/sessions",
    response_model=WorkoutSessionResponse,
    status_code=201,
    operation_id="start_workout",
    responses={
        200: {"model": WorkoutSessionResponse, "description": "Started before with this id"},
        404: {"model": ErrorResponse, "description": "No such program (code: program_not_found)"},
        409: {
            "model": ErrorResponse,
            "description": "The program already has a workout that day, or the id is taken "
            "(code: workout_exists); the program is in the archive (code: program_archived); "
            "for a past day: a later workout exists (code: workout_not_latest) or one is "
            "open (code: workout_open)",
        },
        422: {
            "model": ErrorResponse,
            "description": "The day is in the future or before the program's start "
            "(code: workout_date_invalid); the program has no such workout or variant "
            "(code: workout_choice_invalid); `made_at` in the future or more than 48 "
            "hours ago (code: device_time_invalid)",
        },
    },
)
def start_my_workout(
    body: WorkoutStart,
    user: CurrentUser,
    today: Today,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
) -> WorkoutSessionResponse:
    """Start today's workout of an active program, on any day: the one whose turn it is,
    or another workout or variant the member chose (`choices` of the member's today); the
    program goes on from it. With a past `day`, log a workout that took place but was not
    recorded: it is saved as done with every set (replacing a missed-day mark). With
    `made_at`, a workout started on a device
    without a network: it is open on the member's day of that moment, possibly an
    earlier day, if the program has no workout from that day on. The client chooses the
    id, so a repeated request returns the same workout (status 200) instead of a second
    one."""
    started_at = _made_at(body.made_at)
    program = get_program(db, user, body.program_id)
    if program is None:
        raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    try:
        workout, created = start_workout(
            db,
            user,
            body.id,
            program,
            today,
            body.day,
            workout_index=body.workout_index,
            variant_index=body.variant_index,
            short=body.version is PracticeVersion.SHORT,
            started_at=started_at,
        )
    except WorkoutExistsError:
        raise ApiError(409, ErrorCode.WORKOUT_EXISTS) from None
    except WorkoutNotLatestError:
        raise ApiError(409, ErrorCode.WORKOUT_NOT_LATEST) from None
    except WorkoutOpenError:
        raise ApiError(409, ErrorCode.WORKOUT_OPEN) from None
    except InvalidDateError:
        raise ApiError(422, ErrorCode.WORKOUT_DATE_INVALID) from None
    except ProgramNotActiveError:
        raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED) from None
    except NoSuchWorkoutError:
        raise ApiError(422, ErrorCode.WORKOUT_CHOICE_INVALID) from None
    if not created:
        response.status_code = 200
    db.commit()
    return session_response(db, workout)


@router.get(
    "/sessions/{workout_id}",
    response_model=WorkoutSessionResponse,
    operation_id="get_workout_session",
    responses=NOT_FOUND,
)
def get_my_workout(
    workout: OwnWorkout, db: Annotated[Session, Depends(get_db)]
) -> WorkoutSessionResponse:
    """One of the member's logged workouts."""
    db.commit()
    return session_response(db, workout)


@router.put(
    "/sessions/{workout_id}/sets",
    response_model=WorkoutSessionResponse,
    operation_id="mark_workout_sets",
    responses={**NOT_FOUND, **FINISHED, **NO_ITEM},
)
def mark_my_sets(
    body: WorkoutSetsUpdate,
    workout: OwnWorkout,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> WorkoutSessionResponse:
    """Tick sets of an open workout off, or untick them. Only the listed sets change.
    Marks made on a device while the workout was open (`made_at`) also change it after
    it was finished, and its status follows them."""
    made_at = _made_at(body.made_at)
    try:
        mark_sets(
            workout,
            [(mark.stage, mark.exercise, mark.set, mark.done) for mark in body.sets],
            late=was_open_at(user, workout, made_at),
        )
    except WorkoutFinishedError:
        raise ApiError(409, ErrorCode.WORKOUT_FINISHED) from None
    except SetNotFoundError:
        raise ApiError(422, ErrorCode.WORKOUT_ITEM_NOT_FOUND) from None
    db.commit()
    return session_response(db, workout)


@router.patch(
    "/sessions/{workout_id}",
    response_model=WorkoutSessionResponse,
    operation_id="update_workout_session",
    responses={**NOT_FOUND, **FINISHED, **NO_ITEM},
)
def update_my_workout(
    body: WorkoutUpdate,
    workout: OwnWorkout,
    user: CurrentUser,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> WorkoutSessionResponse:
    """Change an open workout's note or variant, or finish it: it counts when at least 70%
    of the sets of its required stages are done (`done`), otherwise it is repeated next
    time (`partial`). `variant_index` plans it again by the program as it is now.
    `finished: false` reopens the program's latest workout for today. A change made on
    a device while the workout was open (`made_at`) also applies after it was finished."""
    made_at = _made_at(body.made_at)
    try:
        update_workout(
            db,
            workout,
            today,
            variant_index=body.variant_index,
            warmup_done=body.warmup_done,
            note=body.note,
            finished=body.finished,
            late=was_open_at(user, workout, made_at),
            made_at=made_at,
        )
    except WorkoutFinishedError:
        raise ApiError(409, ErrorCode.WORKOUT_FINISHED) from None
    except WorkoutNotLatestError:
        raise ApiError(409, ErrorCode.WORKOUT_NOT_LATEST) from None
    except WorkoutSkippedError:
        raise ApiError(409, ErrorCode.WORKOUT_SKIPPED) from None
    except NoSuchWorkoutError:
        raise ApiError(422, ErrorCode.WORKOUT_CHOICE_INVALID) from None
    except SetNotFoundError:
        raise ApiError(422, ErrorCode.WORKOUT_ITEM_NOT_FOUND) from None
    db.commit()
    return session_response(db, workout)


@router.delete(
    "/sessions/{workout_id}",
    status_code=204,
    operation_id="delete_workout_session",
    responses={
        **NOT_FOUND,
        409: {
            "model": ErrorResponse,
            "description": "A later workout of the program exists (code: workout_not_latest)",
        },
    },
)
def delete_my_workout(workout: OwnWorkout, db: Annotated[Session, Depends(get_db)]) -> Response:
    """Delete the program's latest workout, for example one started by mistake, or a
    missed day's mark (any day)."""
    try:
        delete_workout(db, workout)
    except WorkoutNotLatestError:
        raise ApiError(409, ErrorCode.WORKOUT_NOT_LATEST) from None
    db.commit()
    return Response(status_code=204)


PERIOD_INVALID: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "The period ends before it starts, is longer than a year, or "
        "(when marking) ends after today (code: workout_period_invalid)",
    }
}


@router.post(
    "/sessions/bulk-status",
    response_model=BulkStatusResult,
    operation_id="mark_missed_days",
    responses={
        **PERIOD_INVALID,
        404: {"model": ErrorResponse, "description": "No such program (code: program_not_found)"},
        409: {
            "model": ErrorResponse,
            "description": "The program is in the archive (code: program_archived)",
        },
    },
)
def mark_my_missed_days(
    body: BulkStatusUpdate,
    user: CurrentUser,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
) -> BulkStatusResult:
    """Mark the scheduled days of a period that have no workout with a reason ("I can't" or
    "I don't feel like it"), or clear their reason, in one request: of one program or of
    every active one. Days with a workout keep it; a missed day never moves the program."""
    if body.program_id is not None:
        program = get_program(db, user, body.program_id)
        if program is None:
            raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
        if program.status != ProgramStatus.ACTIVE:
            raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED)
        programs: list[Program] = [program]
    else:
        programs = active_programs(db, user)
    try:
        changed = mark_missed(db, user, programs, body.first, body.last, body.status, today)
    except InvalidPeriodError:
        raise ApiError(422, ErrorCode.WORKOUT_PERIOD_INVALID) from None
    db.commit()
    return BulkStatusResult(changed=changed)


@router.get(
    "/workouts/calendar",
    response_model=CalendarResponse,
    operation_id="get_workout_calendar",
    responses=PERIOD_INVALID,
)
def get_my_calendar(
    user: CurrentUser,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
    from_: Annotated[date, Query(alias="from", description="The first day.")],
    to: Annotated[date, Query(description="The last day (at most a year later).")],
) -> CalendarResponse:
    """The member's workout days in a period: every logged workout and missed day, and
    the active programs' scheduled days without a workout (`missed` before today,
    `planned` from today on)."""
    try:
        entries = calendar(db, user, from_, to, today)
    except InvalidPeriodError:
        raise ApiError(422, ErrorCode.WORKOUT_PERIOD_INVALID) from None
    db.commit()
    return CalendarResponse(first=from_, last=to, today=today, entries=entries)


@router.get(
    "/stats/workouts",
    response_model=WorkoutStats,
    operation_id="get_workout_stats",
    responses={
        404: {"model": ErrorResponse, "description": "No such program (code: program_not_found)"}
    },
)
def get_my_workout_stats(
    user: CurrentUser,
    today: Today,
    db: Annotated[Session, Depends(get_db)],
    period: Annotated[
        StatsPeriod, Query(description="The period ending on the member's today.")
    ] = StatsPeriod.QUARTER,
    program_id: Annotated[
        uuid.UUID | None, Query(description="Only this program, also an archived one.")
    ] = None,
) -> WorkoutStats:
    """The member's workout statistics over a period, per program: each week (month, for a
    year or all time) with its scheduled, counted, partial and missed days; the missed
    days by reason; the completion, the sets and the streak."""
    program = None
    if program_id is not None:
        program = get_program(db, user, program_id)
        if program is None:
            raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    stats = workout_stats(db, user, period, today, program)
    db.commit()
    return stats
