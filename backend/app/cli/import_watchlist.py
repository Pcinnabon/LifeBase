"""Import one watchlist with its entries and ratings from a JSON file.

Run from the repository root (see scripts/import_watchlist.py):
    python scripts/import_watchlist.py <file or -> [--dry-run] [--replace]
The file (or standard input, with -) holds the watchlist's name, the owner's email, the
other members' emails and the entries. Everyone must have signed in once. Entries with a
TMDB link get their names, year and poster from TMDB, as when added on the website; if
TMDB cannot be reached nothing is imported. --dry-run checks everything and writes
nothing; --replace deletes the owner's watchlist of the same name first, so an import can
be repeated. Prints counts only, nothing from the entries.

File format:
    {"name": "...", "owner": "a@example.test", "members": ["b@example.test"],
     "entries": [{"title": "...", "kind": "movie", "status": "done",
                  "tmdb_type": "movie", "tmdb_id": 603, "genres": [28, 878],
                  "ratings": {"a@example.test": 9}, "created_at": "2026-01-01T00:00:00Z",
                  "watched_on": null, "note": null}]}
`genres` are TMDB genre IDs; `title` may be left out for an entry with a TMDB link.
"""

import argparse
import sys
from collections.abc import Callable, Sequence
from datetime import date
from pathlib import Path
from typing import Annotated, Self

import httpx2
from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    ValidationError,
    model_validator,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_session_factory
from app.models import (
    Genre,
    Section,
    Title,
    TitleKind,
    TitleRating,
    TitleStatus,
    TmdbMediaType,
    User,
    Watchlist,
    WatchlistMember,
    WatchlistRole,
)
from app.models.common import utc_now
from app.models.title import NOTE_MAX_LENGTH, TITLE_MAX_LENGTH
from app.models.user import normalize_email
from app.services.profile import set_enabled_sections
from app.services.tmdb import TmdbUnavailableError, fetch_details
from app.services.tmdb_refresh import apply_details
from app.services.users import get_user_by_email
from app.services.watchlists import WatchlistLimitError, create_watchlist

Rating = Annotated[int, Field(ge=1, le=10)]


class WatchlistImportError(Exception):
    pass


class EntryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=TITLE_MAX_LENGTH)
    kind: TitleKind
    status: TitleStatus = TitleStatus.WANT
    year: int | None = Field(default=None, ge=1870, le=2200)
    tmdb_type: TmdbMediaType | None = None
    tmdb_id: int | None = Field(default=None, ge=1)
    genres: list[int] = []
    ratings: dict[str, Rating] = {}
    note: str | None = Field(default=None, max_length=NOTE_MAX_LENGTH)
    watched_on: date | None = None
    created_at: AwareDatetime | None = None

    @model_validator(mode="after")
    def _check(self) -> Self:
        if (self.tmdb_type is None) != (self.tmdb_id is None):
            raise ValueError("tmdb_type and tmdb_id go together")
        if self.tmdb_id is None and self.title is None:
            raise ValueError("an entry without a TMDB link needs a title")
        return self


class WatchlistIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    owner: str
    members: list[str] = []
    entries: list[EntryIn]


def _person(session: Session, email: str) -> User:
    user = get_user_by_email(session, normalize_email(email))
    if user is None:
        raise WatchlistImportError(
            f"No account with the email {email}: they must sign in once first."
        )
    return user


def _enable_watchlist(session: Session, user: User) -> None:
    enabled = [row.section for row in user.sections]
    if Section.WATCHLIST not in enabled:
        set_enabled_sections(session, user, [*enabled, Section.WATCHLIST])


def _replace(session: Session, owner: User, name: str) -> bool:
    """Delete the owner's watchlist with this name; returns whether there was one."""
    found = session.scalars(
        select(Watchlist).where(Watchlist.owner_id == owner.id, Watchlist.name == name)
    ).all()
    if len(found) > 1:
        raise WatchlistImportError(
            "The owner has several watchlists with this name; rename one first."
        )
    for watchlist in found:
        session.delete(watchlist)
    session.flush()
    return bool(found)


