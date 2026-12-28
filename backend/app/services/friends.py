"""Friends of a member, for every section of LifeBase.

A member asks a person they know or have found by the exact username, and the person
accepts. Whoever signs up with a member's link is their friend at once. A declined request
disappears for both without a word; the same person may be asked again, but only so many
times within REPEAT_PERIOD, as with invitations to a watchlist. A section that lets
something be handed to a friend does three things:

1. checks `are_friends` before it stores the person, in its own column;
2. shows the choice from `list_people(...).friends` (GET /friends on the website);
3. registers `on_parting`, to take back what the two handed to each other when they part.

Functions do not commit: the caller does.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Friendship, User
from app.models.common import utc_now
from app.services.invitations import REPEAT_PERIOD
from app.services.people import (
    PersonNotFoundError,
    get_person,
    is_known_to,
    is_reachable,
    shares_a_home_with,
)

# How many people a member knows are offered to be asked.
KNOWN_SHOWN = 20
# Friends and requests sent are limited, requests received are not: the newest are shown.
RECEIVED_SHOWN = 50

type PartingHandler = Callable[[Session, uuid.UUID, uuid.UUID], None]
_parting: list[PartingHandler] = []


class FriendLimitError(Exception):
    """The member has as many friends and sent requests as allowed."""


class AskedTooOftenError(Exception):
    """The member asked this person as many times within REPEAT_PERIOD as allowed."""


class FriendState(StrEnum):
    NONE = "none"
    # The member has asked and waits.
    SENT = "sent"
    # The member was asked and has not answered.
    RECEIVED = "received"
    FRIEND = "friend"


@dataclass
class People:
    friends: list[User] = field(default_factory=list)
    received: list[User] = field(default_factory=list)
    sent: list[User] = field(default_factory=list)
    # Whom the member knows from elsewhere and has not asked.
    known: list[User] = field(default_factory=list)


def on_parting(handler: PartingHandler) -> None:
    """Call this when two members stop being friends, before their row is gone."""
    if handler not in _parting:
        _parting.append(handler)


def _pair(one: uuid.UUID, other: uuid.UUID) -> tuple[uuid.UUID, uuid.UUID]:
    # The database compares ids as their hex text, and so does this.
    first, second = sorted((one, other), key=lambda value: value.hex)
    return first, second


def _between(session: Session, one: uuid.UUID, other: uuid.UUID) -> Friendship | None:
    return session.get(Friendship, _pair(one, other))


def _state(row: Friendship | None, user_id: uuid.UUID) -> FriendState:
    if row is None or row.closed_at is not None:
        return FriendState.NONE
    if row.accepted_at is not None:
        return FriendState.FRIEND
    return FriendState.SENT if row.asked_by == user_id else FriendState.RECEIVED


def are_friends(session: Session, one: uuid.UUID, other: uuid.UUID) -> bool:
    row = _between(session, one, other)
    return row is not None and row.accepted_at is not None


def state_of(session: Session, user_id: uuid.UUID, other_id: uuid.UUID) -> FriendState:
    return _state(_between(session, user_id, other_id), user_id)


def _rows_of(session: Session, user_id: uuid.UUID) -> list[Friendship]:
    """Newest first."""
    return list(
        session.scalars(
            select(Friendship)
            .where(or_(Friendship.first_id == user_id, Friendship.second_id == user_id))
            .order_by(Friendship.asked_at.desc())
        )
    )


def _other(row: Friendship, user_id: uuid.UUID) -> uuid.UUID:
    return row.second_id if row.first_id == user_id else row.first_id


def list_people(session: Session, user_id: uuid.UUID) -> People:
    """The member's friends, open requests and people they may ask, each by name. Accounts
    that are disabled or about to be deleted are left out."""
    states: dict[uuid.UUID, FriendState] = {}
    received = 0
    for row in _rows_of(session, user_id):
        state = _state(row, user_id)
        if state is FriendState.RECEIVED:
            received += 1
            if received > RECEIVED_SHOWN:
                continue
        if state is not FriendState.NONE:
            states[_other(row, user_id)] = state
    people = People()
    lists = {
        FriendState.FRIEND: people.friends,
        FriendState.RECEIVED: people.received,
        FriendState.SENT: people.sent,
    }
    by_name = (func.lower(User.display_name), User.id)
    for user in session.scalars(
        select(User).where(User.id.in_(states), is_reachable()).order_by(*by_name)
    ):
        lists[states[user.id]].append(user)
    people.known = list(
        session.scalars(
            select(User)
            .where(
                or_(is_known_to(user_id), shares_a_home_with(user_id)),
                is_reachable(),
                User.id.not_in(states),
            )
            .order_by(*by_name)
            .limit(KNOWN_SHOWN)
        )
    )
    return people


def _check_room(session: Session, user_id: uuid.UUID, max_friends: int) -> None:
    """Requests of others do not count: nobody can fill up somebody else's list."""
    taken = session.scalar(
        select(func.count())
        .select_from(Friendship)
        .where(
            or_(Friendship.first_id == user_id, Friendship.second_id == user_id),
            Friendship.closed_at.is_(None),
            or_(
                Friendship.accepted_at.is_not(None),
                Friendship.asked_by == user_id,
            ),
        )
    )
    if (taken or 0) >= max_friends:
        raise FriendLimitError


