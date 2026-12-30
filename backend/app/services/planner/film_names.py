"""The names of films in the plan. They are copies of TMDB's, which the TMDB API terms allow
to keep for 6 months at most, so the daily refresh of TMDB data goes over them too."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.planner import PlanItem, PlanSource
from app.services.planner.sections import OF_SECTION, WATCHLIST

# Items read at a time.
BATCH = 500


def refresh_names(session: Session) -> int:
    """Give every film in the plan the name it has in its watchlist now; one that is gone from
    there leaves the plan. Returns how many there are. Commits after each batch."""
    seen, last = 0, uuid.UUID(int=0)
    while True:
        items = session.scalars(
            select(PlanItem)
            .where(PlanItem.source_section == PlanSource.WATCHLIST, OF_SECTION, PlanItem.id > last)
            .order_by(PlanItem.id)
            .limit(BATCH)
        ).all()
        if not items:
            return seen
        seen, last = seen + len(items), items[-1].id
        for item in items:
            WATCHLIST.rename(session, item)
        session.commit()
