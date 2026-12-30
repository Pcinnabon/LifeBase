"""Deleting an account: requested by the user, carried out after a grace period.

1. The user asks to delete their account, confirming with their email. The deletion is
   scheduled `account_deletion_grace_days` ahead, every session is ended and what friends
   handed to them goes back at once.
2. Signing in again before that moment cancels the deletion (`services/sign_in.py`).
   Only a new sign-in does: a refresh or an old session never brings the account back.
3. `purge_due_accounts` deletes due accounts with all their data. It runs daily on the
   server (`scripts/manage_users.py purge-deleted`).
Functions do not commit: the caller does.
"""

from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.storage import FileStorage
from app.models import User
from app.models.common import utc_now
from app.models.user import normalize_email
from app.services.assistants.connections import end_all
from app.services.auth_sessions import revoke_user_sessions
from app.services.avatars import remove_uploaded_avatar

# Says what goes back when its members part; the daily job has no routers that import it.
from app.services.errands import errands as _errands  # noqa: F401
from app.services.feedback import remove_photos_of
from app.services.friends import forget, leave
from app.services.household import leave_household
from app.services.planner import people as _people  # noqa: F401
from app.services.watchlists import hand_over_watchlists


class EmailMismatchError(Exception):
    """The confirmation email is not the account's email."""


class DeletionDueError(Exception):
    """Too late to cancel: the account only waits for the daily purge."""


def request_deletion(
    session: Session, user: User, *, confirm_email: str, grace_days: int
) -> datetime:
    """Schedule the deletion and sign the user out everywhere, their assistant included.
    Returns the deletion time.

    Asking again keeps the first date: the grace period is a promise to the user.
    """
    if normalize_email(confirm_email) != user.email:
        raise EmailMismatchError
    if user.deletion_scheduled_at is None:
        user.deletion_scheduled_at = utc_now() + timedelta(days=grace_days)
    revoke_user_sessions(session, user.id)
    end_all(session, user.id)
    leave(session, user.id)
    session.flush()
    return user.deletion_scheduled_at


def cancel_deletion(session: Session, user: User) -> None:
    user.deletion_scheduled_at = None
    session.flush()


def cancel_on_sign_in(session: Session, user: User, now: datetime | None = None) -> bool:
    """Keep the account of a user who has just signed in again. Returns whether a deletion
    was cancelled, so the website can say so; raises DeletionDueError after the deadline.

    One conditional statement: whatever the purge does at the same moment, the account is
    either kept whole or deleted whole.
    """
    if user.deletion_scheduled_at is None:
        return False
    kept = session.execute(
        update(User)
        .where(
            User.id == user.id,
            User.is_active.is_(True),
            User.deletion_scheduled_at > (now or utc_now()),
        )
        .values(deletion_scheduled_at=None)
        .execution_options(synchronize_session=False)
    )
    if kept.rowcount == 0:  # type: ignore[attr-defined]  # CursorResult
        raise DeletionDueError
    session.refresh(user)
    return True


def purge_due_accounts(
    session: Session, storage: FileStorage, now: datetime | None = None
) -> list[str]:
    """Delete every account whose deletion time has come. Returns their emails.

    The database removes the rows that belong to the user (foreign keys with
    ON DELETE CASCADE); their files are removed from the storage here, and the
    watchlists they own pass to another member or are deleted, and so does what their
    household keeps. What friends handed to them goes back to its owner. Tests check that
    no table and no file keeps any of the user's data.
    """
    moment = now or utc_now()
    is_due = User.deletion_scheduled_at <= moment
    # Writing first locks the due accounts (SQLite: the database), so a sign-in cannot
    # cancel a deletion between the list below and the removal.
    session.execute(
        update(User)
        .where(is_due)
        .values(deletion_scheduled_at=User.deletion_scheduled_at)
        .execution_options(synchronize_session=False)
    )
    due = list(session.scalars(select(User).where(is_due).order_by(User.email)))
    emails = [user.email for user in due]
    for user in due:
        remove_uploaded_avatar(storage, user)
        remove_photos_of(session, storage, user.id)
        hand_over_watchlists(session, user)
        leave_household(session, storage, user)
        forget(session, user.id)
        session.delete(user)
    session.flush()
    return emails
