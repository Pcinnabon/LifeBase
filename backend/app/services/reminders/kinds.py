"""What a section declares about its reminders."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from enum import StrEnum

from sqlalchemy.orm import Session

from app.models import ReminderImportance, ReminderRepeat, Section, User


class ReminderTrigger(StrEnum):
    # A while has passed since it was last done; every new fact starts the count again.
    SINCE_LAST = "since_last"
    # By the calendar: every day, or on a date the member sets and then every week, two
    # weeks or month.
    REPEATING = "repeating"
    # Something waits for the member.
    WAITING = "waiting"
    # Records with a date, or put off without one.
    RECORDS = "records"


# Each function gets the session and the member and filters by that member itself. A date
# is the member's local one.
LastDone = Callable[[Session, User], date | None]
# How many wait, or their names in the members' own words.
Count = Callable[[Session, User], int | list[str]]


@dataclass(frozen=True)
class ReminderRecord:
    # The same reference as in the day plan, for example "errand:<id>".
    ref: str
    # The member's own words: the name of a food, of an errand.
    title: str
    created_on: date
    due_on: date | None = None
    importance: ReminderImportance = ReminderImportance.NORMAL


# The third argument is the member's today.
Records = Callable[[Session, User, date], list[ReminderRecord]]


@dataclass(frozen=True)
class SinceLast:
    days: int
    # None: there is nothing to remind about yet.
    last: LastDone
    # Remind also a member who has never done it.
    never: bool = False
    code = ReminderTrigger.SINCE_LAST


@dataclass(frozen=True)
class Repeating:
    repeat: ReminderRepeat
    # None: never done.
    last: LastDone
    # What the member may choose from.
    repeats: tuple[ReminderRepeat, ...] = (
        ReminderRepeat.WEEKLY,
        ReminderRepeat.BIWEEKLY,
        ReminderRepeat.MONTHLY,
    )
    code = ReminderTrigger.REPEATING


@dataclass(frozen=True)
class Waiting:
    count: Count
    code = ReminderTrigger.WAITING


@dataclass(frozen=True)
class ByRecords:
    records: Records
    # How long before the date; None: by the importance of each record.
    days_before: int | None = None
    code = ReminderTrigger.RECORDS


@dataclass(frozen=True)
class ReminderKind:
    # "<section>.<name>": kept with the member's settings, so it never changes.
    id: str
    section: Section
    trigger: SinceLast | Repeating | Waiting | ByRecords
    # Among the open ones, until the member changes it; records bring their own.
    importance: ReminderImportance = ReminderImportance.NORMAL
    enabled: bool = True
    # False: the section is still empty, its own first use speaks to the member. None: always.
    ready: Callable[[Session, User], bool] | None = None
