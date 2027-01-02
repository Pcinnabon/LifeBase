"""Connecting an assistant by a link: the small part of OAuth 2.1 that assistants use.

The member gives the assistant the address of LifeBase, the assistant sends them to the
website, there they see who asks and choose what it may do, and the assistant gets a code
and exchanges it for tokens. A code works once, for five minutes, only together with the
secret the assistant made for this one time (PKCE, S256).

- **No table of clients.** An assistant registers before it signs in (RFC 7591), and its
  client ID is its own description signed by the server. Registering gives nothing by itself.
- **Only known addresses to return to** (`ASSISTANT_RETURN_ADDRESSES`) and programs on the
  member's computer: nobody can bring a member here and take the code to a site of theirs.
  They are whole addresses and not hosts: a host can have pages that send a visitor on.

Functions do not commit.
"""

import base64
import hashlib
import hmac
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import timedelta
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import jwt
from pydantic import SecretStr
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models import AssistantConnection, AssistantPermission, ConnectionKind, User
from app.models.assistant import CONNECTION_NAME_MAX_LENGTH
from app.models.common import utc_now
from app.services.assistants.connections import (
    ACCESS_PREFIX,
    hash_secret,
    new_secret,
    scope_of,
    take_the_place,
    with_reading,
)

MCP_PATH = "/mcp"
# The page of the website where the member says yes.
CONNECT_PAGE = "/connect"
CODE_PREFIX = "lbc_"
REFRESH_PREFIX = "lbr_"
CODE_TTL = timedelta(minutes=5)
ACCESS_TTL = timedelta(hours=1)
# A link that is used goes on; one that is forgotten ends.
LINK_TTL = timedelta(days=60)
# An assistant that did not get our answer sends the old token once more at once, and one
# that works on several things renews it from all of them at the same moment.
REPEAT_GRACE = timedelta(minutes=1)
_CLIENT_AUDIENCE = "lifebase-assistant-client"
_ALGORITHM = "HS256"
_CHALLENGE = re.compile(r"^[A-Za-z0-9_-]{43}$")
# What may stand for the star of a known address: one plain name, no dots and no slashes.
_NAME = re.compile(r"[A-Za-z0-9_-]+")
_LOOPBACK = ("localhost", "127.0.0.1", "::1")
MAX_RETURN_ADDRESSES = 10


class RequestError(Exception):
    """A request that is not in order. `error` is the code of OAuth."""

    def __init__(self, error: str = "invalid_request") -> None:
        super().__init__(error)
        self.error = error


@dataclass(frozen=True)
class Client:
    name: str
    redirect_uris: tuple[str, ...]


@dataclass(frozen=True)
class Asked:
    """What an assistant asks the member for."""

    client: Client
    client_id: str
    redirect_uri: str
    challenge: str
    permissions: frozenset[AssistantPermission]
    state: str | None

    @property
    def host(self) -> str:
        return urlsplit(self.redirect_uri).netloc

    @property
    def is_local(self) -> bool:
        return _is_loopback(self.redirect_uri)


@dataclass(frozen=True)
class Tokens:
    access: str
    refresh: str
    scope: str


def mcp_address(settings: Settings) -> str:
    return settings.public_url + MCP_PATH


# ---- The assistant introduces itself ----


def _is_loopback(address: str) -> bool:
    parts = urlsplit(address)
    return parts.scheme == "http" and "@" not in parts.netloc and parts.hostname in _LOOPBACK


def _is_known_address(address: str, settings: Settings) -> bool:
    if len(address) > 500 or "#" in address or "\\" in address:
        return False
    try:
        parts = urlsplit(address)
    except ValueError:
        return False
    if _is_loopback(address):
        return True
    if parts.scheme != "https" or parts.query:
        return False
    # The host without a port or a name before it ("claude.ai@example.com"), and the path.
    given = parts.netloc.lower() + parts.path
    for known in map(str.strip, settings.assistant_return_addresses.split(",")):
        start, star, _ = known.partition("*")
        if given == known or (
            star and given.startswith(start) and _NAME.fullmatch(given[len(start) :])
        ):
            return True
    return False


