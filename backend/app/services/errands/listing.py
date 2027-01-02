"""Errands as a member reads them: by day, by label, by whose they are."""

import uuid
from collections.abc import Iterable, Sequence
from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, and_, case, exists, func, not_, select
from sqlalchemy.orm import Session

from app.models import (
    Errand,
    ErrandImportance,
    ErrandLabel,
    ErrandLabelIcon,
    ErrandLabelLink,
    ErrandSeries,
    ErrandStatus,
    ErrandStep,
    User,
)
from app.schemas.errands import (
    ErrandDetails,
    ErrandFilter,
    ErrandHome,
    ErrandLabelBrief,
    ErrandPerson,
    ErrandResponse,
    ErrandStepResponse,
    ErrandView,
    ErrandWhen,
)
from app.services.avatars import avatar_url
from app.services.errands import repeats
from app.services.errands.access import (
    asked,
    get_errand,
    is_closer,
    is_editor,
    listed,
    owned,
    to_do,
    visible,
)
from app.services.errands.errands import steps_of
from app.services.errands.labels import labels_by_errand
from app.services.local_dates import local_date, start_of_day, user_today
from app.services.profile import DefaultAvatar

NEXT_DATES = 3

_IMPORTANCE = case(
    {
        ErrandImportance.HIGH: 0,
        ErrandImportance.NORMAL: 1,
        ErrandImportance.LOW: 2,
    },
    value=Errand.importance,
)


# ---- Which ones ----


def _when(when: ErrandWhen, today: date) -> ColumnElement[bool]:
    return Errand.on_date <= today if when is ErrandWhen.TODAY else Errand.on_date > today


def _labelled(user: User, label_id: uuid.UUID | None = None) -> ColumnElement[bool]:
    """With this label of the member, or with any."""
    where = [
        ErrandLabelLink.errand_id == Errand.id,
        ErrandLabelLink.label_id == ErrandLabel.id,
        owned(user, ErrandLabel),
    ]
    if label_id is not None:
        where.append(ErrandLabel.id == label_id)
    return exists().where(*where)


def _whose(user: User, wanted: ErrandFilter) -> ColumnElement[bool]:
    if wanted is ErrandFilter.MINE:
        return to_do(user)
    if wanted is ErrandFilter.ASKED:
        return asked(user)
    return and_(owned(user, Errand), Errand.assignee_user_id.is_not(None))


def _where(
    user: User,
    today: date,
    *,
    view: ErrandView = ErrandView.OPEN,
    whose: ErrandFilter | None = None,
    when: ErrandWhen | None = None,
    label_id: uuid.UUID | None = None,
    unlabelled: bool = False,
    importance: ErrandImportance | None = None,
    repeating: bool = False,
    search: str | None = None,
) -> list[ColumnElement[bool]]:
    if view is ErrandView.CLOSED:
        # Nobody did what only took up its hours.
        where = [visible(user), Errand.status != ErrandStatus.OPEN, Errand.busy.is_(False)]
    elif view is ErrandView.DONE_TODAY:
        where = [
            visible(user),
            Errand.status == ErrandStatus.DONE,
            Errand.busy.is_(False),
            Errand.closed_at >= start_of_day(user, today),
        ]
    elif whose is ErrandFilter.ASKED:
        where = [visible(user)]
    else:
        where = [listed(user)]
    if whose is not None:
        where.append(_whose(user, whose))
    if when is not None:
        where.append(_when(when, today))
    if label_id is not None:
        where.append(_labelled(user, label_id))
    if unlabelled:
        where.append(not_(_labelled(user)))
    if importance is not None:
        where.append(Errand.importance == importance)
    if repeating:
        where.append(Errand.series_id.is_not(None))
    if search:
        where.append(Errand.title.icontains(search, autoescape=True))
    return where


def _order(view: ErrandView) -> tuple[Any, ...]:
    if view is not ErrandView.OPEN:
        return (Errand.closed_at.desc(), Errand.id)
    return (
        Errand.on_date.is_(None),
        Errand.on_date,
        Errand.at.is_(None),
        Errand.at,
        _IMPORTANCE,
        Errand.created_at,
        Errand.id,
    )


def _count(session: Session, where: Sequence[ColumnElement[bool]]) -> int:
    return session.scalar(select(func.count()).select_from(Errand).where(*where)) or 0


def list_errands(
    session: Session,
    user: User,
    *,
    limit: int,
    offset: int,
    view: ErrandView = ErrandView.OPEN,
    whose: ErrandFilter | None = None,
    when: ErrandWhen | None = None,
    label_id: uuid.UUID | None = None,
    unlabelled: bool = False,
    importance: ErrandImportance | None = None,
    repeating: bool = False,
    search: str | None = None,
) -> tuple[list[ErrandResponse], int]:
    where = _where(
        user,
        user_today(user),
        view=view,
        whose=whose,
        when=when,
        label_id=label_id,
        unlabelled=unlabelled,
        importance=importance,
        repeating=repeating,
        search=search,
    )
    rows = session.scalars(
        select(Errand).where(*where).order_by(*_order(view)).limit(limit).offset(offset)
    ).all()
    return describe(session, user, rows), _count(session, where)


