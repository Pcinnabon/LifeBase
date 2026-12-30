"""Rules of repeating errands. Made-up dates only."""

from datetime import date

import pytest

from app.services.errands.recurrence import Rule, Unit, first_on, from_text, next_after, to_text

START = date(2026, 12, 25)  # A Friday.


def days(rule: Rule, count: int, start: date = START) -> list[str]:
    found: list[str] = []
    day = first_on(rule, start, start)
    while day is not None and len(found) < count:
        found.append(day.isoformat())
        day = next_after(rule, start, day)
    return found


@pytest.mark.parametrize(
    ("rule", "text", "expected"),
    [
        (Rule(Unit.DAY, 2), "FREQ=DAILY;INTERVAL=2", ["2026-12-25", "2026-12-27", "2026-12-29"]),
        (
            Rule(Unit.WEEK, weekdays=(7,)),
            "FREQ=WEEKLY;BYDAY=SU",
            ["2026-12-27", "2027-01-03", "2027-01-10"],
        ),
        # Every other week counts from the week of the start.
        (
            Rule(Unit.WEEK, 2, weekdays=(1, 5)),
            "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR",
            ["2026-12-25", "2027-01-04", "2027-01-08", "2027-01-18"],
        ),
        (
            Rule(Unit.MONTH, month_day=20),
            "FREQ=MONTHLY;BYMONTHDAY=20",
            ["2027-01-20", "2027-02-20", "2027-03-20"],
        ),
        (
            Rule(Unit.MONTH, month_day=-1),
            "FREQ=MONTHLY;BYMONTHDAY=-1",
            ["2026-12-31", "2027-01-31", "2027-02-28"],
        ),
        # A month without the 31st is left out, as in the standard.
        (
            Rule(Unit.MONTH, month_day=31),
            "FREQ=MONTHLY;BYMONTHDAY=31",
            ["2026-12-31", "2027-01-31", "2027-03-31"],
        ),
        (
            Rule(Unit.MONTH, weekdays=(6,), week=1),
            "FREQ=MONTHLY;BYDAY=1SA",
            ["2027-01-02", "2027-02-06", "2027-03-06"],
        ),
        (
            Rule(Unit.MONTH, weekdays=(7,), week=-1),
            "FREQ=MONTHLY;BYDAY=-1SU",
            ["2026-12-27", "2027-01-31", "2027-02-28"],
        ),
        (
            Rule(Unit.YEAR, month=3, month_day=15),
            "FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=15",
            ["2027-03-15", "2028-03-15"],
        ),
        (
            Rule(Unit.YEAR, month=2, month_day=29),
            "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29",
            ["2028-02-29", "2032-02-29"],
        ),
    ],
)
def test_rules(rule: Rule, text: str, expected: list[str]) -> None:
    assert to_text(rule) == text
    assert from_text(text) == rule
    assert days(rule, len(expected)) == expected


def test_far_from_the_start() -> None:
    rule = Rule(Unit.DAY, 3)
    assert next_after(rule, date(2020, 1, 1), date(2026, 12, 25)) == date(2026, 12, 28)
    assert (date(2026, 12, 28) - date(2020, 1, 1)).days % 3 == 0


def test_a_day_that_never_comes() -> None:
    assert first_on(Rule(Unit.YEAR, month=2, month_day=30), START, START) is None
    assert next_after(Rule(Unit.DAY), START, date.max) is None