def register(
    settings: Settings, secret_key: SecretStr, name: str | None, redirect_uris: Iterable[Any]
) -> tuple[str, list[str]]:
    """The client ID of an assistant, which is what it said about itself, signed, and the
    addresses it may return to. Some send the addresses of their tests too: only the known
    ones are taken."""
    given = list(redirect_uris)
    addresses = [one for one in given if isinstance(one, str) and _is_known_address(one, settings)]
    if not addresses or len(given) > MAX_RETURN_ADDRESSES:
        raise RequestError("invalid_redirect_uri")
    claims = {
        "name": (name or "").strip()[:CONNECTION_NAME_MAX_LENGTH],
        "uris": addresses,
        "aud": _CLIENT_AUDIENCE,
    }
    return jwt.encode(claims, secret_key.get_secret_value(), _ALGORITHM), addresses


def _client_of(client_id: str, secret_key: SecretStr) -> Client:
    try:
        claims = jwt.decode(
            client_id,
            secret_key.get_secret_value(),
            algorithms=[_ALGORITHM],
            audience=_CLIENT_AUDIENCE,
        )
        return Client(claims["name"], tuple(claims["uris"]))
    except (jwt.PyJWTError, KeyError, TypeError) as error:
        raise RequestError("invalid_client") from error


def _without_port(address: str) -> str:
    parts = urlsplit(address)
    return urlunsplit((parts.scheme, parts.hostname or "", parts.path, parts.query, ""))


def _is_registered(address: str, client: Client) -> bool:
    """A program on the member's computer listens on another port every time (RFC 8252)."""
    if address in client.redirect_uris:
        return True
    local = [_without_port(one) for one in client.redirect_uris if _is_loopback(one)]
    return _is_loopback(address) and _without_port(address) in local


# ---- The member decides ----


def read_request(params: Mapping[str, str], settings: Settings, secret_key: SecretStr) -> Asked:
    """Check a request before the member sees it. A request with a wrong client or address is
    never sent back to that address."""
    client_id, address = params.get("client_id", ""), params.get("redirect_uri", "")
    client = _client_of(client_id, secret_key)
    if not _is_known_address(address, settings) or not _is_registered(address, client):
        raise RequestError
    if (
        params.get("response_type") != "code"
        or params.get("code_challenge_method") != "S256"
        or not _CHALLENGE.fullmatch(params.get("code_challenge", ""))
        or params.get("resource", mcp_address(settings)).rstrip("/") != mcp_address(settings)
    ):
        raise RequestError
    known = {one.value: one for one in AssistantPermission}
    # Words of other services, such as "offline_access", are not ours to give.
    asked = {known[one] for one in params.get("scope", "").split() if one in known}
    return Asked(
        client=client,
        client_id=client_id,
        redirect_uri=address,
        challenge=params["code_challenge"],
        # Reading comes with the others of its section, so the member has to see it.
        permissions=with_reading(asked or AssistantPermission),
        state=params.get("state"),
    )


def _back(asked: Asked, settings: Settings, **answer: str) -> str:
    parts = urlsplit(asked.redirect_uri)
    query = [*parse_qsl(parts.query), *answer.items(), ("iss", settings.public_url)]
    if asked.state is not None:
        query.append(("state", asked.state))
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), ""))


def refuse(asked: Asked, settings: Settings) -> str:
    return _back(asked, settings, error="access_denied")


def allow(
    session: Session,
    user: User,
    asked: Asked,
    permissions: Iterable[AssistantPermission],
    settings: Settings,
) -> str:
    """The address that takes the member back to the assistant, with the code in it."""
    given = {*permissions} & asked.permissions
    if not given:
        return refuse(asked, settings)
    code = new_secret(CODE_PREFIX)
    session.add(
        AssistantConnection(
            user_id=user.id,
            name=asked.client.name or asked.host,
            kind=ConnectionKind.LINK,
            scope=scope_of(given),
            # Until the assistant comes with the code there is nothing to keep.
            expires_at=utc_now() + CODE_TTL,
            code_hash=hash_secret(code),
            code_challenge=asked.challenge,
            client_hash=hash_secret(asked.client_id),
            redirect_uri=asked.redirect_uri,
        )
    )
    session.flush()
    return _back(asked, settings, code=code)


# ---- Tokens ----


