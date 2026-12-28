"""Orders of a household: from what to order to what has come."""

import uuid
from enum import StrEnum

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.models import Household, StockMovement, StorageOrder
from app.models.common import utc_now

MAX_ORDERS = 300


class OrderState(StrEnum):
    TO_ORDER = "to_order"
    ORDERED = "ordered"
    # It has arrived and waits to be picked up.
    READY = "ready"
    RECEIVED = "received"


class OrderLimitError(Exception):
    """As many open orders as allowed."""


def state_of(order: StorageOrder) -> OrderState:
    if order.received_at is not None:
        return OrderState.RECEIVED
    if order.arrived_at is not None:
        return OrderState.READY
    return OrderState.TO_ORDER if order.ordered_at is None else OrderState.ORDERED


def set_state(session: Session, order: StorageOrder, state: OrderState) -> None:
    """Moves it on or back. A mistaken "received" takes what it brought out of the storage."""
    before = state_of(order)
    if before is state:
        return
    now = utc_now()
    order.ordered_at = None if state is OrderState.TO_ORDER else order.ordered_at or now
    if state in (OrderState.TO_ORDER, OrderState.ORDERED):
        order.arrived_at = None
    elif state is OrderState.READY:
        order.arrived_at = order.arrived_at or now
    order.received_at = now if state is OrderState.RECEIVED else None
    if before is OrderState.RECEIVED and order.movement_id is not None:
        movement = session.get(StockMovement, order.movement_id)
        order.movement_id = None
        if movement is not None:
            session.delete(movement)


def _of(household: Household, state: OrderState) -> Select[StorageOrder]:
    row = StorageOrder
    found = select(row).where(row.household_id == household.id)
    if state is OrderState.RECEIVED:
        return found.where(row.received_at.is_not(None))
    found = found.where(row.received_at.is_(None))
    if state is OrderState.READY:
        return found.where(row.arrived_at.is_not(None))
    found = found.where(row.arrived_at.is_(None))
    if state is OrderState.TO_ORDER:
        return found.where(row.ordered_at.is_(None))
    return found.where(row.ordered_at.is_not(None))


def list_orders(
    session: Session, household: Household, state: OrderState, limit: int, offset: int
) -> tuple[list[StorageOrder], int]:
    """The oldest first; what has come, the last one first."""
    found = _of(household, state)
    order = (
        StorageOrder.received_at.desc() if state is OrderState.RECEIVED else StorageOrder.created_at
    )
    total = session.scalar(select(func.count()).select_from(found.subquery())) or 0
    rows = session.scalars(found.order_by(order, StorageOrder.id).limit(limit).offset(offset))
    return list(rows), total


def count_orders(session: Session, household: Household, state: OrderState) -> int:
    found = _of(household, state)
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
