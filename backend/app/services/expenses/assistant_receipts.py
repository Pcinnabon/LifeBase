"""Receipts read by an assistant of the member's choice. The section gives a request, the
member takes it there with photos of receipts and brings the answer back as JSON. LifeBase
sends nothing itself.

An assistant is not a program: it can write a sum as a text, a date in another order or a
bar code with a wrong digit. What can be understood is, what cannot becomes empty, and the
member corrects it before anything is stored.
"""

import re
import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any

from sqlalchemy.orm import Session

from app.models import ExpenseCategory, User
from app.models.expense import EXPENSE_NAME_MAX_LENGTH
from app.schemas.expenses import MAX_MINOR, MAX_QUANTITY, MAX_RECEIPT_ITEMS, MAX_RECEIPTS
from app.services.assistant_requests import filled_text
from app.services.expenses.categories import ensure_categories
from app.services.expenses.formats import cut, hint_category, squeeze
from app.services.expenses.learning import rules_of
from app.services.expenses.ofd import ParsedItem, ParsedReceipt
from app.services.expenses.products import codes_of
from app.services.expenses.receipts import key_of_seller, same_receipt
from app.services.json_answers import read_all


class ForeignError(Exception):
    """JSON, but no receipts in it."""


class NoReceiptsError(Exception):
    """The assistant found no receipt."""


class TooManyError(Exception):
    pass


@dataclass
class ReadReceipt:
    """A receipt as the assistant read it; null is for the member to fill in."""

    seller: str | None
    seller_bin: str | None
    address: str | None
    date: date | None
    time: str | None
    total_minor: int | None
    currency: str
    refund: bool
    cash: bool
    category_id: uuid.UUID | None
    items: list[ParsedItem] = field(default_factory=list)
    # The member has answered about this shop before: the category is theirs.
    known: bool = False
    # Looks like a receipt that is here already, or like another one of this answer.
    here: bool = False


# ---- The request ----


def _word_of(category: ExpenseCategory) -> str:
    """How the request calls a category: a starting one by its code until it is renamed."""
    return category.name or category.code or "other"


def receipts_request(session: Session, user: User) -> str:
    words = (f"- `{_word_of(row)}`" for row in ensure_categories(session, user))
    return filled_text("receipts.{locale}.md", user.locale, categories="\n".join(words))


# ---- The answer ----


def read_receipts(session: Session, user: User, text: str) -> list[ReadReceipt]:
    raw = _receipts_in(read_all(text, "seller"))
    if len(raw) > MAX_RECEIPTS or any(len(_items_of(one)) > MAX_RECEIPT_ITEMS for one in raw):
        raise TooManyError
    categories = ensure_categories(session, user)
    codes = codes_of(categories)
    words = {code.lower(): category_id for code, category_id in codes.items()}
    words |= {_word_of(row).lower(): row.id for row in categories}
    rules = rules_of(session, user)
    found = [_receipt(one, words) for one in raw]
    seen: set[tuple[date, str | None, int, str]] = set()
    for one in found:
        if one.seller is not None:
            rule = rules.get(key_of_seller(one.seller, one.seller_bin))
            if rule is not None:
                one.known, one.category_id = True, rule.category_id
            elif one.category_id is None and (hint := hint_category(one.seller)):
                one.category_id = codes.get(hint)
        if one.date is not None and one.total_minor is not None:
            same = (one.date, one.time, one.total_minor, one.currency)
            one.here = same in seen or same_receipt(session, user, _parsed(one))
            seen.add(same)
    return found


def _parsed(one: ReadReceipt) -> ParsedReceipt:
    assert one.date is not None and one.total_minor is not None
    return ParsedReceipt(
        seller=one.seller or "",
        seller_bin=one.seller_bin,
        address=one.address,
        date=one.date,
        time=one.time,
        total_minor=one.total_minor,
        refund=one.refund,
        cash=one.cash,
        currency=one.currency,
    )


def _receipts_in(values: Sequence[Any]) -> list[dict[str, Any]]:
    """The receipts of every piece of the answer: a whole document, a list, or one receipt."""
    found: list[dict[str, Any]] = []
    is_empty = False
    for value in values:
        listed = value.get("receipts") if isinstance(value, dict) else value
        if isinstance(listed, list):
            is_empty = is_empty or (isinstance(value, dict) and not listed)
            found += [one for one in listed if _is_receipt(one)]
        elif _is_receipt(value):
            found.append(value)
    if not found:
        raise NoReceiptsError if is_empty else ForeignError
    return found


def _is_receipt(value: Any) -> bool:
    return isinstance(value, dict) and ("total" in value or "items" in value)


