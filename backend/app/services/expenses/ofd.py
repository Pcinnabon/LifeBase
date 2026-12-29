"""Fiscal receipts by the link in their QR code.

Only the addresses of known fiscal data operators are ever asked, and only with numbers
taken from the link: a member's link never decides where the server connects. The request
carries nothing about the member. An operator has a file of words in app/money_formats/.
"""

import re
import uuid
from dataclasses import dataclass, field
from datetime import date
from typing import Any
from urllib.parse import parse_qs, urlsplit

import httpx2

from app.services.expenses.formats import load_format, squeeze

_TIMEOUT = httpx2.Timeout(10.0)
WOFD_HOSTS = frozenset({"cabinet.wofd.kz", "consumer.wofd.kz"})
WOFD_API = "https://cabinet.wofd.kz/api/tickets"


class ReceiptLinkError(Exception):
    """Not a link of a fiscal operator the section knows."""


class ReceiptMissingError(Exception):
    """The operator has no such receipt (yet: a register can send it hours later)."""


class ReceiptUnavailableError(Exception):
    """The operator did not answer, or answered with something else."""


@dataclass(frozen=True)
class ReceiptLink:
    register_number: str
    fiscal_sign: str
    date: date


@dataclass
class ParsedItem:
    name: str | None
    quantity: float
    total_minor: int
    # A bar code (GTIN) and a code of the national catalogue (NTIN), when printed.
    gtin: str | None = None
    ntin: str | None = None
    # What a product seen for the first time is; null: only the hints.
    category_id: uuid.UUID | None = None


@dataclass
class ParsedReceipt:
    seller: str
    seller_bin: str | None
    address: str | None
    date: date
    time: str | None
    total_minor: int
    refund: bool
    cash: bool
    currency: str = "KZT"
    items: list[ParsedItem] = field(default_factory=list)


def parse_link(url: str) -> ReceiptLink:
    try:
        parts = urlsplit(url.strip())
        values = {name: found[0] for name, found in parse_qs(parts.query).items()}
    except ValueError:
        raise ReceiptLinkError from None
    sign, register, moment = (values.get(name, "") for name in ("i", "f", "t"))
    if (
        parts.scheme not in {"http", "https"}
        or parts.hostname not in WOFD_HOSTS
        or not re.fullmatch(r"[0-9]{1,20}", sign)
        or not re.fullmatch(r"[0-9]{6,20}", register)
        or not re.fullmatch(r"[0-9]{8}T[0-9]{4,6}", moment)
    ):
        raise ReceiptLinkError
    try:
        day = date(int(moment[:4]), int(moment[4:6]), int(moment[6:8]))
    except ValueError:
        raise ReceiptLinkError from None
    return ReceiptLink(register_number=register, fiscal_sign=sign, date=day)


def fetch_receipt(http: httpx2.Client, link: ReceiptLink) -> ParsedReceipt:
    try:
        response = http.get(
            WOFD_API,
            params={
                "registrationNumber": link.register_number,
                "ticketNumber": link.fiscal_sign,
                "ticketDate": link.date.isoformat(),
            },
            headers={"Accept": "application/json"},
            timeout=_TIMEOUT,
        )
        if response.status_code == 404:
            raise ReceiptMissingError
        response.raise_for_status()
        body: Any = response.json()
    except (httpx2.HTTPError, ValueError):
        raise ReceiptUnavailableError from None
    if not isinstance(body, dict):
        raise ReceiptUnavailableError
    if not body.get("found"):
        raise ReceiptMissingError
    rows = body.get("ticket")
    if not isinstance(rows, list):
        raise ReceiptUnavailableError
    lines = [str(row.get("text", "")) for row in rows if isinstance(row, dict)]
    return parse_wofd(lines)


def _minor(text: str) -> int:
    """ "1 020,50" as 102050."""
    whole, _, part = re.sub(r"[^\d,]", "", text).partition(",")
    return int(whole or 0) * 100 + int(part[:2].ljust(2, "0") or 0)