def run_import(
    session: Session,
    data: WatchlistIn,
    http: httpx2.Client,
    settings: Settings,
    *,
    replace: bool = False,
) -> tuple[int, int, bool]:
    """Create the watchlist; returns (entries, ratings, whether an old one was replaced).
    Does not commit."""
    if len(data.entries) > settings.max_titles_per_watchlist:
        raise WatchlistImportError("More entries than MAX_TITLES_PER_WATCHLIST allows.")
    links = [(e.tmdb_type, e.tmdb_id) for e in data.entries if e.tmdb_id is not None]
    if len(links) != len(set(links)):
        raise WatchlistImportError("The same TMDB title is listed twice.")
    if links and settings.tmdb_api_token is None:
        raise WatchlistImportError("TMDB_API_TOKEN is not set.")

    owner = _person(session, data.owner)
    members = [_person(session, email) for email in data.members]
    people = {owner.email: owner} | {member.email: member for member in members}
    if len(people) != len(members) + 1:
        raise WatchlistImportError("A person is listed twice.")
    for entry in data.entries:
        for email in entry.ratings:
            if normalize_email(email) not in people:
                raise WatchlistImportError(f"A rating by {email}, who is not in the watchlist.")
    genres = {genre.tmdb_id: genre for genre in session.scalars(select(Genre))}
    for entry in data.entries:
        if unknown := set(entry.genres) - genres.keys():
            raise WatchlistImportError(f"Unknown TMDB genre IDs: {sorted(unknown)}.")

    if replace:
        replaced = _replace(session, owner, data.name)
    elif session.scalar(
        select(Watchlist.id).where(Watchlist.owner_id == owner.id, Watchlist.name == data.name)
    ):
        raise WatchlistImportError(
            "The owner already has a watchlist with this name; use --replace to redo it."
        )
    else:
        replaced = False
    try:
        view = create_watchlist(
            session, owner, data.name, max_owned=settings.max_watchlists_per_owner
        )
    except WatchlistLimitError:
        raise WatchlistImportError("The owner has reached MAX_WATCHLISTS_PER_OWNER.") from None
    watchlist = view.watchlist
    _enable_watchlist(session, owner)
    for member in members:
        session.add(
            WatchlistMember(watchlist_id=watchlist.id, user_id=member.id, role=WatchlistRole.MEMBER)
        )
        _enable_watchlist(session, member)

    ratings = 0
    for number, entry in enumerate(data.entries, start=1):
        title = Title(
            watchlist_id=watchlist.id,
            title=entry.title or "",
            kind=entry.kind,
            status=entry.status,
            year=entry.year,
            tmdb_type=entry.tmdb_type,
            tmdb_id=entry.tmdb_id,
            note=entry.note,
            watched_on=entry.watched_on,
        )
        if entry.created_at is not None:
            title.created_at = entry.created_at
        title.genres = [genres[genre_id] for genre_id in entry.genres]
        title.ratings = [
            TitleRating(user_id=people[normalize_email(email)].id, rating=rating)
            for email, rating in entry.ratings.items()
        ]
        ratings += len(title.ratings)
        if entry.tmdb_type is not None and entry.tmdb_id is not None:
            details = fetch_details(http, settings.tmdb_api_token, entry.tmdb_type, entry.tmdb_id)
            if details is None:
                raise WatchlistImportError(f"Entry {number}: TMDB has no such title.")
            apply_details(title, details, utc_now())
        if not title.title:
            raise WatchlistImportError(f"Entry {number}: TMDB gave no name; add a title.")
        session.add(title)
    session.flush()
    return len(data.entries), ratings, replaced


def _read(source: str) -> WatchlistIn:
    text = sys.stdin.read() if source == "-" else Path(source).read_text(encoding="utf-8")
    return WatchlistIn.model_validate_json(text)


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
    http_client: Callable[[], httpx2.Client] = httpx2.Client,
    settings: Settings | None = None,
) -> int:
    parser = argparse.ArgumentParser(
        prog="import_watchlist", description="Import one watchlist from a JSON file."
    )
    parser.add_argument("file", help="the JSON file, or - for standard input")
    parser.add_argument("--dry-run", action="store_true", help="check everything, write nothing")
    parser.add_argument(
        "--replace",
        action="store_true",
        help="delete the owner's watchlist with the same name first",
    )
    args = parser.parse_args(argv)
    settings = settings or get_settings()
    try:
        data = _read(args.file)
    except (OSError, ValidationError) as error:
        # Validation errors show where the problem is; the values are not repeated.
        detail = (
            "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['type']}" for e in error.errors())
            if isinstance(error, ValidationError)
            else type(error).__name__
        )
        print(f"Error: the file cannot be read ({detail}).", file=sys.stderr)
        return 1
    make_session = session_factory or get_session_factory()
    with make_session() as session, http_client() as http:
        try:
            entries, ratings, replaced = run_import(
                session, data, http, settings, replace=args.replace
            )
        except WatchlistImportError as error:
            print(f"Error: {error} Nothing was imported.", file=sys.stderr)
            return 1
        except TmdbUnavailableError:
            print("Error: TMDB could not be reached. Nothing was imported.", file=sys.stderr)
            return 1
        if args.dry_run:
            session.rollback()
        else:
            session.commit()
    verb = "Would import" if args.dry_run else "Imported"
    print(
        f"{verb} 1 watchlist with {len(data.members) + 1} people, {entries} entries, "
        f"{ratings} ratings{' (replacing the old one)' if replaced else ''}."
    )
    return 0