def _items_of(raw: dict[str, Any]) -> list[dict[str, Any]]:
    items = raw.get("items")
    return [one for one in items if isinstance(one, dict)] if isinstance(items, list) else []


def _receipt(raw: dict[str, Any], words: dict[str, uuid.UUID]) -> ReadReceipt:
    total = _minor(raw.get("total"))
    currency = (_text(raw.get("currency"), 3) or "").upper()
    return ReadReceipt(
        seller=_text(raw.get("seller"), EXPENSE_NAME_MAX_LENGTH),
        seller_bin=_tax_number(raw.get("bin")),
        address=_text(raw.get("address"), 300),
        date=_day(raw.get("date")),
        time=_time(raw.get("time")),
        # A receipt of nothing is a mistake of the assistant's.
        total_minor=total or None,
        currency=currency if re.fullmatch(r"[A-Z]{3}", currency) else "KZT",
        refund=raw.get("refund") is True,
        cash=raw.get("payment") == "cash",
        category_id=_category(raw.get("category"), words),
        items=[
            ParsedItem(
                name=_text(item.get("name"), EXPENSE_NAME_MAX_LENGTH),
                quantity=_quantity(item.get("quantity")),
                # Without a sum of its own the products no longer add up, and it shows.
                total_minor=_minor(item.get("total")) or 0,
                gtin=_bar_code(item.get("barcode")),
                category_id=_category(item.get("category"), words),
            )
            for item in _items_of(raw)
        ],
    )


def _text(value: Any, length: int) -> str | None:
    if isinstance(value, bool) or not isinstance(value, str | int):
        return None
    # Half of a character that a cut escape leaves cannot be stored.
    text = squeeze(str(value).encode("utf-8", "ignore").decode("utf-8").replace("\0", ""))
    return cut(text, length) or None


def _number(value: Any) -> Decimal | None:
    """1020.5, "1 020,50" or "1,020.50 ₸"."""
    if isinstance(value, bool) or not isinstance(value, str | int | float):
        return None
    text = re.sub(r"[^\d.,-]", "", str(value)) if isinstance(value, str) else str(value)
    if isinstance(value, str):
        part = re.search(r"[.,](\d{1,2})$", text)
        whole = re.sub(r"[.,]", "", text[: part.start()] if part else text)
        text = f"{whole or 0}.{part[1]}" if part else whole
    try:
        number = Decimal(text)
    except InvalidOperation:
        return None
    return number if number.is_finite() else None


def _minor(value: Any) -> int | None:
    number = _number(value)
    if number is None or not 0 <= number <= MAX_MINOR // 100:
        return None
    return round(number * 100)


def _quantity(value: Any) -> float:
    if isinstance(value, str):
        # A weight has three digits after the comma: "0,512 kg".
        found = re.match(r"\s*(\d{1,9}(?:[.,]\d{1,6})?)", value)
        value = float(found[1].replace(",", ".")) if found else None
    number = _number(value)
    return float(number) if number is not None and 0 < number <= MAX_QUANTITY else 1.0


def _day(value: Any) -> date | None:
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


def _time(value: Any) -> str | None:
    found = re.match(r"\s*([01]?\d|2[0-3]):([0-5]\d)", value) if isinstance(value, str) else None
    return f"{int(found[1]):02}:{found[2]}" if found else None


def _category(value: Any, words: dict[str, uuid.UUID]) -> uuid.UUID | None:
    return words.get(squeeze(value).lower()) if isinstance(value, str) else None


def _bar_code(value: Any) -> str | None:
    """A product is recognized by its bar code, so one with a misread digit is worse than
    none: the last digit checks the rest."""
    text = re.sub(r"\D", "", str(value)) if isinstance(value, str | int) else ""
    if len(text) not in (8, 12, 13, 14):
        return None
    code = text.zfill(14)
    total = sum(int(digit) * (3 if place % 2 == 0 else 1) for place, digit in enumerate(code[:13]))
    return code if (10 - total % 10) % 10 == int(code[13]) and int(code) else None


def _tax_number(value: Any) -> str | None:
    """A shop is recognized by its tax number; its last digit checks the rest too."""
    text = re.sub(r"\D", "", str(value)) if isinstance(value, str | int) else ""
    if len(text) != 12 or not int(text):
        return None
    digits = [int(digit) for digit in text]
    check = sum(digit * weight for digit, weight in zip(digits, range(1, 12), strict=False)) % 11
    if check == 10:
        weights = (3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2)
        check = sum(d * weight for d, weight in zip(digits, weights, strict=False)) % 11
    return text if check == digits[11] else None
