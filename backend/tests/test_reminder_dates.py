"""The calendar of reminders. Made-up dates."""

from datetime import date

import pytest

from app.models import ReminderRepeat
from app.services.reminders.dates import (
    DEFAULT_START,
    is_done,
    last_occurrence,
    next_occurrence,
    record_shows,
)
from app.services.reminders.kinds import ReminderImportance, ReminderRecord

DAILY, WEEKLY, BIWEEKLY, MONTHLY = ReminderRepeat


@pytest.mark.parametrize(
    ("start", "repeat", "today", "last", "following"),
    [
        (date(2026, 3, 10), DAILY, date(2026, 3, 30), date(2026, 3, 30), date(2026, 3, 31)),
        # Before the first date.
        (date(2026, 3, 10), WEEKLY, date(2026, 3, 9), None, date(2026, 3, 10)),
        # The date itself counts as come.
        (date(2026, 3, 10), WEEKLY, date(2026, 3, 10), date(2026, 3, 10), date(2026, 3, 17)),
        (date(2026, 3, 10), WEEKLY, date(2026, 3, 30), date(2026, 3, 24), date(2026, 3, 31)),
        (date(2026, 3, 10), BIWEEKLY, date(2026, 4, 6), date(2026, 3, 24), date(2026, 4, 7)),
        (date(2026, 3, 10), BIWEEKLY, date(2026, 4, 7), date(2026, 4, 7), date(2026, 4, 21)),
        (date(2026, 3, 10), MONTHLY, date(2026, 5, 9), date(2026, 4, 10), date(2026, 5, 10)),
        (date(2026, 12, 25), MONTHLY, date(2027, 1, 24), date(2026, 12, 25), date(2027, 1, 25)),
        # The 31st is the last day of a shorter month, then the 31st again.
        (date(2026, 1, 31), MONTHLY, date(2026, 2, 28), date(2026, 2, 28), date(2026, 3, 31)),
        (date(2026, 1, 31), MONTHLY, date(2026, 3, 30), date(2026, 2, 28), date(2026, 3, 31)),
        (date(2028, 1, 30), MONTHLY, date(2028, 2, 28), date(2028, 1, 30), date(2028, 2, 29)),
    ],
)
def test_occurrences(
    start: date, repeat: ReminderRepeat, today: date, last: date | None, following: date
) -> None:
    assert last_occurrence(start, repeat, today) == last
    assert next_occurrence(start, repeat, today) == following


def test_the_default_start_is_a_monday_and_the_first_of_a_month() -> None:
    assert (DEFAULT_START.weekday(), DEFAULT_START.day) == (0, 1)


@pytest.mark.parametrize(
    ("repeat", "early", "too_early"),
    [
        # Yesterday's does not count for today.
        (DAILY, date(2026, 3, 10), date(2026, 3, 9)),
        (WEEKLY, date(2026, 3, 8), date(2026, 3, 7)),
        (BIWEEKLY, date(2026, 3, 7), date(2026, 3, 6)),
        (MONTHLY, date(2026, 3, 5), date(2026, 3, 4)),
    ],
)
def test_done_a_little_early_counts(repeat: ReminderRepeat, early: date, too_early: date) -> None:
    due = date(2026, 3, 10)
    assert is_done(due, repeat, early)
    assert not is_done(due, repeat, too_early)
    assert not is_done(due, repeat, None)


def _shown(
    importance: ReminderImportance,
    due_on: date | None,
    *,
    days_before: int | None = None,
    put_off: date | None = None,
) -> list[int]:
    """The days of March 2026 the record shows on; it was made on the 1st."""
    record = ReminderRecord("errand:1", "Demo", date(2026, 3, 1), due_on, importance)
    return [
        day
        for day in range(1, 16)
        if record_shows(record, date(2026, 3, day), days_before=days_before, put_off=put_off)
    ]


@pytest.mark.parametrize(
    ("importance", "days"),
    [
        (ReminderImportance.LOW, [10]),
        (ReminderImportance.NORMAL, [10, 11]),
        (ReminderImportance.HIGH, [*range(9, 16)]),
    ],
)
def test_the_importance_decides_how_long_a_dated_record_shows(
    importance: ReminderImportance, days: list[int]
) -> None:
    assert _shown(importance, date(2026, 3, 10)) == days


@pytest.mark.parametrize(
    ("importance", "days"),
    [
        (ReminderImportance.LOW, [2, 9]),
        (ReminderImportance.NORMAL, [2, 5, 8, 11, 14]),
        (ReminderImportance.HIGH, [*range(2, 16)]),
    ],
)
def test_a_record_without_a_date_comes_back(
    importance: ReminderImportance, days: list[int]
) -> None:
    assert _shown(importance, None) == days


def test_a_kind_may_set_the_days_before_itself() -> None:
    assert _shown(ReminderImportance.LOW, date(2026, 3, 10), days_before=2) == [*range(8, 16)]


def test_a_record_put_off_shows_on_the_chosen_day() -> None:
    low, normal = ReminderImportance.LOW, ReminderImportance.NORMAL
    assert _shown(low, date(2026, 3, 10), put_off=date(2026, 3, 12)) == [12]
    assert _shown(normal, date(2026, 3, 10), put_off=date(2026, 3, 12)) == [12, 13]
    assert _shown(low, None, put_off=date(2026, 3, 4)) == [4, 11]
