"""The section Planner: the plan of a day, the calendar, items without a day, chains and
the people one may hand items to. Personal: an item is reached by its owner and by the
person it was handed to."""

import uuid
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import PlanItem, PlanSettings, Section
from app.models.planner import PlanStatus, SuggestionStatus
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.planner import (
    PlanAnswer,
    PlanArrangement,
    PlanCalendar,
    PlanCalendarDay,
    PlanChainPage,
    PlanChainPut,
    PlanChainResponse,
    PlanDayResponse,
    PlanDone,
    PlanDraft,
    PlanHours,
    PlanItemCreate,
    PlanItemPage,
    PlanItemResponse,
    PlanItemUpdate,
    PlanLink,
    PlanLinkCreate,
    PlanLinkPage,
    PlanPersonBrief,
    PlanPersonPage,
    PlanPostpone,
    PlanSuggestionAccept,
    PlanTitleAdd,
)
from app.services.planner import day as days
from app.services.planner import items as plan
from app.services.planner import people, preferences
from app.services.planner.clock import local, minutes_of
from app.services.planner.sections import WATCHLIST
from app.services.profile import open_section
from app.services.titles import get_title_for_member

router = APIRouter(prefix="/plan", tags=["planner"])
Db = Annotated[Session, Depends(get_db)]
Config = Annotated[Settings, Depends(get_settings)]


def _errors(status: int, *codes: ErrorCode) -> dict[int | str, dict[str, Any]]:
    return {status: {"model": ErrorResponse, "description": "Codes: " + ", ".join(codes)}}


NO_ITEM = _errors(404, ErrorCode.PLAN_ITEM_NOT_FOUND)
NOT_OWNER = _errors(403, ErrorCode.PLAN_NOT_OWNER)


def _item(db: Session, user: CurrentUser, item_id: uuid.UUID) -> PlanItem:
    item = plan.get_item(db, user, item_id)
    if item is None:
        raise ApiError(404, ErrorCode.PLAN_ITEM_NOT_FOUND)
    return item


# What can go wrong with an item, the same in every endpoint.
PROBLEMS: dict[type[Exception], tuple[int, ErrorCode]] = {
    plan.NotOwnerError: (403, ErrorCode.PLAN_NOT_OWNER),
    plan.ItemLimitError: (409, ErrorCode.PLAN_ITEM_LIMIT_REACHED),
    plan.FieldNotEditableError: (409, ErrorCode.PLAN_FIELD_NOT_EDITABLE),
    plan.DayFixedError: (409, ErrorCode.PLAN_DAY_FIXED),
    plan.DoneInSectionError: (409, ErrorCode.PLAN_DONE_IN_SECTION),
    plan.StepOfStepError: (409, ErrorCode.PLAN_STEP_OF_STEP),
    days.NoFreeTimeError: (409, ErrorCode.PLAN_NO_FREE_TIME),
    days.PastDayError: (409, ErrorCode.PLAN_PAST_DAY),
    days.LongPeriodError: (422, ErrorCode.VALIDATION_ERROR),
    preferences.ChainLimitError: (409, ErrorCode.PLAN_CHAIN_LIMIT_REACHED),
    people.PersonNotLinkedError: (404, ErrorCode.PLAN_PERSON_NOT_LINKED),
    people.PersonNotKnownError: (404, ErrorCode.PERSON_NOT_FOUND),
}


class _Telling:
    """Turns a problem of the plan into its answer: `with telling: ...`."""

    def __enter__(self) -> None:
        return None

    def __exit__(self, _kind: object, problem: BaseException | None, _trace: object) -> None:
        for kind, (status, code) in PROBLEMS.items():
            if isinstance(problem, kind):
                raise ApiError(status, code) from None


telling = _Telling()


def _shown(db: Session, user: CurrentUser, item: PlanItem) -> PlanItemResponse:
    db.commit()
    db.refresh(item)
    return PlanItemResponse.of(item, user)


