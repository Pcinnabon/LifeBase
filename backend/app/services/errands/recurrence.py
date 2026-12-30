"""Rules of repeating: the part of RFC 5545 (RRULE) that people use for chores.

A rule is stored as its RRULE text, so a calendar can read it as it is, and clients get it
as fields. As in the standard, a day a month does not have (the 31st, 29 February) is left
out; "the last day" is -1.
"""

import calendar
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, timedelta
from enum import StrEnum

WEEKDAYS = ("MO", "TU", "WE", "TH", "FR", "SA", "SU")
# 29 February with a long interval is the rarest rule; one that has not come by now never does.
_MAX_PERIODS = 500


class Unit(StrEnum):
    DAY = "DAILY"
    WEEK = "WEEKLY"
    MONTH = "MONTHLY"
    YEAR = "YEARLY"


@dataclass(frozen=True)
class Rule:
    unit: Unit
    every: int = 1
    # 1 is Monday. Several of a week; one of a month, together with `week`.
    weekdays: tuple[int, ...] = ()
    # Of a month or a year; -1 is the last day.
    month_day: int | None = None
    # Which such weekday of the month; -1 is the last one.
    week: int | None = None
    month: int | None = None


def to_text(rule: Rule) -> str:
    parts = [f"FREQ={rule.unit.value}"]
    if rule.every > 1:
        parts.append(f"INTERVAL={rule.every}")
    if rule.month is not None:
        parts.append(f"BYMONTH={rule.month}")
    if rule.month_day is not None:
        parts.append(f"BYMONTHDAY={rule.month_day}")
    if rule.weekdays:
        prefix = "" if rule.week is None else str(rule.week)
        parts.append("BYDAY=" + ",".join(prefix + WEEKDAYS[day - 1] for day in rule.weekdays))
    return ";".join(parts)


def from_text(text: str) -> Rule:
    """Reads what `to_text` wrote."""
    parts = dict(part.split("=", 1) for part in text.split(";"))
    days = parts["BYDAY"].split(",") if "BYDAY" in parts else []
    week = days[0][:-2] if days else ""
    return Rule(
        unit=Unit(parts["FREQ"]),
        every=int(parts.get("INTERVAL", 1)),
        weekdays=tuple(WEEKDAYS.index(day[-2:]) + 1 for day in days),
        month_day=int(parts["BYMONTHDAY"]) if "BYMONTHDAY" in parts else None,
        week=int(week) if week else None,
        month=int(parts["BYMONTH"]) if "BYMONTH" in parts else None,
    )


def first_on(rule: Rule, start: date, since: date) -> date | None:
    """The first day of the rule that is not before `since`; intervals count from `start`."""
    since = max(since, start)
    for day in _days(rule, start, since):
        if day >= since:
            return day
    return None


def next_after(rule: Rule, start: date, after: date) -> date | None:
    try:
        return first_on(rule, start, after + timedelta(days=1))
    except OverflowError:
        return None


def _days(rule: Rule, start: date, since: date) -> Iterator[date]:
    """The days of the rule in order, from the period just before `since`."""
    try:
        if rule.unit is Unit.DAY:
            skipped = max(0, (since - start).days // rule.every)
            for period in range(skipped, skipped + 2):
                yield start + timedelta(days=period * rule.every)
        elif rule.unit is Unit.WEEK:
            monday = start - timedelta(days=start.weekday())
            skipped = (since - monday).days // 7 // rule.every
            for period in range(skipped, skipped + 3):
                for day in sorted(rule.weekdays):
                    yield monday + timedelta(days=period * rule.every * 7 + day - 1)
        else:
            step = rule.every * (1 if rule.unit is Unit.MONTH else 12)
            origin = start.year * 12 + ((rule.month or start.month) - 1)
            if rule.unit is Unit.MONTH:
                origin = start.year * 12 + start.month - 1
            skipped = max(0, (since.year * 12 + since.month - 1 - origin) // step)
            for period in range(skipped, skipped + _MAX_PERIODS):
                year, month = divmod(origin + period * step, 12)
                found = _in_month(rule, year, month + 1)
                if found is not None:
                    yield found
    except (OverflowError, ValueError):
        # The end of the calendar.
        return


def _in_month(rule: Rule, year: int, month: int) -> date | None:
    first_weekday, length = calendar.monthrange(year, month)
    if rule.week is not None:
        wanted = rule.weekdays[0] - 1
        if rule.week > 0:
            day = 1 + (wanted - first_weekday) % 7 + (rule.week - 1) * 7
        else:
            last_weekday = (first_weekday + length - 1) % 7
            day = length - (last_weekday - wanted) % 7
        return date(year, month, day)
    day = length if rule.month_day == -1 else rule.month_day or 1
    return date(year, month, day) if day <= length else None