def parse_wofd(printed: list[str]) -> ParsedReceipt:
    """The tape of the operator, line by line: the shop, a row of stars, the goods, a row
    of dashes, the payment, the total and the address."""
    words = load_format("wofd")
    lines = [squeeze(line) for line in printed]
    stars = next((i for i, line in enumerate(lines) if re.fullmatch(r"\*{5,}", line)), None)
    if stars is None:
        raise ReceiptUnavailableError
    dashes = next(
        (i for i, line in enumerate(lines) if i > stars and re.fullmatch(r"-{5,}", line)), None
    )
    head = lines[:stars]
    moment = re.search(words["moment"], "\n".join(head))
    if dashes is None or moment is None:
        raise ReceiptUnavailableError
    goods, tail = lines[stars + 1 : dashes], lines[dashes + 1 :]
    total = re.search(words["total"], "\n".join(tail))
    if total is None:
        raise ReceiptUnavailableError
    bins = [i for i, line in enumerate(head) if re.match(words["bin"], line)]
    seller = squeeze(" ".join(head[: bins[0]] if bins else head[:1]))
    found_bin = re.match(words["bin"], head[bins[0]]) if bins else None
    try:
        day = date(int(moment[3]), int(moment[2]), int(moment[1]))
    except ValueError:
        raise ReceiptUnavailableError from None
    return ParsedReceipt(
        seller=seller[:200],
        seller_bin=found_bin[1] if found_bin else None,
        address=_address(words, tail),
        date=day,
        time=moment[4],
        total_minor=_minor(total[1]),
        refund=words["sale"] not in head and any(words["refund"] in line for line in head),
        cash=any(_minor(match[1]) > 0 for line in tail if (match := re.match(words["cash"], line))),
        items=_items(words, goods),
    )


def _address(words: dict[str, Any], tail: list[str]) -> str | None:
    first = next((i for i, line in enumerate(tail) if re.match(words["address"], line)), None)
    if first is None:
        return None
    last = next(
        (i for i, line in enumerate(tail) if i > first and re.match(words["address_end"], line)),
        first + 1,
    )
    return squeeze(" ".join(tail[first:last]))[:300]


def _items(words: dict[str, Any], goods: list[str]) -> list[ParsedItem]:
    items: list[ParsedItem] = []
    names: list[str] = []
    sign = 0
    for line in goods:
        if not line:
            continue
        price = re.match(words["price"], line)
        if price:
            quantity = float(re.sub(r"\s", "", price[1]).replace(",", ".") or 1)
            items.append(ParsedItem(_item_name(words, names), quantity, _minor(price[4])))
            names, sign = [], 0
        elif items and not names and (code := re.match(r"GTIN:\s*(\d{8,14})$", line)):
            items[-1].gtin = code[1].zfill(14)
        elif items and not names and (code := re.match(r"NTIN:\s*(\d{8,14})$", line)):
            items[-1].ntin = code[1]
        elif line == words["discount"]:
            sign = -1
        elif line == words["surcharge"]:
            sign = 1
        elif sign and (change := re.match(words["adjustment"], line)):
            if items:
                items[-1].total_minor = max(0, items[-1].total_minor + sign * _minor(change[1]))
            sign = 0
        elif re.match(words["tax"], line) or re.fullmatch(r"01\d{14}21\S+", line):
            # The tax of the row before; a marking code that repeats the bar code.
            continue
        else:
            names.append(line)
    return items


def _item_name(words: dict[str, Any], names: list[str]) -> str | None:
    name = squeeze(" ".join(names))
    # Some tills print "12. 4870000000000: name", or the code after the name.
    name = re.sub(r"^\d+\.\s*\d{8,14}:\s*", "", name)
    name = re.sub(r"\s*\([^()]*:\s*\d+\)$", "", name)
    name = re.sub(words["promo"], "", name)
    return None if not name or name in words["unnamed"] else name[:200]