# ---- Days ----


@router.get("/day", response_model=PlanDayResponse, operation_id="get_plan_day")
def get_day(
    user: CurrentUser,
    db: Db,
    day: Annotated[date | None, Query(description="Today if not given.")] = None,
) -> PlanDayResponse:
    """The plan of a day. Items of the other sections are brought up to date first."""
    answer = PlanDayResponse.of(days.read_day(db, user, day), user)
    db.commit()
    return answer


@router.get("/calendar", response_model=PlanCalendar, operation_id="get_plan_calendar")
def get_calendar(
    user: CurrentUser,
    db: Db,
    first: Annotated[date, Query(alias="from")],
    last: Annotated[date, Query(alias="to", description="At most 42 days in all.")],
) -> PlanCalendar:
    """The items of every day of a period, days without any included."""
    with telling:
        today, hours, found = days.read_calendar(db, user, first, last)
    answer = PlanCalendar(
        today=today,
        hours=PlanHours.of(hours),
        days=[
            PlanCalendarDay(day=day, items=[PlanItemResponse.of(one, user) for one in items])
            for day, items in found.items()
        ],
    )
    db.commit()
    return answer


@router.post(
    "/day/{day}/draft",
    response_model=PlanDraft,
    operation_id="draft_plan_day",
    responses=_errors(409, ErrorCode.PLAN_PAST_DAY),
)
def draft_day(day: date, user: CurrentUser, db: Db) -> PlanDraft:
    """Find an hour for every item of the day that has none, and for what is important or
    due soon among the items without a day. Changes nothing."""
    with telling:
        draft = days.draft_day(db, user, day)
    answer = PlanDraft.of(day, draft, user)
    db.commit()
    return answer


@router.put(
    "/day/{day}/arrangement",
    response_model=PlanDayResponse,
    operation_id="arrange_plan_day",
    responses={**NO_ITEM, **NOT_OWNER, **_errors(409, ErrorCode.PLAN_DAY_FIXED)},
)
def arrange_day(day: date, body: PlanArrangement, user: CurrentUser, db: Db) -> PlanDayResponse:
    """Accept a draft, or the part of it the member kept: all of it or nothing."""
    with telling:
        for one in body.placed:
            plan.place_item(db, user, _item(db, user, one.item_id), day, minutes_of(one.start))
    answer = PlanDayResponse.of(days.read_day(db, user, day), user)
    db.commit()
    return answer


# ---- Items ----


