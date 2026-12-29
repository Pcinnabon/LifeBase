"""How often an item is bought and how much of it at a time. People do not write down every
glass of milk, so after the usual time without a new purchase the member is asked whether
there is still some. Only a question: nothing is written off and nothing is bought by a
guess, and the minimum of the member has nothing to do with it."""

from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from itertools import pairwise
from math import ceil, floor
from statistics import median, median_low

from app.models import MovementReason, StockMovement

# Two years: something bought twice a year has its rhythm too.
HISTORY = timedelta(days=730)
# The latest purchases say how it goes now.
LATEST = 6
# Two purchases are a coincidence.
PURCHASES = 3
# A pause is like the others when it is not more than twice shorter or longer: "every one
# or two months" is a rhythm. This part of the pauses has to be alike.
ALIKE = 2
MOSTLY = 2 / 3
# The question waits for the usual time and this part of it, a day at least.
PATIENCE = 0.25
BOUGHT = (
    MovementReason.RECEIPT,
    MovementReason.SHOPPING,
    MovementReason.MANUAL,
    MovementReason.SCAN,
)


@dataclass(frozen=True)
class Rhythm:
    # What a usual purchase brings; null for an item with a level.
    amount: int | None
    # How long it lasts.
    days: int
    last_on: date
    # When what is there now runs out, and when it is time to ask.
    ends_on: date
    ask_on: date


def of(
    movements: Sequence[StockMovement], before: int = 0, seen_on: date | None = None
) -> Rhythm | None:
    """The rhythm of one item by its journal, or nothing while there is none. `before` is
    what the journal had when these movements begin."""
    rows = sorted(movements, key=lambda one: one.date)
    bought = _purchases(rows)
    pace = _pace(bought)
    if pace is None:
        return None
    usual = median_low([amount for _, amount in bought])
    days = max(1, round(usual * pace))
    left, since = _left(rows, before, bought[0][0], pace)
    # Rounded: 6.9999999 days are seven.
    lasts = round(left * pace, 6)
    ends_on = since + timedelta(days=floor(lasts))
    ask_on = since + timedelta(days=ceil(lasts + max(1.0, lasts * PATIENCE)))
    if seen_on is not None:
        # "There is still some": again after a half of the usual time.
        ask_on = max(ask_on, seen_on + timedelta(days=max(2, round(days / 2))))
    is_counted = rows[-1].level is None
    return Rhythm(usual if is_counted else None, days, bought[-1][0], ends_on, ask_on)


def _came(one: StockMovement) -> int:
    """How much a movement brought. Of an item with a level, one."""
    if one.reason not in BOUGHT:
        return 0
    return one.delta or 0 if one.level is None else 1


def _purchases(rows: Sequence[StockMovement]) -> list[tuple[date, int]]:
    """The latest days something was bought; what went back to the shop does not count."""
    by_day: defaultdict[date, int] = defaultdict(int)
    for one in rows:
        # By hand, less is not a refund but what was eaten.
        if one.reason is not MovementReason.MANUAL or _came(one) > 0:
            by_day[one.date] += _came(one)
    found = [(day, amount) for day, amount in sorted(by_day.items()) if amount > 0]
    return found[-LATEST:]


def _pace(bought: list[tuple[date, int]]) -> float | None:
    """How many days one gram lasts, when the pauses between purchases are alike. Twice as
    much for twice as long is the same pace."""
    if len(bought) < PURCHASES:
        return None
    paces = [(after - day).days / amount for (day, amount), (after, _) in pairwise(bought)]
    usual = median(paces)
    alike = [one for one in paces if usual / ALIKE <= one <= usual * ALIKE]
    return usual if len(alike) >= len(paces) * MOSTLY else None


def _left(
    rows: Sequence[StockMovement], journal: int, since: date, pace: float
) -> tuple[float, date]:
    """How much there was when the journal last heard of it, and when. A purchase finds
    what the usual pace has left. What a member said is left, or has taken out, is believed.
    A dish is no word on the rest: a carton goes on being drunk."""
    left = cooked = 0.0
    for one in rows:
        delta = one.delta or 0
        journal += delta
        if one.date < since:
            continue
        gone = max(cooked, (one.date - since).days / pace)
        if one.reason is MovementReason.RECIPE:
            cooked -= delta
            continue
        if one.reason is MovementReason.INVENTORY:
            left = journal if one.level is None else left
        elif one.reason is MovementReason.MANUAL and delta < 0:
            left = max(0.0, min(left - cooked + delta, journal))
        else:
            left = max(0.0, max(0.0, left - gone) + _came(one))
        since, cooked = one.date, 0.0
    return left, since
