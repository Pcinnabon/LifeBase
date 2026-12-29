"""Households: who shares one home, and how somebody joins. Functions do not commit."""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.storage import FileStorage
from app.models import (
    Household,
    HouseholdInvite,
    HouseholdMember,
    MovementReason,
    Recipe,
    ShoppingRow,
    StockItem,
    StockMovement,
    StorageOrder,
    StorageReceiptRow,
    User,
)
from app.models.common import utc_now
from app.services.one_time_links import TOKEN_PATTERN, hash_token, new_token
from app.services.people import is_reachable
from app.services.storage.photos import remove_photos_of

# The website page that opens an invite (web/src: route /storage/join/:token).
JOIN_PAGE_PATH = "/storage/join/"


class InviteUnknownError(Exception):
    """No open invite with this token: unknown, used or expired."""


class InviteLimitError(Exception):
    pass


class MemberLimitError(Exception):
    pass


class HouseholdInUseError(Exception):
    """The person already keeps something at home: joining another household drops it."""


@dataclass(frozen=True)
class CreatedInvite:
    invite: HouseholdInvite
    # The secret part of the link; it exists only here, never in the database.
    token: str


def household_of(session: Session, user: User) -> Household | None:
    return session.scalars(
        select(Household)
        .join(HouseholdMember, HouseholdMember.household_id == Household.id)
        .where(HouseholdMember.user_id == user.id)
    ).one_or_none()


def ensure_household(session: Session, user: User) -> Household:
    """The person's household; the first time, one of their own."""
    found = household_of(session, user)
    if found is not None:
        return found
    made = Household()
    try:
        with session.begin_nested():
            session.add(made)
            session.flush()
            session.add(HouseholdMember(user_id=user.id, household_id=made.id))
    except IntegrityError:
        # The section opens with several requests at once, and another one was first.
        found = household_of(session, user)
        if found is None:
            raise
        return found
    return made


def members_of(session: Session, household_id: uuid.UUID) -> list[User]:
    """In the order they joined."""
    return list(
        session.scalars(
            select(User)
            .join(HouseholdMember, HouseholdMember.user_id == User.id)
            .where(HouseholdMember.household_id == household_id)
            .order_by(HouseholdMember.created_at, User.id)
        )
    )


def _count(session: Session, household_id: uuid.UUID) -> int:
    found = session.scalar(
        select(func.count())
        .select_from(HouseholdMember)
        .where(HouseholdMember.household_id == household_id)
    )
    return found or 0


def create_invite(
    session: Session,
    household: Household,
    user: User,
    *,
    lifetime: timedelta,
    max_open: int,
    max_members: int,
    now: datetime | None = None,
) -> CreatedInvite:
    moment = now or utc_now()
    # An old link of nobody's is of no use to anybody.
    session.execute(delete(HouseholdInvite).where(HouseholdInvite.expires_at <= moment))
    if _count(session, household.id) >= max_members:
        raise MemberLimitError
    is_ours = HouseholdInvite.household_id == household.id
    is_open = session.scalar(select(func.count()).select_from(HouseholdInvite).where(is_ours))
    if (is_open or 0) >= max_open:
        raise InviteLimitError
    token = new_token()
    invite = HouseholdInvite(
        household_id=household.id,
        token_hash=hash_token(token),
        created_by=user.id,
        expires_at=moment + lifetime,
    )
    session.add(invite)
    session.flush()
    return CreatedInvite(invite, token)


def find_invite(session: Session, token: str, now: datetime | None = None) -> HouseholdInvite:
    """The open link. While the account of the person who made it is disabled or about to be
    deleted, it lets nobody in, like every other link."""
    if TOKEN_PATTERN.match(token):
        invite = session.scalars(
            select(HouseholdInvite)
            .join(User, User.id == HouseholdInvite.created_by)
            .where(HouseholdInvite.token_hash == hash_token(token), is_reachable())
        ).one_or_none()
        if invite is not None and invite.expires_at > (now or utc_now()):
            return invite
    raise InviteUnknownError


def keeps_something(session: Session, household_id: uuid.UUID) -> bool:
    return any(
        session.scalar(select(kept.id).where(kept.household_id == household_id).limit(1))
        is not None
        for kept in (StockItem, Recipe, ShoppingRow, StorageOrder)
    )


def _use(session: Session, invite_id: uuid.UUID) -> None:
    """One conditional DELETE, so two people who open the same link at once cannot both
    get in."""
    used = session.execute(
        delete(HouseholdInvite)
        .where(HouseholdInvite.id == invite_id)
        .execution_options(synchronize_session=False)
    )
    if getattr(used, "rowcount", 0) != 1:
        raise InviteUnknownError


def join(
    session: Session,
    storage: FileStorage,
    user: User,
    token: str,
    *,
    max_members: int,
    leave: bool = False,
) -> Household:
    """Move the person to the household of the invite. What they kept in a household of
    their own is dropped only with `leave`."""
    invite = find_invite(session, token)
    household = session.get_one(Household, invite.household_id)
    current = household_of(session, user)
    if current is not None and current.id == household.id:
        return household
    # Before the people are counted: whoever comes second waits here, then finds no link.
    _use(session, invite.id)
    if _count(session, household.id) >= max_members:
        raise MemberLimitError
    if current is not None:
        if not leave and keeps_something(session, current.id):
            raise HouseholdInUseError
        leave_household(session, storage, user)
    session.add(HouseholdMember(user_id=user.id, household_id=household.id))
    session.flush()
    return household


def leave_household(session: Session, storage: FileStorage, user: User) -> None:
    """The household stays with the others and keeps what the person has brought; without
    them it goes with everything in it. An account that is deleted leaves first."""
    household = household_of(session, user)
    if household is None:
        return
    session.execute(delete(HouseholdMember).where(HouseholdMember.user_id == user.id))
    session.execute(delete(HouseholdInvite).where(HouseholdInvite.created_by == user.id))
    session.flush()
    if _count(session, household.id) == 0:
        remove_photos_of(session, storage, household.id)
        session.delete(household)
    else:
        # The receipts go with their owner, what came from them stays at home.
        session.execute(
            update(StockMovement)
            .where(
                StockMovement.household_id == household.id,
                StockMovement.member_id == user.id,
            )
            .values(receipt_row_id=None, member_id=None)
            .execution_options(synchronize_session=False)
        )
        # What the others had put away and a receipt of the person's confirmed stays
        # confirmed: whatever happens to that receipt later, this home does not notice.
        their_rows = select(StorageReceiptRow.id).where(StorageReceiptRow.user_id == user.id)
        session.execute(
            update(StockMovement)
            .where(
                StockMovement.household_id == household.id,
                StockMovement.confirmed_row_id.in_(their_rows),
            )
            .values(reason=MovementReason.RECEIPT, confirmed_row_id=None)
            .execution_options(synchronize_session=False)
        )
    session.flush()