def home(session: Session, user: User) -> ErrandHome:
    today = user_today(user)
    now, ahead = _when(ErrandWhen.TODAY, today), _when(ErrandWhen.AHEAD, today)
    given = _whose(user, ErrandFilter.GIVEN)
    row = session.execute(
        select(
            func.count().filter(now),
            func.count().filter(Errand.on_date < today),
            func.count().filter(ahead),
            func.min(case((ahead, Errand.on_date))),
            func.count().filter(given),
            func.count().filter(not_(_labelled(user))),
            func.min(case((Errand.on_date < today, Errand.on_date))),
        ).where(listed(user))
    ).one()
    asking = session.scalars(
        select(User)
        .join(Errand, Errand.owner_user_id == User.id)
        .where(asked(user))
        .order_by(Errand.created_at, Errand.id)
    ).all()
    return ErrandHome(
        empty=session.scalar(select(Errand.id).where(visible(user)).limit(1)) is None,
        today=row[0],
        late=row[1],
        late_on=row[6],
        ahead=row[2],
        ahead_on=row[3],
        given=row[4],
        unlabelled=row[5],
        asked=len(asking),
        asked_by=person_of(asking[0]) if asking else None,
    )


# ---- What is said about one ----


def person_of(user: User) -> ErrandPerson:
    return ErrandPerson(
        id=user.id,
        display_name=user.display_name,
        default_avatar=None if user.default_avatar is None else DefaultAvatar(user.default_avatar),
        avatar_url=avatar_url(user.avatar_token),
    )


def _people(session: Session, errands: Sequence[Errand]) -> dict[uuid.UUID, ErrandPerson]:
    ids = {
        user_id
        for one in errands
        for user_id in (one.owner_user_id, one.assignee_user_id, one.declined_by, one.closed_by)
        if user_id is not None
    }
    return {
        user.id: person_of(user) for user in session.scalars(select(User).where(User.id.in_(ids)))
    }


def _pairs(rows: Iterable[Any]) -> dict[uuid.UUID, tuple[int, int]]:
    return {key: (total, part) for key, total, part in rows}


def _knows_rule(user: User, errand: Errand) -> bool:
    """A friend who has closed an errand keeps it as it was; how its series goes on is the
    owner's own."""
    return errand.status is ErrandStatus.OPEN or errand.owner_user_id == user.id


def describe(session: Session, user: User, errands: Sequence[Errand]) -> list[ErrandResponse]:
    """Everything a row shows, with a fixed number of queries for any number of rows."""
    if not errands:
        return []
    today = user_today(user)
    ids = [one.id for one in errands]
    people = _people(session, errands)
    labels = labels_by_errand(session, user, ids)
    steps = _pairs(
        session.execute(
            select(
                ErrandStep.errand_id,
                func.count(),
                func.count().filter(ErrandStep.done.is_(True)),
            )
            .where(ErrandStep.errand_id.in_(ids))
            .group_by(ErrandStep.errand_id)
        )
    )
    series_ids = {one.series_id for one in errands if one.series_id is not None}
    series = {
        one.id: repeats.repeat_of(one)
        for one in session.scalars(select(ErrandSeries).where(ErrandSeries.id.in_(series_ids)))
    }

    def response(one: Errand) -> ErrandResponse:
        is_open = one.status is ErrandStatus.OPEN
        steps_total, steps_done = steps.get(one.id, (0, 0))
        # A moment is shown on the day of whoever looks.
        on_date = one.on_date if one.at is None else local_date(user, one.at)
        may_close = is_open and is_closer(user, one)
        return ErrandResponse(
            id=one.id,
            title=one.title,
            notes=one.notes,
            importance=one.importance,
            status=one.status,
            late=is_open and one.on_date is not None and one.on_date < today,
            date=on_date,
            time=repeats.clock_of(user, one.at),
            end=repeats.end_of(user, one),
            busy=one.busy,
            deadline=one.deadline,
            owner=None if one.owner_user_id == user.id else people.get(one.owner_user_id),
            person=people.get(one.assignee_user_id) if one.assignee_user_id else None,
            accepted=one.accepted,
            declined_by=people.get(one.declined_by) if one.declined_by else None,
            can_edit=is_open and is_editor(user, one),
            can_close=may_close,
            labels=[
                ErrandLabelBrief(id=label.id, name=label.name, icon=ErrandLabelIcon(label.icon))
                for label in labels.get(one.id, [])
            ],
            steps_done=steps_done,
            steps_total=steps_total,
            repeat=series.get(one.series_id) if one.series_id and _knows_rule(user, one) else None,
            origin=one.origin,
            closed_at=one.closed_at,
            closed_by=people.get(one.closed_by) if one.closed_by else None,
            created_at=one.created_at,
            updated_at=one.updated_at,
        )

    return [response(one) for one in errands]


def details(session: Session, user: User, errand_id: uuid.UUID) -> ErrandDetails:
    errand = get_errand(session, user, errand_id)
    dates: list[date] = []
    if errand.series_id is not None and errand.occurs_on is not None and _knows_rule(user, errand):
        series = session.get_one(ErrandSeries, errand.series_id)
        dates = repeats.next_dates(series, errand.occurs_on, NEXT_DATES)
    return ErrandDetails(
        **describe(session, user, [errand])[0].model_dump(),
        steps=[ErrandStepResponse.model_validate(step) for step in steps_of(session, errand)],
        next_dates=dates,
    )
