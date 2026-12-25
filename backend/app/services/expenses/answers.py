"""Values in the answer of an assistant. It is not a program: a sum can come as a text and a
date in another order. What can be understood is, the rest is null."""

import re
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any

from app.services.expenses.formats import cut, squeeze


def text_of(value: Any, length: int) -> str | None:
    if isinstance(value, bool) or not isinstance(value, str | int):
        return None
    # Half of a character that a cut escape leaves cannot be stored.
    text = squeeze(str(value).encode("utf-8", "ignore").decode("utf-8").replace("\0", ""))
    return cut(text, length) or None


def number_of(value: Any) -> Decimal | None:
    """1020.5, "1 020,50" or "1,020.50 ₸"."""
    if isinstance(value, bool) or not isinstance(value, str | int | float):
        return None
    text = str(value)
    if isinstance(value, str):
        text = re.sub(r"[^\d.,-]", "", text.replace("\u2212", "-"))
        part = re.search(r"[.,](\d{1,2})$", text)
        whole = re.sub(r"[.,]", "", text[: part.start()] if part else text)
        text = f"{whole or 0}.{part[1]}" if part else whole
    try:
        number = Decimal(text)
    except InvalidOperation:
        return None
    return number if number.is_finite() else None


def day_of(value: Any) -> date | None:
    if not isinstance(value, str):
        return None
    if found := re.match(r"\s*(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)", value):
        year, month, day = found.groups()
    elif found := re.match(r"\s*(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)", value):
        day, month, year = found.groups()
    else:
        return None
    try:
        return date(int(year), int(month), int(day))
    except ValueError:
        return None
