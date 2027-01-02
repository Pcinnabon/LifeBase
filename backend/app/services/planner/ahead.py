"""The next times of errands that repeat.

A series keeps one open errand, so the plan has an item only for that one. Without the times
after it the days to come would look free. They are worked out by the rule whenever a day is
read and are stored nowhere: nothing can be done with them until their day comes.
"""

import uuid
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Errand, ErrandSeries, ErrandStatus, Section, User
from app.models.planner import (
    PlanAuthor,
    PlanCompletion,
    PlanHandover,
    PlanImportance,
    PlanItem,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanStatus,
    PlanWindow,
)
from app.schemas.errands import SeriesContent
from app.services.errands import repeats
from app.services.errands.access import visible
from app.services.local_dates import user_today
from app.services.planner.clock import local
from app.services.planner.errands import ref_of

USUAL_MINUTES = 30
NEVER = datetime.max.replace(tzinfo=UTC)


def items_ahead(session: Session, user: User, first: date, last: date) -> list[PlanItem]:
    """What these days bring by the rules, in the order of the clock. The items belong to no
    session: they are only to be shown and to take up their time."""
    # A friend in another part of the world has another date at the same moment.
    since, until = first - timedelta(days=1), last + timedelta(days=1)
    rows = session.execute(
        select(Errand, ErrandSeries, User)
        .join(ErrandSeries, ErrandSeries.id == Errand.series_id)
        .join(User, User.id == Errand.owner_user_id)
        .where(
            Errand.status == ErrandStatus.OPEN,
            Errand.on_date < until,
            ErrandSeries.rrule.is_not(None),
            visible(user),
        )
    ).all()
    rows = [row for row in rows if _is_done_by(user, row[0], row[1])]
    planned = _items_of(session, [errand.id for errand, _, _ in rows])
    found = []
    for errand, series, owner in rows:
        assert errand.on_date is not None and errand.occurs_on is not None
        # The series goes on after the open one, also when that one was moved.
        after = max(errand.on_date, errand.occurs_on, user_today(owner), since - timedelta(days=1))
        for day in repeats.dates_between(series, after, until):
            item = _item(user, owner, errand, series, day, planned.get(errand.id))
            shown = item.day if item.start_at is None else local(user, item.start_at)[0]
            if shown is not None and first <= shown <= last:
                item.day = shown
                found.append(item)
    return sorted(found, key=lambda item: (item.start_at or NEVER, item.title, item.id))


def _is_done_by(user: User, errand: Errand, series: ErrandSeries) -> bool:
    """Whether the next ones are this member's to do. A friend knows of them while they have
    the open one and have said "I will"."""
    person_id = SeriesContent.model_validate(series.content).person_id
    if errand.owner_user_id == user.id:
        return person_id is None and Section.PERSONAL in user.enabled_sections
    return person_id == user.id and errand.assignee_user_id == user.id and errand.accepted


def _items_of(session: Session, errand_ids: list[uuid.UUID]) -> dict[uuid.UUID, PlanItem]:
    refs = {ref_of(one): one for one in errand_ids}
    return {
        refs[item.source_ref]: item
        for item in session.scalars(
            select(PlanItem).where(
                PlanItem.source_section == PlanSource.PERSONAL, PlanItem.source_ref.in_(refs)
            )
        )
    }


def _item(
    user: User,
    owner: User,
    errand: Errand,
    series: ErrandSeries,
    day: date,
    planned: PlanItem | None,
) -> PlanItem:
    content = SeriesContent.model_validate(series.content)
    at = repeats.moment(owner, day, content.time)
    length = repeats.minutes_of(content.time, content.end)
    given = owner.id != user.id
    kind = PlanKind.ROUTINE
    if content.busy:
        kind = PlanKind.WORK
    elif planned is not None and planned.kind not in (PlanKind.WORK, PlanKind.TASK):
        kind = planned.kind
    item = PlanItem(
        # Always the same one, so a client can tell it from the others.
        id=uuid.uuid5(series.id, day.isoformat()),
        user_id=owner.id,
        source_section=PlanSource.PERSONAL,
        source_ref=ref_of(errand.id),
        kind=kind,
        title=content.title,
        note=content.notes,
        status=PlanStatus.PLANNED,
        day=day,
        # Of a deadline the day is what matters: it stands there without an hour.
        start_at=None if content.deadline else at,
        placed=False,
        duration_min=length or (USUAL_MINUTES if planned is None else planned.duration_min),
        window=PlanWindow.ANY if planned is None else planned.window,
        importance=PlanImportance(content.importance.value),
        place=PlanPlace.ANY if planned is None else planned.place,
        due_day=day if content.deadline else None,
        due_at=at if content.deadline else None,
        fixed_day=True,
        completion=PlanCompletion.PLAN,
        link=f"/personal/errands/{errand.id}",
        created_by=PlanAuthor.SECTION,
        checklist_done=0,
        checklist_total=len(content.steps),
        assignee_id=user.id if given else None,
        handover=PlanHandover.TAKEN if given else None,
        handover_note="",
    )
    item.owner = owner
    item.assignee = user if given else None
    item.steps = []
    return item
