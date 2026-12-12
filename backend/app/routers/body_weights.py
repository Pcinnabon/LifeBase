"""Body weight, one value per local day. Personal: only the member sees it."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import BodyWeight
from app.schemas.body_weights import BodyWeightPage, BodyWeightPut, BodyWeightResponse
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.services.body_weights import FutureDateError, get_weight, list_weights, put_weight

router = APIRouter(prefix="/body-weights", tags=["workouts"])


@router.get("", response_model=BodyWeightPage, operation_id="list_body_weights")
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
    "/{day}",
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
    time zone); a second value for the same day replaces the first."""
    try:
        row = put_weight(db, user, day, body.weight_kg)
    except FutureDateError:
        raise ApiError(422, ErrorCode.BODY_WEIGHT_FUTURE_DATE) from None
    db.commit()
    return row


NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No weight for that day (code: not_found)"}
}


@router.delete("/{day}", status_code=204, operation_id="delete_body_weight", responses=NOT_FOUND)
def delete_my_weight(
    day: date, user: CurrentUser, db: Annotated[Session, Depends(get_db)]
) -> Response:
    row = get_weight(db, user, day)
    if row is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    db.delete(row)
    db.commit()
    return Response(status_code=204)
