"""Categories: a starting set everybody can change, and the member's own."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.orm import Session

from app.models import ExpenseCategory, User

# Code and picture, in the order they are offered. Clients translate the codes.
STARTING: tuple[tuple[str, str], ...] = (
    ("groceries", "cart"),
    ("cafes", "coffee"),
    ("transport", "taxi"),
    ("fuel", "fuel"),
    ("car", "car"),
    ("home", "home"),
    ("bills", "receipt"),
    ("health", "health"),
    ("beauty", "beauty"),
    ("clothes", "clothes"),
    ("fun", "ticket"),
    ("subscriptions", "repeat"),
    ("travel", "plane"),
    ("gifts", "gift"),
    ("alcohol", "wine"),
    ("other", "dots"),
)


class CategoryLimitError(Exception):
    """The member has as many categories as allowed."""


class CategoryNameTakenError(Exception):
    pass


def list_categories(session: Session, user: User) -> list[ExpenseCategory]:
    return list(
        session.scalars(
            select(ExpenseCategory)
            .where(ExpenseCategory.user_id == user.id)
            .order_by(ExpenseCategory.position, ExpenseCategory.created_at)
        )
    )


def ensure_categories(session: Session, user: User) -> list[ExpenseCategory]:
    """The member's categories; the first time, the starting set. A member who deleted them
    all gets the set again: spending needs somewhere to go."""
    found = list_categories(session, user)
    if found:
        return found
    # A page asks for several things at once: whoever comes second finds the set made.
    insert = postgresql.insert if session.get_bind().dialect.name == "postgresql" else sqlite.insert
    session.execute(
        insert(ExpenseCategory).on_conflict_do_nothing(
            index_elements=[ExpenseCategory.user_id, ExpenseCategory.code]
        ),
        [
            {"user_id": user.id, "code": code, "icon": icon, "position": position}
            for position, (code, icon) in enumerate(STARTING)
        ],
    )
    return list_categories(session, user)


def get_category(session: Session, user: User, category_id: uuid.UUID) -> ExpenseCategory | None:
    return session.scalars(
        select(ExpenseCategory).where(
            ExpenseCategory.user_id == user.id, ExpenseCategory.id == category_id
        )
    ).one_or_none()


def _name_taken(session: Session, user: User, name: str, but: uuid.UUID | None = None) -> bool:
    query = select(ExpenseCategory.id).where(
        ExpenseCategory.user_id == user.id, func.lower(ExpenseCategory.name) == name.lower()
    )
    return any(found != but for found in session.scalars(query))


def create_category(
    session: Session, user: User, *, name: str, icon: str, limit_minor: int | None, most: int
) -> ExpenseCategory:
    existing = ensure_categories(session, user)
    if len(existing) >= most:
        raise CategoryLimitError
    if _name_taken(session, user, name):
        raise CategoryNameTakenError
    category = ExpenseCategory(
        user_id=user.id,
        name=name,
        icon=icon,
        limit_minor=limit_minor,
        position=max((row.position for row in existing), default=-1) + 1,
    )
    session.add(category)
    session.flush()
    return category


def rename_category(session: Session, user: User, category: ExpenseCategory, name: str) -> None:
    if _name_taken(session, user, name, but=category.id):
        raise CategoryNameTakenError
    category.name = name
