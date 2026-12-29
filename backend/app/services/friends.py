"""Friends of a member, for every section of LifeBase.

A member asks a person they know or have found by the exact username, and the person
accepts. Whoever signs up with a member's link is their friend at once. A declined request
disappears for both without a word; the same person may be asked again, but only so many
times within REPEAT_PERIOD, as with invitations to a watchlist. A section that lets
something be handed to a friend does three things:

1. checks `are_friends` before it stores the person, in its own column;
2. shows the choice from `list_people(...).friends` (GET /friends on the website);
3. registers `on_parting`, to take back what the two handed to each other when they part,
   and `on_leaving`, to give back what a member was handed once they ask to delete their
   account.

Functions do not commit: the caller does.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum

from sqlalchemy import delete, func, or_, select, update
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
type LeavingHandler = Callable[[Session, uuid.UUID], None]
_leaving: list[LeavingHandler] = []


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


def on_leaving(handler: LeavingHandler) -> None:
    """Call this when a member asks to delete their account. They stay a friend: the account
    can still come back."""
    if handler not in _leaving:
        _leaving.append(handler)


def _pair(one: uuid.UUID, other: uuid.UUID) -> tuple[uuid.UUID, uuid.UUID]:
    # The database compares ids as their hex text, and so does this.
    first, second = sorted((one, other), key=lambda value: value.hex)
    return first, second


def _between(session: Session, one: uuid.UUID, other: uuid.UUID) -> Friendship | None:
    """Read from the database every time: the other person may have answered meanwhile."""
    return session.get(Friendship, _pair(one, other), populate_existing=True)


def _state(row: Friendship | None, user_id: uuid.UUID) -> FriendState:
    if row is None or row.closed_at is not None:
        return FriendState.NONE
    if row.accepted_at is not None:
        return FriendState.FRIEND
    return FriendState.SENT if row.asked_by == user_id else FriendState.RECEIVED


def are_friends(session: Session, one: uuid.UUID, other: uuid.UUID) -> bool:
    return state_of(session, one, other) is FriendState.FRIEND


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


def friend_ids(session: Session, user_id: uuid.UUID) -> list[uuid.UUID]:
    """Every friend, also one whose account is disabled or about to be deleted."""
    return [
        _other(row, user_id)
        for row in _rows_of(session, user_id)
        if _state(row, user_id) is FriendState.FRIEND
    ]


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
    """Requests of others do not count: nobody can fill up somebody else's list. Several sent
    at the same moment can pass the limit by a few, which harms nobody."""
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


def _add(session: Session, user_id: uuid.UUID, person_id: uuid.UUID, moment: datetime) -> bool:
    """The first request between the two. False: the other one asked at the same moment."""
    first, second = _pair(user_id, person_id)
    try:
        with session.begin_nested():
            session.add(
                Friendship(
                    first_id=first,
                    second_id=second,
                    asked_by=user_id,
                    asked_at=moment,
                    counted_from=moment,
                )
            )
    except IntegrityError:
        return False
    return True


def _change(session: Session, row: Friendship, **values: datetime | uuid.UUID | int | None) -> bool:
    """One conditional UPDATE. False: somebody changed the row after it was read, for example
    one accepts the request while the other takes it back. Then it has to be read again."""
    seen = {
        name: getattr(row, name)
        for name in ("first_id", "second_id", "asked_by", "asked_at", "accepted_at", "closed_at")
    }
    result = session.execute(
        update(Friendship)
        .filter_by(**seen)
        .values(**values)
        .execution_options(synchronize_session=False)
    )
    session.expire(row)
    return getattr(result, "rowcount", 0) == 1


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
    while True:
        row = _between(session, user.id, person.id)
        state = _state(row, user.id)
        if state in (FriendState.FRIEND, FriendState.SENT):
            return state
        _check_room(session, user.id, max_friends)
        if row is None:
            if _add(session, user.id, person.id, moment):
                return FriendState.SENT
        elif state is FriendState.RECEIVED:
            if _change(session, row, accepted_at=moment):
                return FriendState.FRIEND
        else:
            if row.asked_by != user.id or row.counted_from <= moment - REPEAT_PERIOD:
                times, counted_from = 1, moment
            elif row.times < max_repeats:
                times, counted_from = row.times + 1, row.counted_from
            else:
                raise AskedTooOftenError
            if _change(
                session,
                row,
                asked_by=user.id,
                asked_at=moment,
                times=times,
                counted_from=counted_from,
                closed_at=None,
            ):
                return FriendState.SENT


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
    while True:
        row = _between(session, user_id, person_id)
        if row is None or row.closed_at is not None:
            raise PersonNotFoundError
        if row.accepted_at is not None:
            _end(session, row)
            session.flush()
            return
        if _change(session, row, closed_at=utc_now()):
            return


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


def leave(session: Session, user_id: uuid.UUID) -> None:
    """The member has asked to delete their account: nobody should wait for them."""
    for handler in _leaving:
        handler(session, user_id)
    session.flush()


def forget(session: Session, user_id: uuid.UUID) -> None:
    """The account is about to be deleted: part with everybody."""
    for row in _rows_of(session, user_id):
        _end(session, row)
    session.flush()
