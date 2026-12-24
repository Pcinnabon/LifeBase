"""The section Health: body weight, one value per local day, an optional goal and a
period's summary. Personal: only the member sees them."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import BodyWeight, BodyWeightGoal
from app.schemas.body_weights import (
    BodyWeightGoalPut,
    BodyWeightGoalResponse,
    BodyWeightPage,
    BodyWeightPeriod,
    BodyWeightPut,
    BodyWeightResponse,
    BodyWeightStats,
)
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.services.body_weights import (
    FutureDateError,
    get_goal,
    get_weight,
    list_weights,
    put_goal,
    put_weight,
    weight_stats,
)
from app.services.local_dates import user_today

# "health" is the tag of the server's own check (routers/health.py).
router = APIRouter(tags=["body-weight"])


@router.get("/body-weights", response_model=BodyWeightPage, operation_id="list_body_weights")
def list_my_weights(
    user: CurrentUser, page: Pagination, db: Annotated[Session, Depends(get_db)]
) -> BodyWeightPage:
    """The member's body weights, newest day first."""
    rows, total = list_weights(db, user, limit=page.limit, offset=page.offset)
    return BodyWeightPage(
        items=[BodyWeightResponse.model_validate(row) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.put(
    "/body-weights/{day}",
    response_model=BodyWeightResponse,
    operation_id="put_body_weight",
    responses={
        422: {
            "model": ErrorResponse,
            "description": "The day has not come yet in the member's time zone "
            "(code: body_weight_future_date)",
        }
    },
)
def put_my_weight(
    day: date, body: BodyWeightPut, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> BodyWeight:
    """Record the member's weight for a day (an ISO date, today or earlier in the member's
    time zone); a second value for the same day replaces the first. With `moved_from` the
    record moves here from another day. The section Health turns on by itself."""
    try:
        row = put_weight(db, user, day, body.weight_kg, moved_from=body.moved_from)
    except FutureDateError:
        raise ApiError(422, ErrorCode.BODY_WEIGHT_FUTURE_DATE) from None
    db.commit()
    return row


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No weight for that day (code: not_found)"}
}


@router.delete(
    "/body-weights/{day}", status_code=204, operation_id="delete_body_weight", responses=NOT_FOUND
)
def delete_my_weight(
    day: date, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Response:
    row = get_weight(db, user, day)
    if row is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    db.delete(row)
    db.commit()
    return Response(status_code=204)


GOAL_NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No goal is set (code: not_found)"}
}


@router.get(
    "/body-weight-goal",
    response_model=BodyWeightGoalResponse,
    operation_id="get_body_weight_goal",
    responses=GOAL_NOT_FOUND,
)
def get_my_goal(user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> BodyWeightGoal:
    """The member's goal weight, if they set one."""
    goal = get_goal(db, user)
    if goal is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    return goal


@router.put(
    "/body-weight-goal", response_model=BodyWeightGoalResponse, operation_id="put_body_weight_goal"
)
def put_my_goal(
    body: BodyWeightGoalPut, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> BodyWeightGoal:
    """Set or replace the member's goal weight. The goal is optional and has no deadline.
    The section Health turns on by itself."""
    goal = put_goal(db, user, body.weight_kg)
    db.commit()
    return goal


@router.delete(
    "/body-weight-goal",
    status_code=204,
    operation_id="delete_body_weight_goal",
    responses=GOAL_NOT_FOUND,
)
def delete_my_goal(user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> Response:
    goal = get_goal(db, user)
    if goal is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    db.delete(goal)
    db.commit()
    return Response(status_code=204)


@router.get(
    "/stats/body-weight", response_model=BodyWeightStats, operation_id="get_body_weight_stats"
)
def get_my_weight_stats(
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    period: Annotated[
        BodyWeightPeriod, Query(description="The period ending on the member's today.")
    ] = BodyWeightPeriod.QUARTER,
) -> BodyWeightStats:
    """The member's body weight over a period: its weights for a chart, the change from
    its first weight to its last, the lowest and highest, the latest two weights and the
    distance to the goal."""
    stats = weight_stats(db, user, period, user_today(user))
    return BodyWeightStats(
        period=period,
        first=stats.first,
        last=stats.last,
        points=[BodyWeightResponse.model_validate(row) for row in stats.points],
        change_kg=stats.change_kg,
        min_kg=stats.min_kg,
        max_kg=stats.max_kg,
        latest=BodyWeightResponse.model_validate(stats.latest) if stats.latest else None,
        previous=BodyWeightResponse.model_validate(stats.previous) if stats.previous else None,
        goal_kg=stats.goal_kg,
        to_goal_kg=stats.to_goal_kg,
    )