def exchange(session: Session, form: Mapping[str, str], secret_key: SecretStr) -> Tokens:
    """Tokens for a code. Whatever is wrong with it, the answer is the same."""
    now = utc_now()
    code = form.get("code", "")
    connection = session.scalars(
        select(AssistantConnection).where(AssistantConnection.code_hash == hash_secret(code))
    ).one_or_none()
    if connection is None or connection.expires_at <= now:
        raise RequestError("invalid_grant")
    digest = hashlib.sha256(form.get("code_verifier", "").encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
    if (
        connection.client_hash != hash_secret(form.get("client_id", ""))
        or connection.redirect_uri != form.get("redirect_uri", connection.redirect_uri)
        or not hmac.compare_digest(challenge, connection.code_challenge or "")
    ):
        raise RequestError("invalid_grant")
    _check_member(session, connection)
    # One conditional statement: of two requests with one code only one gets tokens.
    taken = session.execute(
        update(AssistantConnection)
        .where(AssistantConnection.id == connection.id, AssistantConnection.code_hash.is_not(None))
        .values(code_hash=None, code_challenge=None, redirect_uri=None)
        .execution_options(synchronize_session=False)
    )
    if getattr(taken, "rowcount", 0) != 1:
        raise RequestError("invalid_grant")
    session.refresh(connection)
    tokens = _issue(session, connection, code, secret_key)
    take_the_place(session, connection)
    return tokens


def refresh(session: Session, form: Mapping[str, str], secret_key: SecretStr) -> Tokens:
    """New tokens for a refresh token, which stops working. Sent again at once, it gets the
    same new ones. One that was replaced a while ago means that somebody has a copy: the
    connection ends (the caller commits that)."""
    now = utc_now()
    token = form.get("refresh_token", "")
    token_hash = hash_secret(token)
    connection = session.scalars(
        select(AssistantConnection).where(AssistantConnection.refresh_token_hash == token_hash)
    ).one_or_none()
    if connection is None:
        reused = session.scalars(
            select(AssistantConnection).where(
                AssistantConnection.previous_refresh_token_hash == token_hash
            )
        ).one_or_none()
        if reused is None:
            raise RequestError("invalid_grant")
        if now - (reused.refreshed_at or now) > REPEAT_GRACE:
            session.delete(reused)
            session.flush()
            raise RequestError("invalid_grant")
        connection = reused
    if connection.expires_at <= now or connection.client_hash != hash_secret(
        form.get("client_id", "")
    ):
        raise RequestError("invalid_grant")
    _check_member(session, connection)
    if connection.previous_refresh_token_hash == token_hash:
        return _tokens_after(token, connection, secret_key)
    return _issue(session, connection, token, secret_key)


def _check_member(session: Session, connection: AssistantConnection) -> None:
    user = session.get_one(User, connection.user_id)
    if not user.is_active or user.deletion_scheduled_at is not None:
        raise RequestError("invalid_grant")


def _tokens_after(used: str, connection: AssistantConnection, secret_key: SecretStr) -> Tokens:
    """The tokens that follow a used code or token: the same ones every time, though only
    their hashes are stored. So of two answers to one token neither spoils the other. Nobody
    can work them out without the key of the server."""

    def after(prefix: str) -> str:
        said = f"assistant:{prefix}:{connection.id}:{used}"
        digest = hmac.new(secret_key.get_secret_value().encode(), said.encode(), hashlib.sha256)
        return prefix + base64.urlsafe_b64encode(digest.digest()).rstrip(b"=").decode()

    return Tokens(after(ACCESS_PREFIX), after(REFRESH_PREFIX), connection.scope)


def _issue(
    session: Session, connection: AssistantConnection, used: str, secret_key: SecretStr
) -> Tokens:
    now = utc_now()
    tokens = _tokens_after(used, connection, secret_key)
    connection.token_hash = hash_secret(tokens.access)
    connection.token_expires_at = now + ACCESS_TTL
    connection.previous_refresh_token_hash = connection.refresh_token_hash
    connection.refresh_token_hash = hash_secret(tokens.refresh)
    connection.refreshed_at = now
    connection.expires_at = now + LINK_TTL
    session.flush()
    return tokens


# ---- What an assistant reads before it starts (RFC 8414, RFC 9728) ----


def resource_document(settings: Settings) -> dict[str, Any]:
    return {
        "resource": mcp_address(settings),
        "authorization_servers": [settings.public_url],
        "scopes_supported": [one.value for one in AssistantPermission],
        "bearer_methods_supported": ["header"],
        "resource_name": settings.app_name,
    }


def server_document(settings: Settings) -> dict[str, Any]:
    base = settings.public_url
    return {
        "issuer": base,
        "authorization_endpoint": base + CONNECT_PAGE,
        "token_endpoint": f"{base}/oauth/token",
        "registration_endpoint": f"{base}/oauth/register",
        "scopes_supported": [one.value for one in AssistantPermission],
        "response_types_supported": ["code"],
        "response_modes_supported": ["query"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "token_endpoint_auth_methods_supported": ["none"],
        "code_challenge_methods_supported": ["S256"],
        "authorization_response_iss_parameter_supported": True,
    }
