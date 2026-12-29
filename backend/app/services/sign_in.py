"""Who may sign in: maps a confirmed provider identity to a user of the portal.

1. A known provider account signs in its user.
2. Otherwise a user with the same (provider-verified) email gets the account linked,
   e.g. the first admin created by scripts/manage_users.py.
3. Otherwise a new user is created if the registration mode allows it:
   "allowlist" needs the email in allowed_emails, "open" lets anyone in, "invite"
   needs an open link to LifeBase or to a watchlist. Signing up uses the link up, so one
   link signs up one person; with a watchlist link they join that watchlist at once.
   Whose link it was is remembered in `User.invited_by`, and the two are friends at once.
Disabled users are refused in every case. A user who asked to delete their account keeps
it by signing in before the deletion is due. Functions do not commit.
"""

from dataclasses import dataclass
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AllowedEmail, AppInvite, Provider, User, UserIdentity, WatchlistInvite
from app.models.common import utc_now
from app.models.user import normalize_email
from app.schemas.errors import ErrorCode
from app.services.account_deletion import DeletionDueError, cancel_on_sign_in
from app.services.friends import befriend
from app.services.google_oidc import SignInError
from app.services.invites import accept_invite
from app.services.one_time_links import InviteNotFoundError, find_open_link, use
from app.services.usernames import suggest_username
from app.services.users import DISPLAY_NAME_MAX_LENGTH, get_user_by_email
from app.services.watchlists import MemberLimitError

RegistrationMode = Literal["allowlist", "invite", "open"]


@dataclass(frozen=True)
class SignedIn:
    user: User
    # The user had asked to delete the account; this sign-in cancelled it.
    deletion_cancelled: bool = False


def _open_link(session: Session, invite_token: str | None) -> AppInvite | WatchlistInvite | None:
    if invite_token is None:
        return None
    try:
        return find_open_link(session, invite_token)
    except InviteNotFoundError:
        return None


def _may_register(
    session: Session, email: str, mode: RegistrationMode, link: AppInvite | WatchlistInvite | None
) -> bool:
    match mode:
        case "open":
            return True
        case "allowlist":
            return session.get(AllowedEmail, email) is not None
        case "invite":
            return link is not None


def _display_name(name: str | None, email: str) -> str:
    """The provider's name, or the part of the email before "@". Editable in the profile."""
    candidate = (name or "").strip() or email.split("@", 1)[0]
    return candidate[:DISPLAY_NAME_MAX_LENGTH]


def resolve_user(
    session: Session,
    *,
    provider: Provider,
    subject: str,
    email: str,
    name: str | None,
    mode: RegistrationMode,
    invite_token: str | None = None,
    max_members: int = 50,
) -> SignedIn:
    """Sign in the user of a confirmed identity, creating or linking as allowed.

    `invite_token` is the link the person arrived with, if any. In the "invite" mode a new
    person is signed up only with an open link and joins its watchlist, if it leads to
    one, at once (`max_members` applies). In other cases a watchlist link is left for the
    person to accept on the website.
    """
    email = normalize_email(email)
    identity = session.scalars(
        select(UserIdentity).where(
            UserIdentity.provider == provider, UserIdentity.subject == subject
        )
    ).one_or_none()

    if identity is not None:
        user = identity.user
        if not user.is_active:
            raise SignInError(ErrorCode.ACCOUNT_DISABLED)
        return _signed_in(session, user)

    created = False
    link = _open_link(session, invite_token)
    user_or_none = get_user_by_email(session, email)
    if user_or_none is not None:
        user = user_or_none
        if not user.is_active:
            raise SignInError(ErrorCode.ACCOUNT_DISABLED)
        if any(i.provider == provider for i in user.identities):
            # Same email, but a different account at this provider is already linked.
            raise SignInError(ErrorCode.ACCOUNT_CONFLICT)
    elif _may_register(session, email, mode, link):
        display_name = _display_name(name, email)
        user = User(
            email=email,
            display_name=display_name,
            username=suggest_username(session, display_name),
            invited_by=None if link is None else link.created_by,
        )
        session.add(user)
        created = True
    else:
        raise SignInError(ErrorCode.REGISTRATION_CLOSED)

    user.identities.append(UserIdentity(provider=provider, subject=subject))
    session.flush()
    if created and link is not None:
        befriend(session, link.created_by, user)
        if isinstance(link, AppInvite):
            _use_app_invite(session, user, link)
        elif mode == "invite" and invite_token is not None:
            _join_by_invite(session, user, invite_token, max_members)
    return _signed_in(session, user)


def _signed_in(session: Session, user: User) -> SignedIn:
    try:
        return SignedIn(user, deletion_cancelled=cancel_on_sign_in(session, user))
    except DeletionDueError:
        raise SignInError(ErrorCode.ACCOUNT_PENDING_DELETION) from None


def _use_app_invite(session: Session, user: User, invite: AppInvite) -> None:
    try:
        use(session, invite, user.id, utc_now())
    except InviteNotFoundError:
        raise SignInError(ErrorCode.INVITE_NOT_FOUND) from None


def _join_by_invite(session: Session, user: User, invite_token: str, max_members: int) -> None:
    """A person signed up by invite joins its watchlist, or is not signed up at all."""
    try:
        accept_invite(session, invite_token, user, max_members=max_members)
    except InviteNotFoundError:
        raise SignInError(ErrorCode.INVITE_NOT_FOUND) from None
    except MemberLimitError:
        raise SignInError(ErrorCode.WATCHLIST_MEMBER_LIMIT_REACHED) from None
