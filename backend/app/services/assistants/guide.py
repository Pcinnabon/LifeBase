"""The instructions of a connected assistant.

- `short_guide`: what an assistant gets by itself when it connects. Some programs cut it
  after about two kilobytes, so it holds only the rules and where the rest is.
- `full_guide`: how to do each job, a text for every section, read by the assistant with a tool.
- `key_text`: what a member copies together with a new key.
"""

from collections.abc import Collection

from app.core.config import Settings
from app.models import Locale, Section
from app.services.assistant_requests import filled_text
from app.services.assistants.access import PLAN

MAX_SHORT_GUIDE = 2000

# Each has `connected_guide_<section>.*.md`.
SECTIONS: tuple[str, ...] = (
    Section.EXPENSES.value,
    PLAN,
    Section.PERSONAL.value,
    Section.STORAGE.value,
    Section.WORKOUTS.value,
    Section.HEALTH.value,
    Section.WATCHLIST.value,
)


def short_guide() -> str:
    """The same for everybody: programs keep it for long, and sections are switched on and off."""
    return filled_text("connected.{locale}.md", Locale.EN)


def full_guide(locale: Locale, opened: Collection[str], section: str | None = None) -> str:
    """One section, or what they all are for."""
    if section is not None:
        return filled_text(f"connected_guide_{section}.{{locale}}.md", locale)
    on = [one for one in SECTIONS if one in opened]
    off = [one for one in SECTIONS if one not in opened]
    return filled_text(
        "connected_guide.{locale}.md", locale, on=", ".join(on), off=", ".join(off) or "-"
    )


def key_text(locale: Locale, settings: Settings, key: str) -> str:
    return filled_text("connected_key.{locale}.md", locale, address=settings.public_url, key=key)
