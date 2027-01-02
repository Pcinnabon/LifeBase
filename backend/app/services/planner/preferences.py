"""The member's hours and chains ("after this, do that"). Functions do not commit."""

import json
import uuid
from functools import cache
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Section, User
from app.models.common import utc_now
from app.models.planner import (
    PlanAuthor,
    PlanChain,
    PlanItem,
    PlanKind,
    PlanSettings,
    PlanSource,
    PlanStatus,
)
from app.services.planner.clock import local
from app.services.planner.contract import CHAIN, Entry, find, publish
from app.services.planner.errands import ERRANDS, ref_of
from app.services.profile import open_section

TEXTS = Path(__file__).resolve().parents[2] / "planner_texts"


class ChainLimitError(Exception):
    """The member has as many chains as the settings allow."""


@cache
def _defaults(locale: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads(
        (TEXTS / f"defaults.{locale}.json").read_text(encoding="utf-8")
    )
    return data


def title_of(user: User, key: str, **values: str) -> str:
    """What the plan calls something a section wants done, in the member's language."""
    text: str = _defaults(user.locale.value)["titles"][key]
    return text.format(**values)


def get_settings_of(session: Session, user: User) -> PlanSettings:
    """The member's hours; the first visit makes them, together with the first chains."""
    row = session.get(PlanSettings, user.id)
    if row is None:
        row = PlanSettings(user_id=user.id)
        session.add(row)
        for chain in _defaults(user.locale.value)["chains"]:
            session.add(
                PlanChain(
                    user_id=user.id,
                    **{
                        **chain,
                        "after_section": PlanSource(chain["after_section"]),
                        "after_kind": PlanKind(chain["after_kind"]),
                        "section": PlanSource(chain["section"]),
                    },
                )
            )
        session.flush()
    return row


def list_chains(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[PlanChain], int]:
    get_settings_of(session, user)
    mine = PlanChain.user_id == user.id
    rows = session.scalars(
        select(PlanChain)
        .where(mine)
        .order_by(PlanChain.created_at, PlanChain.id)
        .limit(limit)
        .offset(offset)
    ).all()
    total = session.scalar(select(func.count()).select_from(PlanChain).where(mine)) or 0
    return list(rows), total


def add_chain(
    session: Session, user: User, values: dict[str, Any], *, max_chains: int
) -> PlanChain:
    if list_chains(session, user, limit=1, offset=0)[1] >= max_chains:
        raise ChainLimitError
    row = PlanChain(user_id=user.id, **values)
    session.add(row)
    _open_errands(session, user, row)
    session.flush()
    return row


def change_chain(session: Session, user: User, chain: PlanChain, values: dict[str, Any]) -> None:
    for name, value in values.items():
        setattr(chain, name, value)
    _open_errands(session, user, chain)
    session.flush()


def _open_errands(session: Session, user: User, chain: PlanChain) -> None:
    """A chain that writes errands opens their section now, while the member sets it up. Later
    it does not: whoever has switched Errands off since does not want them back."""
    if chain.enabled and chain.section is PlanSource.PERSONAL:
        open_section(session, user, Section.PERSONAL)


def get_chain(session: Session, user: User, chain_id: uuid.UUID) -> PlanChain | None:
    return session.scalars(
        select(PlanChain).where(PlanChain.id == chain_id, PlanChain.user_id == user.id)
    ).one_or_none()


def _ref(chain: PlanChain, item: PlanItem) -> str:
    if chain.section is PlanSource.PERSONAL:
        return ref_of(_errand_id(chain, item))
    return f"{CHAIN}{chain.id}:{item.id}"


def _errand_id(chain: PlanChain, item: PlanItem) -> uuid.UUID:
    """The same errand every time, so marking the first item twice adds nothing."""
    return uuid.uuid5(chain.id, str(item.id))


def _chains_after(session: Session, user: User, item: PlanItem) -> list[PlanChain]:
    return [
        chain
        for chain in session.scalars(
            select(PlanChain).where(
                PlanChain.user_id == user.id, PlanChain.after_section == item.source_section
            )
        )
        if chain.after_kind is None or chain.after_kind is item.kind
    ]


def start_chains(session: Session, user: User, item: PlanItem) -> list[PlanItem]:
    """What comes after a finished item. An item that itself came from a chain starts none,
    so two chains cannot feed each other."""
    if item.created_by is PlanAuthor.CHAIN:
        return []
    today, now = local(user, utc_now())
    # After what. A movie is not named: TMDB lets its names be kept for six months only and never
    # given to AI applications, and a note is the member's own text from here on.
    note = "" if item.source_section is PlanSource.WATCHLIST else item.title
    result = []
    for chain in _chains_after(session, user, item):
        if not chain.enabled:
            continue
        if chain.section is PlanSource.PERSONAL:
            if Section.PERSONAL not in user.enabled_sections:
                continue
            result.append(
                find(session, user, chain.section, _ref(chain, item))
                or ERRANDS.add(
                    session,
                    user,
                    {
                        "title": chain.title,
                        "note": note,
                        "duration_min": chain.duration_min,
                    },
                    day=today,
                    author=PlanAuthor.CHAIN,
                    errand_id=_errand_id(chain, item),
                )
            )
            continue
        result.append(
            publish(
                session,
                user,
                chain.section,
                _ref(chain, item),
                Entry(
                    title=chain.title,
                    note=note,
                    day=today,
                    duration_min=chain.duration_min,
                    created_by=PlanAuthor.CHAIN,
                ),
            )
        )
    return result


def undo_chains(session: Session, user: User, item: PlanItem) -> None:
    """The item was not done after all: what it started goes, unless it is done too."""
    for chain in _chains_after(session, user, item):
        started = find(session, user, chain.section, _ref(chain, item))
        if started is not None and started.status is PlanStatus.PLANNED:
            if chain.section is PlanSource.PERSONAL:
                ERRANDS.on_remove(session, user, started)
            session.delete(started)
    session.flush()
