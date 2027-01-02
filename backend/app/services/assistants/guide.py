"""The instructions of a connected assistant.

- `short_guide`: what an assistant gets by itself when it connects. Some programs cut it
  after about two kilobytes, so it holds only the rules and where the rest is.
- `full_guide`: how to do each job, a text for every section, read by the assistant with a tool.
- `key_text`: what a member copies together with a new key.
"""

from collections.abc import Collection

from app.core.config import Settings
from app.models import AssistantPermission, Locale
from app.services.assistant_requests import filled_text

MAX_SHORT_GUIDE = 2000

# By the words of the permissions; each has `connected_guide_<section>.*.md`.
SECTIONS = tuple(dict.fromkeys(one.section for one in AssistantPermission))

Permissions = Collection[AssistantPermission]


def open_sections(given: Permissions) -> list[str]:
    opened = {one.section for one in given}
    return [one for one in SECTIONS if one in opened]


def short_guide(given: Permissions) -> str:
    sections = ", ".join(open_sections(given)) or "none"
    return filled_text("connected.{locale}.md", Locale.EN, sections=sections)


def full_guide(locale: Locale, given: Permissions, section: str | None = None) -> str:
    """One section, or what they all are for. With a single open one there is nothing to choose."""
    opened = open_sections(given)
    if section is None and len(opened) == 1:
        [section] = opened
    if section is not None:
        return filled_text(f"connected_guide_{section}.{{locale}}.md", locale)
    return filled_text("connected_guide.{locale}.md", locale, sections=", ".join(opened))


def key_text(locale: Locale, settings: Settings, key: str) -> str:
    return filled_text("connected_key.{locale}.md", locale, address=settings.public_url, key=key)
