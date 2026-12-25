"""The words banks and fiscal operators print, kept as data (app/money_formats/): a parser
has the logic, a file has the language."""

import json
import re
from functools import cache
from pathlib import Path
from typing import Any

FORMATS_DIR = Path(__file__).resolve().parents[2] / "money_formats"


@cache
def load_format(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FORMATS_DIR / f"{name}.json").read_text(encoding="utf-8"))
    return data


def squeeze(text: str) -> str:
    """One line with single spaces; no-break spaces too."""
    return re.sub(r"\s+", " ", text).strip()


def cut(text: str, length: int) -> str:
    return text if len(text) <= length else text[: length - 1].rstrip() + "\N{HORIZONTAL ELLIPSIS}"


def key_of(prefix: str, text: str) -> str:
    """How a name is recognized next time: letters only, in lower case. Numbers of shops,
    contracts and cards change, the name does not."""
    words = re.findall(r"[^\W\d_]+", text.lower())
    return f"{prefix}:{' '.join(words)}"[:250]


def shop_key(name: str) -> str:
    """The same shop with its address on the internet and without it: "Shop.com"."""
    return key_of("shop", re.sub(r"\.(?:com|kz|ru|net|org)\b", " ", name, flags=re.IGNORECASE))


@cache
def _hints(of: str) -> list[tuple[str, re.Pattern[str]]]:
    # A shop is hinted by the start of a word, a product only by a whole one: a grape begins
    # like wine in Russian.
    end = "" if of == "shops" else r"(?!\w)"
    return [
        (
            code,
            re.compile(
                "|".join(rf"(?<!\w){re.escape(word)}{end}" for word in words), re.IGNORECASE
            ),
        )
        for code, words in load_format("hints")[of].items()
    ]


def hint_category(name: str) -> str | None:
    """The starting category a shop's name speaks of, only to offer it to the member."""
    return next((code for code, words in _hints("shops") if words.search(name)), None)


def hint_product(name: str) -> str | None:
    """The starting category of a product that rarely belongs with the rest of its purchase."""
    return next((code for code, words in _hints("products") if words.search(name)), None)