def ask(
    session: Session,
    user: User,
    person_id: uuid.UUID,
    *,
    max_friends: int,
    max_repeats: int,
    now: datetime | None = None,
) -> FriendState:
    """Ask a person to be friends; if they have asked first, this accepts it. Asking again
    while the request waits changes nothing."""
    moment = now or utc_now()
    person = get_person(session, person_id)
    if person.id == user.id:
        raise PersonNotFoundError
    row = _between(session, user.id, person.id)
    if row is None:
        _check_room(session, user.id, max_friends)
        first, second = _pair(user.id, person.id)
        try:
            with session.begin_nested():
                session.add(
                    Friendship(
                        first_id=first,
                        second_id=second,
                        asked_by=user.id,
                        asked_at=moment,
                        counted_from=moment,
                    )
                )
        except IntegrityError:
            # The two asked each other at the same moment: the other request was first.
            session.expire_all()
        row = session.get_one(Friendship, (first, second))
    state = _state(row, user.id)
    if state is FriendState.RECEIVED:
        _check_room(session, user.id, max_friends)
        row.accepted_at = moment
    elif state is FriendState.NONE:
        _check_room(session, user.id, max_friends)
        if row.asked_by == user.id and row.counted_from > moment - REPEAT_PERIOD:
            if row.times >= max_repeats:
                raise AskedTooOftenError
            row.times += 1
        else:
            row.asked_by, row.times, row.counted_from = user.id, 1, moment
        row.asked_at, row.closed_at = moment, None
    session.flush()
    return _state(row, user.id)


def befriend(session: Session, inviter_id: uuid.UUID, newcomer: User) -> None:
    """A person signed up with a member's link: the two are friends at once. The limit does
    not stop it, because the member has let the person in already."""
    first, second = _pair(inviter_id, newcomer.id)
    session.add(
        Friendship(first_id=first, second_id=second, asked_by=inviter_id, accepted_at=utc_now())
    )
    session.flush()


def part(session: Session, user_id: uuid.UUID, person_id: uuid.UUID) -> None:
    """End a friendship, take a request back or decline one. The other person is not told."""
    row = _between(session, user_id, person_id)
    if row is None or row.closed_at is not None:
        raise PersonNotFoundError
    if row.accepted_at is not None:
        _end(session, row)
    else:
        row.closed_at = utc_now()
    session.flush()


def purge_closed(session: Session, now: datetime | None = None) -> int:
    """Delete closed requests that no longer count towards REPEAT_PERIOD."""
    result = session.execute(
        delete(Friendship).where(
            Friendship.closed_at.is_not(None),
            Friendship.counted_from <= (now or utc_now()) - REPEAT_PERIOD,
        )
    )
    return int(getattr(result, "rowcount", 0) or 0)


def _end(session: Session, row: Friendship) -> None:
    if row.accepted_at is not None:
        for handler in _parting:
            handler(session, row.first_id, row.second_id)
    session.delete(row)


def forget(session: Session, user_id: uuid.UUID) -> None:
    """The account is about to be deleted: part with everybody."""
    for row in _rows_of(session, user_id):
        _end(session, row)
    session.flush()
