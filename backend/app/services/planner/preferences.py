"""When the member's day begins and ends. Functions do not commit.

Chains ("after this, do that") only remain for clients that still read them: nothing starts
them any more."""

import json
import uuid
from functools import cache
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User
from app.models.planner import PlanChain, PlanSettings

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
    """The member's hours; the first visit makes them."""
    row = session.get(PlanSettings, user.id)
    if row is None:
        row = PlanSettings(user_id=user.id)
        session.add(row)
        session.flush()
    return row


def list_chains(
    session: Session, user: User, *, limit: int, offset: int
) -> tuple[list[PlanChain], int]:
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
    session.flush()
    return row


def get_chain(session: Session, user: User, chain_id: uuid.UUID) -> PlanChain | None:
    return session.scalars(
        select(PlanChain).where(PlanChain.id == chain_id, PlanChain.user_id == user.id)
    ).one_or_none()
