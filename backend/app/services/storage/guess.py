"""What a printed name of a receipt probably is. Only an offer: the member confirms it, and
the answer is remembered. The words are data (app/stock_hints), the logic is here."""

import json
import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Any

from app.models import StockItem, StockUnit
from app.models.storage import STOCK_NAME_MAX_LENGTH
from app.services.expenses.formats import cut, squeeze

HINTS_FILE = Path(__file__).resolve().parents[2] / "stock_hints" / "products.json"
MAX_PACK = 1_000_000


@dataclass(frozen=True)
class Kind:
    """What is usual for things of this kind."""

    category: str | None = None
    unit: StockUnit | None = StockUnit.PIECE
    shelf_days: int | None = None


@dataclass(frozen=True)
class Guess:
    # Not for the storage: a bag, a delivery.
    skip: bool
    # An item the household has already.
    item: StockItem | None
    # A name for a new one.
    name: str
    kind: Kind
    # How much one unit of the receipt is.
    pack: int


@cache
def _hints() -> dict[str, Any]:
    data: dict[str, Any] = json.loads(HINTS_FILE.read_text(encoding="utf-8"))
    return data


@cache
def _size_pattern() -> re.Pattern[str]:
    units = "|".join(sorted(map(re.escape, _hints()["units"]), key=len, reverse=True))
    return re.compile(
        rf"(?:(\d+)\s*[x\u0445*]\s*)?(\d+(?:[.,]\d+)?)\s*({units})(?!\w)", re.IGNORECASE
    )


def size_in(name: str) -> tuple[StockUnit, int] | None:
    """ "Milk 0.9 l" is 900 ml, "6x70 g" is 420 g; a weight or a volume before pieces."""
    found: tuple[StockUnit, int] | None = None
    for times, number, word in _size_pattern().findall(name):
        unit, base = _hints()["units"][word.lower()]
        amount = round(int(times or 1) * float(number.replace(",", ".")) * base)
        if 0 < amount <= MAX_PACK and (found is None or found[0] is StockUnit.PIECE):
            found = StockUnit(unit), amount
    return found


def _has(name: str, words: list[str]) -> bool:
    """By the start of a word."""
    return any(re.search(rf"(?<!\w){re.escape(word)}", name) for word in words)


def kind_of(name: str) -> Kind:
    text = name.lower()
    # The words read first name the thing, the rest describe it: "butter cookies".
    best: tuple[int, dict[str, Any]] | None = None
    for group in _hints()["groups"]:
        if _has(text, group.get("but", [])):
            continue
        for word in group["words"]:
            at = re.search(rf"(?<!\w){re.escape(word)}", text)
            if at is not None and (best is None or at.start() < best[0]):
                best = at.start(), group
    if best is None:
        return Kind()
    group = best[1]
    return Kind(
        category=group["category"],
        unit=StockUnit(group["unit"]) if group["unit"] else None,
        shelf_days=group.get("shelf_days"),
    )


def clean_name(printed: str) -> str:
    """ "Milk "Meadow" 2.5% 1 l" is "Milk" at home: no brand, no size, no percents."""
    text = re.sub(r"[\u00ab\u201c\"].*?[\u00bb\u201d\"]", " ", printed)
    text = re.sub(r"\d+(?:[.,]\d+)?\s*%", " ", text)
    text = _size_pattern().sub(" ", text)
    units = "|".join(map(re.escape, _hints()["units"]))
    text = re.sub(rf"[,(]\s*(?:{units})\)?\s*$", " ", text, flags=re.IGNORECASE)
    text = squeeze(re.sub(r"[,;/()]+", " ", text)).strip(" .-")
    text = text or squeeze(printed)
    return cut(text[:1].upper() + text[1:], STOCK_NAME_MAX_LENGTH)


def _words(name: str) -> list[str]:
    return re.findall(r"[^\W\d_]{3,}", name.lower().replace("\u0451", "\u0435"))


def _alike(one: str, other: str) -> bool:
    """The same word with another ending."""
    length = max(4, min(len(one), len(other)) - 2)
    return one[:length] == other[:length]


def match(printed: str, items: list[StockItem]) -> StockItem | None:
    """The item whose every word is in the printed name; the longest name wins."""
    printed_words = _words(printed)
    found = [
        (len(words), item)
        for item in items
        if (words := _words(item.name))
        and all(any(_alike(word, other) for other in printed_words) for word in words)
    ]
    return max(found, key=lambda pair: pair[0])[1] if found else None


def pack_for(unit: StockUnit | None, printed: str, quantity: float) -> int:
    """How much one unit of the receipt is for an item kept in `unit`."""
    if unit is None:
        return 1
    size = size_in(printed)
    if size is not None and size[0] is unit:
        return size[1]
    if unit is StockUnit.PIECE:
        return 1
    # Sold by weight: a receipt counts it in kilograms.
    is_weight = quantity != int(quantity) or _has(printed.lower(), _hints()["by_weight"])
    return 1000 if is_weight or size is None else size[1]


def pack_said(unit: StockUnit | None, printed: str, *, is_weighed: bool = False) -> int | None:
    """The same by the name alone, without a receipt; null when it says nothing."""
    size = size_in(printed)
    if unit is not None and size is not None and size[0] is unit:
        return size[1]
    if unit in (None, StockUnit.PIECE):
        return 1
    is_weighed = is_weighed or _has(printed.lower(), _hints()["by_weight"])
    return 1000 if is_weighed and unit is StockUnit.GRAM else None


def guess(printed: str, quantity: float, items: list[StockItem]) -> Guess:
    kind = kind_of(printed)
    size = size_in(printed)
    if kind.unit is not None and size is not None:
        # The package says how it is measured.
        kind = Kind(kind.category, size[0], kind.shelf_days)
    elif kind.unit is StockUnit.PIECE and quantity != int(quantity):
        kind = Kind(kind.category, StockUnit.GRAM, kind.shelf_days)
    item = match(printed, items)
    unit = item.unit if item else kind.unit
    return Guess(
        skip=_has(printed.lower(), _hints()["skip"]),
        item=item,
        name=clean_name(printed),
        kind=kind,
        pack=pack_for(unit, printed, quantity),
    )