@router.get("/items", response_model=PlanItemPage, operation_id="list_someday_plan_items")
def list_someday(user: CurrentUser, page: Pagination, db: Db) -> PlanItemPage:
    """Items without a day: important first, then those due sooner, then the oldest."""
    rows, total = plan.list_someday(db, user, limit=page.limit, offset=page.offset)
    return PlanItemPage(
        items=[PlanItemResponse.of(row, user) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/items",
    response_model=PlanItemResponse,
    status_code=201,
    operation_id="create_plan_item",
    responses={
        **_errors(404, ErrorCode.PLAN_ITEM_NOT_FOUND, ErrorCode.PLAN_PERSON_NOT_LINKED),
        **_errors(409, ErrorCode.PLAN_ITEM_LIMIT_REACHED, ErrorCode.PLAN_STEP_OF_STEP),
        **NOT_OWNER,
    },
)
def create_item(
    body: PlanItemCreate, user: CurrentUser, db: Db, settings: Config
) -> PlanItemResponse:
    """Write down an errand, or a step of an item. The section Planner turns on by itself."""
    open_section(db, user, Section.PLANNER)
    values = body.model_dump(exclude={"day", "start", "parent_id", "assignee_id"})
    with telling:
        item = plan.add_item(
            db,
            user,
            values,
            day=body.day,
            start=None if body.start is None else minutes_of(body.start),
            parent=None if body.parent_id is None else _item(db, user, body.parent_id),
            assignee_id=body.assignee_id,
            max_items=settings.max_plan_items_per_user,
        )
    return _shown(db, user, item)


@router.post(
    "/titles",
    response_model=PlanItemResponse,
    status_code=201,
    operation_id="plan_title",
    responses=_errors(404, ErrorCode.TITLE_NOT_FOUND),
)
def plan_title(body: PlanTitleAdd, user: CurrentUser, db: Db) -> PlanItemResponse:
    """Put a title of a watchlist into the plan. Planning it again moves it."""
    title = get_title_for_member(db, body.title_id, user.id)
    if title is None:
        raise ApiError(404, ErrorCode.TITLE_NOT_FOUND)
    start = minutes_of(body.start)
    item = WATCHLIST.add(db, user, title, body.day, start)
    # It may have been taken off the plan or watched before: the member wants it again.
    item.status = PlanStatus.PLANNED
    item.done_at = None
    plan.place_item(db, user, item, body.day, start)
    return _shown(db, user, item)


@router.get(
    "/items/{item_id}",
    response_model=PlanItemResponse,
    operation_id="get_plan_item",
    responses=NO_ITEM,
)
def get_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> PlanItemResponse:
    return PlanItemResponse.of(_item(db, user, item_id), user)


@router.patch(
    "/items/{item_id}",
    response_model=PlanItemResponse,
    operation_id="update_plan_item",
    responses={
        **_errors(404, ErrorCode.PLAN_ITEM_NOT_FOUND, ErrorCode.PLAN_PERSON_NOT_LINKED),
        **NOT_OWNER,
        **_errors(409, ErrorCode.PLAN_FIELD_NOT_EDITABLE, ErrorCode.PLAN_DAY_FIXED),
    },
)
def update_item(
    item_id: uuid.UUID, body: PlanItemUpdate, user: CurrentUser, db: Db
) -> PlanItemResponse:
    """Change an item, move it or hand it over."""
    item = _item(db, user, item_id)
    changes = body.model_dump(exclude_unset=True)
    moves = changes.keys() & {"day", "start"}
    hands = "assignee_id" in changes
    fields = {
        name: value
        for name, value in changes.items()
        if name not in {"day", "start", "assignee_id"}
    }
    with telling:
        plan.change_item(db, user, item, fields)
        if moves:
            day = body.day if "day" in changes else item.day
            if "start" in changes:
                start = None if body.start is None else minutes_of(body.start)
            else:
                start = None if item.start_at is None else local(user, item.start_at)[1]
            plan.place_item(db, user, item, day, start)
        if hands:
            people.give(db, user, item, body.assignee_id)
    return _shown(db, user, item)


@router.delete(
    "/items/{item_id}",
    status_code=204,
    operation_id="delete_plan_item",
    responses={**NO_ITEM, **NOT_OWNER},
)
def delete_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Take an item off the plan. The record of its section stays."""
    with telling:
        plan.remove_item(db, user, _item(db, user, item_id))
    db.commit()
    return Response(status_code=204)


@router.post(
    "/items/{item_id}/done",
    response_model=PlanDone,
    operation_id="finish_plan_item",
    responses={**NO_ITEM, **_errors(409, ErrorCode.PLAN_DONE_IN_SECTION)},
)
def finish_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> PlanDone:
    """Mark it done. The section hears about it, and the member's chains go on."""
    item = _item(db, user, item_id)
    with telling:
        started = plan.finish_item(db, user, item)
    return PlanDone(item=_shown(db, user, item), started=[_shown(db, user, one) for one in started])


@router.post(
    "/items/{item_id}/reopen",
    response_model=PlanItemResponse,
    operation_id="reopen_plan_item",
    responses={**NO_ITEM, **_errors(409, ErrorCode.PLAN_DONE_IN_SECTION)},
)
def reopen_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> PlanItemResponse:
    """Take back "done" or "not this time"."""
    item = _item(db, user, item_id)
    with telling:
        plan.reopen_item(db, user, item)
    return _shown(db, user, item)


@router.post(
    "/items/{item_id}/skip",
    response_model=PlanItemResponse,
    operation_id="skip_plan_item",
    responses={**NO_ITEM, **NOT_OWNER},
)
def skip_item(item_id: uuid.UUID, user: CurrentUser, db: Db) -> PlanItemResponse:
    """Not this time. The series, if there is one, stays as it is."""
    item = _item(db, user, item_id)
    with telling:
        plan.skip_item(db, user, item)
    return _shown(db, user, item)


@router.post(
    "/items/{item_id}/postpone",
    response_model=PlanItemResponse,
    operation_id="postpone_plan_item",
    responses={
        **NO_ITEM,
        **NOT_OWNER,
        **_errors(409, ErrorCode.PLAN_DAY_FIXED, ErrorCode.PLAN_NO_FREE_TIME),
    },
)
def postpone_item(
    item_id: uuid.UUID, body: PlanPostpone, user: CurrentUser, db: Db
) -> PlanItemResponse:
    item = _item(db, user, item_id)
    with telling:
        days.postpone(db, user, item, body.to)
    return _shown(db, user, item)


@router.post(
    "/items/{item_id}/answer",
    status_code=204,
    operation_id="answer_plan_item",
    responses={**NO_ITEM, **NOT_OWNER},
)
def answer_item(item_id: uuid.UUID, body: PlanAnswer, user: CurrentUser, db: Db) -> Response:
    """Take an item that was handed to you, or give it back."""
    with telling:
        plan.answer_item(db, user, _item(db, user, item_id), take=body.take, note=body.note)
    db.commit()
    return Response(status_code=204)


# ---- Suggestions ----

NO_SUGGESTION = _errors(404, ErrorCode.PLAN_SUGGESTION_NOT_FOUND)


@router.post(
    "/suggestions/{suggestion_id}/accept",
    response_model=PlanItemResponse,
    operation_id="accept_plan_suggestion",
    responses=NO_SUGGESTION,
)
def accept_suggestion(
    suggestion_id: uuid.UUID, body: PlanSuggestionAccept, user: CurrentUser, db: Db
) -> PlanItemResponse:
    row = plan.get_suggestion(db, user, suggestion_id)
    if row is None:
        raise ApiError(404, ErrorCode.PLAN_SUGGESTION_NOT_FOUND)
    start = None if body.start is None else minutes_of(body.start)
    return _shown(db, user, plan.accept_suggestion(db, user, row, body.day, start))


@router.post(
    "/suggestions/{suggestion_id}/reject",
    status_code=204,
    operation_id="reject_plan_suggestion",
    responses=NO_SUGGESTION,
)
def reject_suggestion(suggestion_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Not now: this offer does not come again."""
    row = plan.get_suggestion(db, user, suggestion_id)
    if row is None:
        raise ApiError(404, ErrorCode.PLAN_SUGGESTION_NOT_FOUND)
    row.status = SuggestionStatus.REJECTED
    db.commit()
    return Response(status_code=204)


# ---- Hours and chains ----


@router.get("/hours", response_model=PlanHours, operation_id="get_plan_hours")
def get_hours(user: CurrentUser, db: Db) -> PlanHours:
    answer = PlanHours.of(preferences.get_settings_of(db, user))
    db.commit()
    return answer


@router.put("/hours", response_model=PlanHours, operation_id="put_plan_hours")
def put_hours(body: PlanHours, user: CurrentUser, db: Db) -> PlanHours:
    row: PlanSettings = preferences.get_settings_of(db, user)
    row.day_start = minutes_of(body.day_start)
    row.day_end = minutes_of(body.day_end)
    row.work_start = minutes_of(body.work_start)
    row.work_end = minutes_of(body.work_end)
    row.work_days = body.work_days
    db.commit()
    return PlanHours.of(row)


@router.get("/chains", response_model=PlanChainPage, operation_id="list_plan_chains")
def list_chains(user: CurrentUser, page: Pagination, db: Db) -> PlanChainPage:
    rows, total = preferences.list_chains(db, user, limit=page.limit, offset=page.offset)
    answer = PlanChainPage(
        items=[PlanChainResponse.of(row) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )
    db.commit()
    return answer


@router.post(
    "/chains",
    response_model=PlanChainResponse,
    status_code=201,
    operation_id="create_plan_chain",
    responses=_errors(409, ErrorCode.PLAN_CHAIN_LIMIT_REACHED),
)
def create_chain(
    body: PlanChainPut, user: CurrentUser, db: Db, settings: Config
) -> PlanChainResponse:
    with telling:
        row = preferences.add_chain(
            db, user, body.model_dump(), max_chains=settings.max_plan_chains_per_user
        )
    db.commit()
    return PlanChainResponse.of(row)


NO_CHAIN = _errors(404, ErrorCode.NOT_FOUND)


@router.put(
    "/chains/{chain_id}",
    response_model=PlanChainResponse,
    operation_id="put_plan_chain",
    responses=NO_CHAIN,
)
def put_chain(
    chain_id: uuid.UUID, body: PlanChainPut, user: CurrentUser, db: Db
) -> PlanChainResponse:
    row = preferences.get_chain(db, user, chain_id)
    if row is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    for name, value in body.model_dump().items():
        setattr(row, name, value)
    db.commit()
    return PlanChainResponse.of(row)


@router.delete(
    "/chains/{chain_id}", status_code=204, operation_id="delete_plan_chain", responses=NO_CHAIN
)
def delete_chain(chain_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    row = preferences.get_chain(db, user, chain_id)
    if row is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    db.delete(row)
    db.commit()
    return Response(status_code=204)


# ---- People ----


@router.get("/people", response_model=PlanLinkPage, operation_id="list_plan_people")
def list_people(user: CurrentUser, page: Pagination, db: Db) -> PlanLinkPage:
    """People you may hand items to, and questions about it that wait."""
    rows, total = people.list_links(db, user, limit=page.limit, offset=page.offset)
    return PlanLinkPage(
        items=[PlanLink.of(row, user) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.get("/people/known", response_model=PlanPersonPage, operation_id="list_known_plan_people")
def list_known_people(user: CurrentUser, page: Pagination, db: Db) -> PlanPersonPage:
    """People you know and have not asked yet."""
    rows, total = people.list_known(db, user, limit=page.limit, offset=page.offset)
    return PlanPersonPage(
        items=[PlanPersonBrief.of(row) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/people",
    response_model=PlanLink,
    status_code=201,
    operation_id="ask_plan_person",
    responses=_errors(404, ErrorCode.PERSON_NOT_FOUND),
)
def ask_person(body: PlanLinkCreate, user: CurrentUser, db: Db) -> PlanLink:
    """Ask a person you know to exchange items. They can hand items to you too."""
    with telling:
        row = people.ask(db, user, body.user_id)
    db.commit()
    return PlanLink.of(row, user)


NOT_LINKED = _errors(404, ErrorCode.PLAN_PERSON_NOT_LINKED)


@router.post(
    "/people/{person_id}/agree",
    response_model=PlanLink,
    operation_id="agree_plan_person",
    responses=NOT_LINKED,
)
def agree_person(person_id: uuid.UUID, user: CurrentUser, db: Db) -> PlanLink:
    with telling:
        row = people.agree(db, user, person_id)
    db.commit()
    return PlanLink.of(row, user)


@router.delete(
    "/people/{person_id}",
    status_code=204,
    operation_id="part_plan_person",
    responses=NOT_LINKED,
)
def part_person(person_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Decline the question or end the exchange. Open items go back to their owners."""
    with telling:
        people.part(db, user, person_id)
    db.commit()
    return Response(status_code=204)
