"""The calendar of reminders: plain functions of dates."""

from calendar import monthrange
from datetime import date, timedelta

from app.models import ReminderRepeat
from app.services.reminders.kinds import ReminderImportance, ReminderRecord

# A Monday and the first of a month: where a repeating reminder starts until the member
# chooses a date.
DEFAULT_START = date(2024, 1, 1)

# Done this many days before its date counts for that date.
EARLY_DAYS = {
    ReminderRepeat.WEEKLY: 2,
    ReminderRepeat.BIWEEKLY: 3,
    ReminderRepeat.MONTHLY: 5,
}

_STEP_DAYS = {ReminderRepeat.WEEKLY: 7, ReminderRepeat.BIWEEKLY: 14}

# Without a date a record is recalled every so many days.
UNDATED_EVERY_DAYS = {
    ReminderImportance.LOW: 7,
    ReminderImportance.NORMAL: 3,
    ReminderImportance.HIGH: 1,
    ReminderImportance.CRITICAL: 1,
}
# With a date: so many days before it.
_DAYS_BEFORE = {
    ReminderImportance.LOW: 0,
    ReminderImportance.NORMAL: 0,
    ReminderImportance.HIGH: 1,
    ReminderImportance.CRITICAL: 3,
}
# And so many days after it; the others stay until it is done.
_DAYS_AFTER = {ReminderImportance.LOW: 0, ReminderImportance.NORMAL: 1}


def _month_later(start: date, months: int) -> date:
    """The same day of a later month, or the last one of a shorter month."""
    index = start.year * 12 + start.month - 1 + months
    year, month = index // 12, index % 12 + 1
    return date(year, month, min(start.day, monthrange(year, month)[1]))


def last_occurrence(start: date, repeat: ReminderRepeat, today: date) -> date | None:
    """The latest date of the row that is not after today; None before the first one."""
    if today < start:
        return None
    if repeat is ReminderRepeat.MONTHLY:
        months = (today.year - start.year) * 12 + today.month - start.month
        found = _month_later(start, months)
        return found if found <= today else _month_later(start, months - 1)
    return today - timedelta(days=(today - start).days % _STEP_DAYS[repeat])


def next_occurrence(start: date, repeat: ReminderRepeat, today: date) -> date:
    """The first date of the row after today."""
    if today < start:
        return start
    if repeat is ReminderRepeat.MONTHLY:
        months = (today.year - start.year) * 12 + today.month - start.month
        found = _month_later(start, months)
        return found if found > today else _month_later(start, months + 1)
    step = _STEP_DAYS[repeat]
    return today + timedelta(days=step - (today - start).days % step)


def is_done(occurrence: date, repeat: ReminderRepeat, last: date | None) -> bool:
    return last is not None and last >= occurrence - timedelta(days=EARLY_DAYS[repeat])


def record_shows(
    record: ReminderRecord, today: date, *, days_before: int | None, put_off: date | None
) -> bool:
    """Whether a record is recalled today. `put_off`: the member asked for it later, on
    this date, so it counts from there."""
    if put_off is not None and today < put_off:
        return False
    if record.due_on is None:
        start = put_off or record.created_on + timedelta(days=1)
        elapsed = (today - start).days
        return elapsed >= 0 and elapsed % UNDATED_EVERY_DAYS[record.importance] == 0
    if days_before is not None:
        return today >= record.due_on - timedelta(days=days_before)
    if today < record.due_on - timedelta(days=_DAYS_BEFORE[record.importance]):
        return False
    after = _DAYS_AFTER.get(record.importance)
    if after is None:
        return True
    return today <= max(record.due_on, put_off or record.due_on) + timedelta(days=after)
