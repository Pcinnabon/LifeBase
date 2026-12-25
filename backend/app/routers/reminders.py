"""Reminders of every section: what is open now, the settings and the answers. Personal."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import ReminderRepeat
from app.models.reminder import REMINDER_REF_MAX_LENGTH
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.reminders import (
    OpenReminderPage,
    OpenReminderResponse,
    ReminderAnswerPut,
    ReminderAnswerResponse,
    ReminderDefaults,
    ReminderPage,
    ReminderResponse,
    ReminderUpdate,
)
from app.services.local_dates import user_today
from app.services.reminders.kinds import ReminderKind, Repeating
from app.services.reminders.service import (
    ReminderChange,
    ReminderChangeError,
    ReminderNotFoundError,
    ReminderOverview,
    change_reminder,
    find_kind,
    list_reminders,
    open_reminders,
    reply_to_reminder,
    reset_reminder,
    take_back,
)

router = APIRouter(tags=["reminders"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {
        "model": ErrorResponse,
        "description": "No such kind or record (code: reminder_not_found)",
    }
}
INVALID: dict[int | str, dict[str, Any]] = {
    422: {
        "model": ErrorResponse,
        "description": "The kind has no such setting or answer, or the first date is in the "
        "past (code: reminder_change_invalid)",
    }
}


def _kind(kind: str) -> ReminderKind:
    try:
        return find_kind(kind)
    except ReminderNotFoundError:
        raise ApiError(404, ErrorCode.REMINDER_NOT_FOUND) from None


Kind = Annotated[ReminderKind, Depends(_kind)]


def _response(one: ReminderOverview) -> ReminderResponse:
    state, trigger, defaults = one.state, one.state.kind.trigger, one.state.defaults
    return ReminderResponse(
        kind=state.kind.id,
        section=state.kind.section,
        trigger=trigger.code,
        enabled=state.enabled,
        days=state.days,
        repeat=state.repeat,
        repeats=list(trigger.repeats) if isinstance(trigger, Repeating) else [],
        starts_on=None if state.repeat is ReminderRepeat.DAILY else state.starts_on,
        importance=state.importance,
        changed=state.changed,
        defaults=ReminderDefaults(
            days=defaults.days, repeat=defaults.repeat, importance=defaults.importance
        ),
        open=one.open,
        next_on=one.next_on,
    )


@router.get("/reminders", response_model=ReminderPage, operation_id="list_reminders")
def list_my_reminders(
    user: CurrentUser, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> ReminderPage:
    """Every kind of reminder of the member's sections, with their settings."""
    found = list_reminders(db, user)
    return ReminderPage(
        today=user_today(user),
        items=[_response(one) for one in found[page.offset : page.offset + page.limit]],
        total=len(found),
        limit=page.limit,
        offset=page.offset,
    )


@router.get("/reminders/today", response_model=OpenReminderPage, operation_id="list_open_reminders")
def list_my_open_reminders(
    user: CurrentUser, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> OpenReminderPage:
    """What the member is reminded of now, the most pressing first."""
    today = user_today(user)
    found = open_reminders(db, user, today)
    return OpenReminderPage(
        today=today,
        items=[
            OpenReminderResponse(
                kind=one.kind.id,
                section=one.kind.section,
                trigger=one.kind.trigger.code,
                importance=one.importance,
                ref=one.ref,
                title=one.title,
                due_on=one.due_on,
                last_on=one.last_on,
                count=one.count,
            )
            for one in found[page.offset : page.offset + page.limit]
        ],
        total=len(found),
        limit=page.limit,
        offset=page.offset,
    )


@router.patch(
    "/reminders/{kind}",
    response_model=ReminderResponse,
    operation_id="update_reminder",
    responses={**NOT_FOUND, **INVALID},
)
def update_my_reminder(
    kind: Kind, body: ReminderUpdate, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> ReminderResponse:
    """Switch a kind of reminder off or on, change when it comes or how important it is.
    Another setting takes back "later"; the dates that passed while it was off are not made
    up for."""
    try:
        changed = change_reminder(
            db,
            user,
            kind,
            ReminderChange(
                enabled=body.enabled,
                days=body.days,
                repeat=body.repeat,
                starts_on=body.starts_on,
                importance=body.importance,
            ),
        )
    except ReminderChangeError:
        raise ApiError(422, ErrorCode.REMINDER_CHANGE_INVALID) from None
    db.commit()
    return _response(changed)


@router.post(
    "/reminders/{kind}/reset",
    response_model=ReminderResponse,
    operation_id="reset_reminder",
    responses=NOT_FOUND,
)
def reset_my_reminder(
    kind: Kind, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> ReminderResponse:
    """Bring back the defaults of a kind: when it comes and how important it is. It takes
    back "later" and leaves the switch as it is."""
    changed = reset_reminder(db, user, kind)
    db.commit()
    return _response(changed)


@router.put(
    "/reminders/{kind}/answer",
    response_model=ReminderAnswerResponse,
    operation_id="answer_reminder",
    responses={**NOT_FOUND, **INVALID},
)
def answer_my_reminder(
    kind: Kind, body: ReminderAnswerPut, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> ReminderAnswerResponse:
    """Put a reminder off, pass it this time, or never be reminded of a record again. Only
    this member's: a shared record still reminds the others."""
    try:
        until = reply_to_reminder(db, user, kind, body.answer, days=body.days, ref=body.ref)
    except ReminderNotFoundError:
        raise ApiError(404, ErrorCode.REMINDER_NOT_FOUND) from None
    except ReminderChangeError:
        raise ApiError(422, ErrorCode.REMINDER_CHANGE_INVALID) from None
    db.commit()
    return ReminderAnswerResponse(hidden_until=until)


@router.delete(
    "/reminders/{kind}/answer",
    status_code=204,
    operation_id="take_back_reminder_answer",
    responses=NOT_FOUND,
)
def take_back_my_answer(
    kind: Kind,
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    ref: Annotated[str, Query(max_length=REMINDER_REF_MAX_LENGTH)] = "",
) -> Response:
    """Undo an answer; the reminder shows again if it is still due."""
    take_back(db, user, kind, ref)
    db.commit()
    return Response(status_code=204)
