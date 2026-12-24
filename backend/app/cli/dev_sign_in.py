"""Sign in to the local website as a made-up test user, without Google.

Real accounts are for testing in production; locally a developer signs in as a test
user created here. The command creates the user in the local database if needed
(email `tester@example.test` unless another is given) and starts a session for it. It
prints the session's refresh token and a line to paste into the browser console on the
local website; the website then refreshes the session and the backend replaces the
cookie with its usual httpOnly one.

It never runs with APP_ENV=production or a public HTTPS address, and it adds no
endpoint: only someone with access to the local database can use it.
"""

import argparse
import sys
from collections.abc import Callable, Sequence

from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_session_factory
from app.core.security import REFRESH_TOKEN_COOKIE, cookie_name, is_https
from app.models import ClientType, User
from app.models.common import utc_now
from app.services.account_deletion import DeletionDueError, cancel_on_sign_in
from app.services.auth_sessions import create_session
from app.services.usernames import suggest_username
from app.services.users import get_user_by_email

DEFAULT_EMAIL = "tester@example.test"
DEFAULT_NAME = "Test User"


class DevSignInError(Exception):
    """A reason the command refuses to run, shown without a traceback."""


def get_or_create_test_user(session: Session, email: str, name: str, *, onboarded: bool) -> User:
    """The local test user with this email, created on first use."""
    user = get_user_by_email(session, email)
    if user is None:
        user = User(email=email, display_name=name, username=suggest_username(session, name))
        if onboarded:
            user.onboarding_completed_at = utc_now()
        session.add(user)
        session.flush()
    elif not user.is_active:
        raise DevSignInError(f"{email} is disabled; enable it with manage_users.py first.")
    else:
        try:
            cancel_on_sign_in(session, user)  # like a real sign-in
        except DeletionDueError:
            raise DevSignInError(
                f"{email} is due for deletion; run manage_users.py purge-deleted first."
            ) from None
    return user


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
    settings: Settings | None = None,
) -> int:
    parser = argparse.ArgumentParser(
        prog="dev_sign_in",
        description="Sign in to the local website as a made-up test user (local only).",
    )
    parser.add_argument("--email", default=DEFAULT_EMAIL, help=f"default: {DEFAULT_EMAIL}")
    parser.add_argument("--name", default=DEFAULT_NAME, help="display name of a new user")
    parser.add_argument(
        "--new-user-onboarding",
        action="store_true",
        help="leave a new user's first-visit setup unfinished, to test onboarding",
    )
    args = parser.parse_args(argv)
    settings = settings or get_settings()
    if settings.app_env == "production" or is_https(settings):
        print("Error: test sign-in is for local development only.", file=sys.stderr)
        return 1
    if settings.secret_key is None:
        print("Error: set SECRET_KEY in .env first.", file=sys.stderr)
        return 1
    make_session = session_factory or get_session_factory()
    with make_session() as session:
        try:
            user = get_or_create_test_user(
                session, args.email, args.name, onboarded=not args.new_user_onboarding
            )
        except DevSignInError as error:
            print(f"Error: {error}", file=sys.stderr)
            return 1
        tokens = create_session(session, user, ClientType.WEB, settings.secret_key)
        session.commit()
        who = f"{user.email} (@{user.username})"
    name = cookie_name(REFRESH_TOKEN_COOKIE, settings)
    print(f"Signed in as {who}.")
    print(f"Open {settings.public_url}, sign out if needed, and run in the browser console:")
    print(f'document.cookie = "{name}={tokens.refresh_token}; path=/"; location.reload()')
    return 0
