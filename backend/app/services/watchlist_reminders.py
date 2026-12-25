"""What the section Watchlists reminds of."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    ReminderImportance,
    Section,
    Title,
    TitleRating,
    TitleStatus,
    User,
    WatchlistMember,
)
from app.services.reminders.kinds import ReminderKind, Waiting


def watching_titles(session: Session, user: User) -> int:
    """Started entries of the member's watchlists."""
    mine = select(WatchlistMember.watchlist_id).where(WatchlistMember.user_id == user.id)
    return (
        session.scalar(
            select(func.count())
            .select_from(Title)
            .where(Title.watchlist_id.in_(mine), Title.status == TitleStatus.NOW)
        )
        or 0
    )


def unrated_titles(session: Session, user: User) -> int:
    """Watched entries of the member's watchlists that they have not rated."""
    mine = select(WatchlistMember.watchlist_id).where(WatchlistMember.user_id == user.id)
    rated = select(TitleRating.title_id).where(TitleRating.user_id == user.id)
    return (
        session.scalar(
            select(func.count())
            .select_from(Title)
            .where(
                Title.watchlist_id.in_(mine),
                Title.status == TitleStatus.DONE,
                Title.id.not_in(rated),
            )
        )
        or 0
    )


REMINDERS = (
    ReminderKind(
        id="watchlist.watching",
        section=Section.WATCHLIST,
        trigger=Waiting(count=watching_titles),
    ),
    ReminderKind(
        id="watchlist.unrated",
        section=Section.WATCHLIST,
        trigger=Waiting(count=unrated_titles),
        importance=ReminderImportance.LOW,
    ),
)
