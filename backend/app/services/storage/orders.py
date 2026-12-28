"""Orders of a household: what to order, what is on its way and what has come."""

import uuid
from datetime import date
from enum import StrEnum

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models import Household, StorageOrder
from app.models.common import utc_now

MAX_ORDERS = 300


class OrderState(StrEnum):
    TO_ORDER = "to_order"
    ORDERED = "ordered"
    RECEIVED = "received"


class OrderLimitError(Exception):
    """As many open orders as allowed."""


def state_of(order: StorageOrder) -> OrderState:
    if order.received_at is not None:
        return OrderState.RECEIVED
    return OrderState.TO_ORDER if order.ordered_at is None else OrderState.ORDERED


def set_state(order: StorageOrder, state: OrderState) -> None:
    if state_of(order) is state:
        return
    now = utc_now()
    if state is OrderState.TO_ORDER:
        order.ordered_at = order.received_at = None
    else:
        order.ordered_at = order.ordered_at or now
        order.received_at = now if state is OrderState.RECEIVED else None


def _of(household: Household, state: OrderState) -> Select[StorageOrder]:
    found = select(StorageOrder).where(StorageOrder.household_id == household.id)
    if state is OrderState.RECEIVED:
        return found.where(StorageOrder.received_at.is_not(None))
    found = found.where(StorageOrder.received_at.is_(None))
    if state is OrderState.TO_ORDER:
        return found.where(StorageOrder.ordered_at.is_(None))
    return found.where(StorageOrder.ordered_at.is_not(None))


def list_orders(
    session: Session, household: Household, state: OrderState, limit: int, offset: int
) -> tuple[list[StorageOrder], int]:
    """What comes first stands first; what has come, the last one first."""
    found = _of(household, state)
    order = (
        (StorageOrder.received_at.desc(),)
        if state is OrderState.RECEIVED
        else (func.coalesce(StorageOrder.due_on, date.max), StorageOrder.created_at)
    )
    total = session.scalar(select(func.count()).select_from(found.subquery())) or 0
    rows = session.scalars(found.order_by(*order, StorageOrder.id).limit(limit).offset(offset))
    return list(rows), total


def count_to_order(session: Session, household: Household) -> int:
    found = _of(household, OrderState.TO_ORDER)
    return session.scalar(select(func.count()).select_from(found.subquery())) or 0


def get_order(session: Session, household: Household, order_id: uuid.UUID) -> StorageOrder | None:
    return session.scalars(
        select(StorageOrder).where(
            StorageOrder.household_id == household.id, StorageOrder.id == order_id
        )
    ).one_or_none()


def make_room(session: Session, household: Household) -> None:
    """For one more. When there are as many as allowed, the one received first goes."""
    count = session.scalar(
        select(func.count())
        .select_from(StorageOrder)
        .where(StorageOrder.household_id == household.id)
    )
    if (count or 0) < MAX_ORDERS:
        return
    oldest = session.scalars(
        _of(household, OrderState.RECEIVED).order_by(StorageOrder.received_at).limit(1)
    ).one_or_none()
    if oldest is None:
        raise OrderLimitError
    session.delete(oldest)
