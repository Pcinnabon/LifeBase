"""Importing a watchlist from a JSON file (app.cli.import_watchlist)."""

import io
import json
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from pydantic import SecretStr
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.cli.import_watchlist import main
from app.core.config import Settings
from app.models import Section, Title, TitleRating, User, Watchlist, WatchlistMember, WatchlistRole
from tests.conftest import SignedInUser
from tests.test_tmdb_localized import MATRIX_RU, FakeTmdb

OWNER = "user-a@example.test"
MEMBER = "user-b@example.test"


def payload(**values: Any) -> dict[str, Any]:
    return {
        "name": "Movie night",
        "owner": OWNER,
        "members": [MEMBER],
        "entries": [
            {
                "kind": "movie",
                "status": "done",
                "tmdb_type": "movie",
                "tmdb_id": 603,
                "genres": [28, 878],
                "ratings": {OWNER: 9, MEMBER: 7},
                "created_at": "2026-01-02T03:04:05Z",
            },
            {
                "kind": "animated_series",
                "status": "now",
                "tmdb_type": "tv",
                "tmdb_id": 94605,
                "ratings": {OWNER: 10},
            },
            {"title": "A home video", "kind": "movie", "year": 2020, "genres": [99]},
        ],
        **values,
    }


@pytest.fixture
def people(user_a: SignedInUser, user_b: SignedInUser) -> tuple[User, User]:
    return user_a.user, user_b.user


@pytest.fixture
def tmdb() -> FakeTmdb:
    return FakeTmdb()


@pytest.fixture
def run(db_session: Session, tmdb: FakeTmdb, tmp_path: Path) -> Callable[..., int]:
    settings = Settings(_env_file=None, tmdb_api_token=SecretStr("made-up-tmdb-token"))

    def _run(data: dict[str, Any], *flags: str, token: bool = True) -> int:
        file = tmp_path / "watchlist.json"
        file.write_text(json.dumps(data), encoding="utf-8")
        used = settings if token else settings.model_copy(update={"tmdb_api_token": None})
        return main(
            [str(file), *flags],
            session_factory=sessionmaker(bind=db_session.get_bind()),
            http_client=tmdb.client,
            settings=used,
        )

    return _run


def count(db_session: Session, model: type[object]) -> int:
    db_session.expire_all()
    return db_session.scalar(select(func.count()).select_from(model)) or 0


def titles(db_session: Session) -> list[Title]:
    db_session.expire_all()
    return list(db_session.scalars(select(Title).order_by(Title.created_at)))


def test_imports_a_watchlist_with_tmdb_data_members_and_ratings(
    run: Callable[..., int],
    people: tuple[User, User],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
) -> None:
    owner, member = people

    assert run(payload()) == 0

    out = capsys.readouterr().out
    assert "Imported 1 watchlist with 2 people, 3 entries, 3 ratings." in out
    assert OWNER not in out
    watchlist = db_session.scalars(select(Watchlist)).one()
    assert watchlist.owner_id == owner.id
    roles = {
        m.user_id: m.role
        for m in db_session.scalars(
            select(WatchlistMember).where(WatchlistMember.watchlist_id == watchlist.id)
        )
    }
    assert roles == {owner.id: WatchlistRole.OWNER, member.id: WatchlistRole.MEMBER}
    for person in people:
        db_session.refresh(person)
        assert Section.WATCHLIST in [row.section for row in person.sections]

    by_link = {t.tmdb_id: t for t in titles(db_session)}
    matrix, arcane, home = by_link[603], by_link[94605], by_link[None]
    # TMDB's names, year and poster, as when added on the website.
    assert (matrix.title, matrix.title_ru, matrix.year) == ("The Matrix", MATRIX_RU, 1999)
    assert matrix.poster_path == "/fresh603.jpg"
    assert matrix.tmdb_synced_at is not None
    assert matrix.created_at == datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC)
    assert [genre.tmdb_id for genre in matrix.genres] == [28, 878]
    assert {r.user_id: r.rating for r in matrix.ratings} == {owner.id: 9, member.id: 7}
    assert arcane.title == "Arcane"
    assert (home.title, home.year, home.poster_path) == ("A home video", 2020, None)
    assert [genre.tmdb_id for genre in home.genres] == [99]


