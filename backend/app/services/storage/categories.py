"""Categories: what a thing is. A starting set everybody in the household can change."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Household, StorageCategory

# Things in the freezer do not spoil by the usual number of days.
FROZEN = "frozen"

# Clients translate the codes.
STARTING = (
    "dairy",
    "meat",
    "produce",
    "bakery",
    "grocery",
    "drinks",
    FROZEN,
    "cleaning",
    "hygiene",
)

# Nothing to cook from.
INEDIBLE = ("cleaning", "hygiene")


class CategoryLimitError(Exception):
    """As many categories as allowed."""


class CategoryNameTakenError(Exception):
    pass


def list_categories(session: Session, household: Household) -> list[StorageCategory]:
    return list(
        session.scalars(
            select(StorageCategory)
            .where(StorageCategory.household_id == household.id)
            .order_by(StorageCategory.position, StorageCategory.created_at)
        )
    )


def ensure_categories(session: Session, household: Household) -> list[StorageCategory]:
    found = list_categories(session, household)
    if found:
        return found
    try:
        with session.begin_nested():
            session.add_all(
                StorageCategory(household_id=household.id, code=code, position=position)
                for position, code in enumerate(STARTING)
            )
    except IntegrityError:
        # Another request of the same first visit has made them.
        pass
    return list_categories(session, household)


def codes_of(rows: list[StorageCategory]) -> dict[str, uuid.UUID]:
    return {row.code: row.id for row in rows if row.code is not None}


def get_category(
    session: Session, household: Household, category_id: uuid.UUID
) -> StorageCategory | None:
    return session.scalars(
        select(StorageCategory).where(
            StorageCategory.household_id == household.id, StorageCategory.id == category_id
        )
    ).one_or_none()


def _check_name(
    session: Session,
    household: Household,
    name: str,
    but: uuid.UUID | None = None,
) -> None:
    query = select(StorageCategory.id).where(
        StorageCategory.household_id == household.id,
        func.lower(StorageCategory.name) == name.lower(),
    )
    if any(found != but for found in session.scalars(query)):
        raise CategoryNameTakenError


def create_category(
    session: Session, household: Household, *, name: str, most: int
) -> StorageCategory:
    known = ensure_categories(session, household)
    if len(known) >= most:
        raise CategoryLimitError
    _check_name(session, household, name)
    category = StorageCategory(
        household_id=household.id,
        name=name,
        position=max((row.position for row in known), default=-1) + 1,
    )
    session.add(category)
    session.flush()
    return category


def rename_category(
    session: Session, household: Household, category: StorageCategory, name: str
) -> None:
    _check_name(session, household, name, but=category.id)
    category.name = name
    session.flush()
