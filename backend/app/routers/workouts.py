"""Logged workouts and the member's today. Personal: only the owner sees them.

Every request first finishes the member's open workouts whose day is over (with what
was ticked off), so the backend needs no scheduled job for it and every client sees
the same log.
"""

import uuid
from datetime import date, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import Program, ProgramStatus, WorkoutSession, WorkoutStatus
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.stats import StatsPeriod, WorkoutStats
from app.schemas.workouts import (
    BulkStatusResult,
    BulkStatusUpdate,
    CalendarResponse,
    PlannedWorkout,
    PracticeVersion,
    TodayProgram,
    TodayResponse,
    WorkoutSessionPage,
    WorkoutSessionResponse,
    WorkoutSetResponse,
    WorkoutSetsUpdate,
    WorkoutStart,
    WorkoutUpdate,
)
from app.services.local_dates import user_today
from app.services.programs import get_program
from app.services.workout_stats import workout_stats
from app.services.workouts import (
    DeviceTimeError,
    InvalidDateError,
    InvalidPeriodError,
    NoShortVersionError,
    ProgramNotActiveError,
    SetNotFoundError,
    WorkoutExistsError,
    WorkoutFinishedError,
    WorkoutNotLatestError,
    WorkoutOpenError,
    WorkoutSkippedError,
    break_offer,
    calendar,
    check_made_at,
    close_due_workouts,
    current_workout,
    definition_of,
    delete_workout,
    get_workout,
    is_latest,
    is_practice,
    is_scheduled,
    list_workouts,
    mark_missed,
    mark_sets,
    plan_pointers,
    planned_practice,
    planned_workout,
    scheduled_days,
    start_workout,
    streaks,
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
        "description": "No such exercise, set or warmup item (code: workout_item_not_found); "
        "`made_at` in the future or more than 48 hours ago (code: device_time_invalid)",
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
    program = db.get(Program, workout.program_id)
    assert program is not None
    return WorkoutSessionResponse(
        id=workout.id,
        program_id=workout.program_id,
        kind=program.kind,
        date=workout.date,
        planned=PlannedWorkout.model_validate(workout.planned),
        warmup_done=workout.warmup_done,
        sets=[
            WorkoutSetResponse(exercise=row.exercise_index, set=row.set_index, done=row.done)
            for row in workout.sets
        ],
        done_sets=sum(1 for row in workout.sets if row.done),
        total_sets=len(workout.sets),
        status=workout.status,
        open=not finished,
        reopenable=finished
        and workout.status in (WorkoutStatus.DONE, WorkoutStatus.PARTIAL)
        and is_latest(db, workout),
        note=workout.note,
        finished_at=workout.finished_at,
        created_at=workout.created_at,
        updated_at=workout.updated_at,
    )


@router.get("/workouts/today", response_model=TodayResponse, operation_id="get_workouts_today")
def get_my_today(
    user: CurrentUser, today: Today, db: Annotated[Session, Depends(get_db)]
) -> TodayResponse:
    """The member's today: every active program and practice with today's workout
    (started or not), whether today is one of its days, its next day and its streak. A
    workout can be started on any day; outside the program's days it is the same next
    workout of the plan. A practice's next workout is its full version."""
    programs = db.scalars(
        select(Program)
        .where(Program.user_id == user.id, Program.status == ProgramStatus.ACTIVE)
        .order_by(Program.created_at)
    ).all()
    pointers = plan_pointers(db, [program.id for program in programs])
    streak = streaks(db, programs, today)
    items = []
    for program in programs:
        workout = current_workout(db, program, today)
        definition = definition_of(program)
        pointer = pointers[program.id][1]
        practice = is_practice(program)
        short = practice and len(definition.day_types[0].variants) > 1
        items.append(
            TodayProgram(
                program_id=program.id,
                kind=program.kind,
                name=definition.name,
                weekdays=program.weekdays,
                scheduled=is_scheduled(program, today),
                session=session_response(db, workout) if workout else None,
                next_workout=planned_practice(definition, PracticeVersion.FULL)
                if practice
                else planned_workout(definition, pointer),
                next_date=next(scheduled_days(program, today + timedelta(days=1))),
                break_offer=break_offer(db, program, pointer, today),
                has_short_version=short,
                short_workout=planned_practice(definition, PracticeVersion.SHORT)
                if short
                else None,
                streak=streak[program.id],
            )
        )
    db.commit()
    return TodayResponse(date=today, programs=items)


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
            "(code: workout_date_invalid); a short version of a practice without one "
            "(code: practice_no_short_version); `made_at` in the future or more than 48 "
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
    """Start today's workout of an active program: the workout the plan waits for, on
    any day. With a past `day`, log a workout that took place but was not recorded: it
    is saved as done with every set (replacing a missed-day mark). A practice starts in
    the `version` the member chose. With `made_at`, a workout started on a device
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
            db, user, body.id, program, today, body.day, body.version, started_at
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
    except NoShortVersionError:
        raise ApiError(422, ErrorCode.PRACTICE_NO_SHORT_VERSION) from None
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
            [(mark.exercise, mark.set, mark.done) for mark in body.sets],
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
    """Change an open workout's warmup or note, or finish it: it counts when at least
    70% of its sets are done (`done`), otherwise it is repeated next time (`partial`).
    `finished: false` reopens the program's latest workout for today. A change made on
    a device while the workout was open (`made_at`) also applies after it was finished."""
    made_at = _made_at(body.made_at)
    try:
        update_workout(
            db,
            workout,
            today,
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
    """Mark the scheduled days of a period that have no workout with a reason (lazy,
    sick, busy, rest), or clear their reason, in one request: of one program or of every
    active one. Days with a workout keep it; a missed day never moves the plan."""
    if body.program_id is not None:
        program = get_program(db, user, body.program_id)
        if program is None:
            raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
        if program.status != ProgramStatus.ACTIVE:
            raise ApiError(409, ErrorCode.PROGRAM_ARCHIVED)
        programs: list[Program] = [program]
    else:
        programs = list(
            db.scalars(
                select(Program).where(
                    Program.user_id == user.id, Program.status == ProgramStatus.ACTIVE
                )
            )
        )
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
        uuid.UUID | None, Query(description="Only this program or practice, also an archived one.")
    ] = None,
) -> WorkoutStats:
    """The member's workout statistics over a period, per program and practice: each
    week (month, for a year or all time) with its scheduled, counted, partial and missed
    days; the missed days by reason; the completion, sets and warmups; the streak."""
    program = None
    if program_id is not None:
        program = get_program(db, user, program_id)
        if program is None:
            raise ApiError(404, ErrorCode.PROGRAM_NOT_FOUND)
    stats = workout_stats(db, user, period, today, program)
    db.commit()
    return stats