def test_a_dry_run_writes_nothing(
    run: Callable[..., int],
    people: tuple[User, User],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert run(payload(), "--dry-run") == 0

    assert "Would import 1 watchlist with 2 people, 3 entries, 3 ratings." in (
        capsys.readouterr().out
    )
    assert count(db_session, Watchlist) == 0
    assert count(db_session, Title) == 0


def test_replace_redoes_an_import_and_without_it_a_second_one_is_refused(
    run: Callable[..., int],
    people: tuple[User, User],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
) -> None:
    first = payload(members=[])
    first["entries"] = [{**entry, "ratings": {OWNER: 5}} for entry in first["entries"]]
    assert run(first) == 0

    assert run(payload()) == 1
    assert "use --replace" in capsys.readouterr().err

    assert run(payload(), "--replace") == 0
    assert "(replacing the old one)" in capsys.readouterr().out
    assert count(db_session, Watchlist) == 1
    assert count(db_session, Title) == 3
    assert count(db_session, TitleRating) == 3


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"owner": "nobody@example.test"}, "must sign in once first"),
        ({"members": [OWNER]}, "listed twice"),
        ({"members": []}, "who is not in the watchlist"),
        ({"entries": [{"kind": "movie", "tmdb_type": "movie", "tmdb_id": 9}]}, "no such title"),
        (
            {"entries": [{"kind": "movie", "tmdb_type": "movie", "tmdb_id": 603}] * 2},
            "listed twice",
        ),
        ({"entries": [{"title": "X", "kind": "movie", "genres": [1]}]}, "Unknown TMDB genre"),
    ],
)
def test_problems_import_nothing(
    run: Callable[..., int],
    people: tuple[User, User],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
    change: dict[str, Any],
    message: str,
) -> None:
    assert run(payload(**change)) == 1

    err = capsys.readouterr().err
    assert message in err
    assert "Nothing was imported." in err
    assert count(db_session, Watchlist) == 0


def test_tmdb_down_or_no_token_imports_nothing(
    run: Callable[..., int],
    people: tuple[User, User],
    db_session: Session,
    tmdb: FakeTmdb,
    capsys: pytest.CaptureFixture[str],
) -> None:
    tmdb.broken.add("/3/tv/94605")
    assert run(payload()) == 1
    assert "TMDB could not be reached" in capsys.readouterr().err

    tmdb.broken.clear()
    assert run(payload(), token=False) == 1
    assert "TMDB_API_TOKEN is not set" in capsys.readouterr().err
    assert count(db_session, Watchlist) == 0
    assert count(db_session, Title) == 0


@pytest.mark.parametrize(
    "entry",
    [
        {"kind": "movie"},
        {"kind": "movie", "tmdb_id": 603},
        {"title": "Secret name", "kind": "film"},
        {"title": "Secret name", "kind": "movie", "ratings": {OWNER: 11}},
        {"title": "Secret name", "kind": "movie", "created_at": "2026-01-01T00:00:00"},
    ],
)
def test_a_bad_file_is_refused_without_repeating_its_values(
    run: Callable[..., int],
    people: tuple[User, User],
    db_session: Session,
    capsys: pytest.CaptureFixture[str],
    entry: dict[str, Any],
) -> None:
    assert run(payload(entries=[entry])) == 1

    err = capsys.readouterr().err
    assert "the file cannot be read (entries.0" in err
    assert "Secret name" not in err
    assert count(db_session, Watchlist) == 0


def test_reads_standard_input(
    db_session: Session,
    people: tuple[User, User],
    tmdb: FakeTmdb,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    data = payload(entries=[{"title": "A home video", "kind": "movie"}], members=[])
    monkeypatch.setattr("sys.stdin", io.StringIO(json.dumps(data)))

    code = main(
        ["-"],
        session_factory=sessionmaker(bind=db_session.get_bind()),
        http_client=tmdb.client,
        settings=Settings(_env_file=None),
    )

    assert code == 0
    assert [t.title for t in titles(db_session)] == ["A home video"]


def test_a_missing_file_is_reported(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main([str(tmp_path / "missing.json")], settings=Settings(_env_file=None)) == 1
    assert "the file cannot be read (FileNotFoundError)" in capsys.readouterr().err
