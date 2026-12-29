"""The instructions of a connected assistant.

- `short_guide`: what an assistant gets by itself when it connects. Some programs cut it
  after about two kilobytes, so it holds only the rules and where the rest is.
- `full_guide`: how to do each job, read by the assistant with a tool.
- `key_text`: what a member copies together with a new key.
"""

from app.core.config import Settings
from app.models import Locale
from app.services.assistant_requests import filled_text

MAX_SHORT_GUIDE = 2000


def short_guide() -> str:
    return filled_text("connected.{locale}.md", Locale.EN)


def full_guide(locale: Locale) -> str:
    return filled_text("connected_guide.{locale}.md", locale)


def key_text(locale: Locale, settings: Settings, key: str) -> str:
    return filled_text("connected_key.{locale}.md", locale, address=settings.public_url, key=key)
