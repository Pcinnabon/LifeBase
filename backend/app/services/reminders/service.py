"""The member's reminders: which are open, their settings and answers. Functions do not
commit; every query filters by the member."""

from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import date, timedelta
from enum import StrEnum

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import (
    ReminderAnswer,
    ReminderImportance,
    ReminderRepeat,
    ReminderSetting,
    User,
)
from app.services.local_dates import local_date, user_today
from app.services.reminders.dates import (
    DEFAULT_START,
    is_done,
    last_occurrence,
    next_occurrence,
    record_shows,
)
from app.services.reminders.kinds import (
    ByRecords,
    ReminderKind,
    ReminderRecord,
    ReminderTrigger,
    Repeating,
    SinceLast,
    Waiting,
)
from app.services.reminders.registry import all_kinds

# "Not this time" for something that waits: there is no next date to wait for.
WAITING_SKIP_DAYS = 7
# A record is recalled at most this long before its date.
MAX_DAYS_BEFORE = 30
MAX_NAMES = 3

_ORDER = [
    ReminderImportance.HIGH,
    ReminderImportance.NORMAL,
    ReminderImportance.LOW,
]


class ReminderNotFoundError(Exception):
    """No such kind, or no such record of the member's."""


class ReminderChangeError(Exception):
    """The kind has no such setting or answer, or the first date is in the past."""


class ReminderReply(StrEnum):
    # Again in a few days.
    LATER = "later"
    # Not this time: again when its next time comes.
    SKIP = "skip"
    # Never again about this record.
    MUTE = "mute"


@dataclass(frozen=True)
class ReminderState:
    """A kind as it is for the member: the defaults with their changes."""

    kind: ReminderKind
    enabled: bool
    days: int | None
    repeat: ReminderRepeat | None
    # A daily one has no date of its own: any first date gives the same days.
    starts_on: date | None
    # None: every record has its own.
    importance: ReminderImportance | None
    # The first date that is asked about.
    counted_from: date | None = None

    @property
    def defaults(self) -> "ReminderState":
        """The same kind as nobody changed it."""
        return _defaults(self.kind)

    @property
    def changed(self) -> bool:
        """Whether resetting would do anything: the values count, not that they were set.
        The switch is apart."""
        return _rule(self) != _rule(self.defaults)


@dataclass(frozen=True)
class OpenReminder:
    kind: ReminderKind
    importance: ReminderImportance
    ref: str = ""
    # The words of a record, or the names of what waits.
    title: str | None = None
    due_on: date | None = None
    last_on: date | None = None
    # How many wait.
    count: int | None = None


@dataclass(frozen=True)
class ReminderOverview:
    state: ReminderState
    open: bool
    # When it comes next; null when it is off or follows no date.
    next_on: date | None


def find_kind(kind_id: str) -> ReminderKind:
    for kind in all_kinds():
        if kind.id == kind_id:
            return kind
    raise ReminderNotFoundError


def _setting(session: Session, user: User, kind: ReminderKind) -> ReminderSetting | None:
    return session.scalars(
        select(ReminderSetting).where(
            ReminderSetting.user_id == user.id, ReminderSetting.kind == kind.id
        )
    ).one_or_none()


def _defaults(kind: ReminderKind) -> ReminderState:
    trigger = kind.trigger
    days = repeat = starts_on = None
    if isinstance(trigger, SinceLast):
        days = trigger.days
    elif isinstance(trigger, ByRecords):
        days = trigger.days_before
    elif isinstance(trigger, Repeating):
        repeat, starts_on = trigger.repeat, DEFAULT_START
    importance = None if isinstance(trigger, ByRecords) else kind.importance
    return ReminderState(kind, kind.enabled, days, repeat, starts_on, importance)


def _rule(state: ReminderState) -> tuple[object, ...]:
    """What the member can set, to compare."""
    first = None if state.repeat is ReminderRepeat.DAILY else state.starts_on
    return state.days, state.repeat, first, state.importance


def _state(user: User, kind: ReminderKind, row: ReminderSetting | None) -> ReminderState:
    state = _defaults(kind)
    counted: list[date] = []
    if state.repeat is not None:
        # What was due before the section was turned on is nobody's debt.
        counted = [
            local_date(user, one.created_at) for one in user.sections if one.section is kind.section
        ]
    if row is None:
        return replace(state, counted_from=max(counted, default=None))
    if state.repeat is not None and row.counted_from is not None:
        counted.append(row.counted_from)
    return replace(
        state,
        enabled=row.off_since is None,
        days=state.days if row.days is None else row.days,
        repeat=row.repeat or state.repeat,
        starts_on=row.starts_on or state.starts_on,
        importance=row.importance or state.importance,
        counted_from=max(counted, default=None),
    )


def _states(session: Session, user: User) -> list[ReminderState]:
    """The kinds of the member's sections, in the portal's order."""
    enabled = user.enabled_sections
    kinds = sorted(
        (kind for kind in all_kinds() if kind.section in enabled),
        key=lambda kind: enabled.index(kind.section),
    )
    rows = {
        row.kind: row
        for row in session.scalars(
            select(ReminderSetting).where(ReminderSetting.user_id == user.id)
        )
    }
    return [_state(user, kind, rows.get(kind.id)) for kind in kinds]


Hidden = dict[tuple[str, str], date | None]


def _hidden(session: Session, user: User) -> Hidden:
    """When each answered reminder may come back; None: never."""
    rows = session.scalars(select(ReminderAnswer).where(ReminderAnswer.user_id == user.id))
    return {(row.kind, row.ref): row.hidden_until for row in rows}


def _records(
    session: Session,
    user: User,
    state: ReminderState,
    trigger: ByRecords,
    hidden: Hidden,
    today: date,
) -> list[OpenReminder]:
    found = []
    for record in trigger.records(session, user, today):
        answer = (state.kind.id, record.ref)
        put_off = hidden.get(answer)
        if answer in hidden and put_off is None:
            continue
        if record_shows(record, today, days_before=state.days, put_off=put_off):
            found.append(
                OpenReminder(
                    state.kind,
                    record.importance,
                    ref=record.ref,
                    title=record.title,
                    due_on=record.due_on,
                )
            )
    return found


def _occurrence(state: ReminderState, today: date) -> date | None:
    """The date a repeating reminder asks about now."""
    assert state.repeat is not None and state.starts_on is not None
    found = last_occurrence(state.starts_on, state.repeat, today)
    if found is None or (state.counted_from is not None and found < state.counted_from):
        return None
    return found


def _overview(
    session: Session, user: User, state: ReminderState, hidden: Hidden, today: date
) -> tuple[list[OpenReminder], date | None]:
    """What the kind shows today, and when it comes next if it does not."""
    kind, trigger = state.kind, state.kind.trigger
    if not state.enabled or (kind.ready is not None and not kind.ready(session, user)):
        return [], None
    if isinstance(trigger, ByRecords):
        return _records(session, user, state, trigger, hidden, today), None

    assert state.importance is not None
    importance = state.importance
    until = hidden.get((kind.id, ""))
    put_off = until is not None and today < until
    if isinstance(trigger, Waiting):
        found = trigger.count(session, user)
        names = found if isinstance(found, list) else []
        count = found if isinstance(found, int) else len(found)
        if count == 0:
            return [], None
        # A line of Today holds no more than a few names.
        title = ", ".join(names[:MAX_NAMES]) or None
        one = OpenReminder(kind, importance, title=title, count=count)
        return ([], until) if put_off else ([one], None)

    last = trigger.last(session, user)
    if isinstance(trigger, SinceLast):
        assert state.days is not None
        due = None if last is None else last + timedelta(days=state.days)
        if last is None and not trigger.never:
            return [], None
        if due is not None and today < due:
            return [], max(due, until) if until else due
    else:
        assert state.repeat is not None and state.starts_on is not None
        due = _occurrence(state, today)
        following = next_occurrence(state.starts_on, state.repeat, today)
        if due is None or is_done(due, state.repeat, last):
            return [], max(following, until) if until else following
        one = OpenReminder(kind, importance, due_on=due, last_on=last)
        return ([], until) if put_off else ([one], following)
    one = OpenReminder(kind, importance, due_on=due, last_on=last)
    return ([], until) if put_off else ([one], None)


def open_reminders(session: Session, user: User, today: date | None = None) -> list[OpenReminder]:
    """What the member is reminded of now, the most pressing first. Today shows it; a
    delivery to a phone will ask the same function, so nothing switched off gets out."""
    day = today or user_today(user)
    hidden = _hidden(session, user)
    found = [
        one
        for state in _states(session, user)
        for one in _overview(session, user, state, hidden, day)[0]
    ]
    return sorted(found, key=lambda one: (_ORDER.index(one.importance), one.due_on or date.max))


def list_reminders(session: Session, user: User) -> list[ReminderOverview]:
    """Every kind of the member's sections with its settings."""
    today = user_today(user)
    hidden = _hidden(session, user)
    found = []
    for state in _states(session, user):
        shown, next_on = _overview(session, user, state, hidden, today)
        found.append(ReminderOverview(state, bool(shown), next_on))
    return found


@dataclass(frozen=True)
class ReminderChange:
    """What the member changes; None stays as it is."""

    enabled: bool | None = None
    days: int | None = None
    repeat: ReminderRepeat | None = None
    starts_on: date | None = None
    importance: ReminderImportance | None = None


def _check(kind: ReminderKind, change: ReminderChange, today: date) -> None:
    trigger = kind.trigger
    if change.days is not None:
        if isinstance(trigger, SinceLast):
            wrong = change.days < 1
        elif isinstance(trigger, ByRecords) and trigger.days_before is not None:
            wrong = change.days > MAX_DAYS_BEFORE
        else:
            wrong = True
        if wrong:
            raise ReminderChangeError
    dated = change.repeat is not None or change.starts_on is not None
    if dated and not isinstance(trigger, Repeating):
        raise ReminderChangeError
    if (
        change.repeat is not None
        and isinstance(trigger, Repeating)
        and change.repeat not in trigger.repeats
    ):
        raise ReminderChangeError
    if change.starts_on is not None and change.starts_on < today:
        raise ReminderChangeError
    if change.importance is not None and isinstance(trigger, ByRecords):
        raise ReminderChangeError


def change_reminder(
    session: Session, user: User, kind: ReminderKind, change: ReminderChange
) -> ReminderOverview:
    today = user_today(user)
    _check(kind, change, today)
    row = _setting(session, user, kind)
    if row is None:
        row = ReminderSetting(
            user_id=user.id, kind=kind.id, off_since=None if kind.enabled else today
        )
        session.add(row)
    if change.enabled is False and row.off_since is None:
        row.off_since = today
    elif change.enabled and row.off_since is not None:
        # The dates that passed while it was off are not made up for. Switched off by
        # mistake and on again the same day, it is as before.
        if row.off_since < today:
            row.counted_from = today
        row.off_since = None
    if change.days is not None:
        row.days = change.days
    if change.importance is not None:
        row.importance = change.importance
    if change.repeat is not None or change.starts_on is not None:
        row.repeat = change.repeat or row.repeat
        row.starts_on = change.starts_on or row.starts_on
        row.counted_from = today
        if _state(user, kind, row).repeat is ReminderRepeat.DAILY:
            row.starts_on = None
    if any(
        value is not None
        for value in (change.days, change.repeat, change.starts_on, change.importance)
    ):
        # Another setting: what was put off by the former ones no longer is.
        take_back(session, user, kind, "")
    session.flush()
    return _one_overview(session, user, kind, row, today)


def reset_reminder(session: Session, user: User, kind: ReminderKind) -> ReminderOverview:
    """The kind's own defaults again: when it comes and how important it is. It stays
    switched on or off as it was."""
    today = user_today(user)
    row = _setting(session, user, kind)
    if row is not None:
        if row.repeat is not None or row.starts_on is not None:
            row.counted_from = today
        row.days = row.repeat = row.starts_on = row.importance = None
    take_back(session, user, kind, "")
    session.flush()
    return _one_overview(session, user, kind, row, today)


def _one_overview(
    session: Session, user: User, kind: ReminderKind, row: ReminderSetting | None, today: date
) -> ReminderOverview:
    state = _state(user, kind, row)
    shown, next_on = _overview(session, user, state, _hidden(session, user), today)
    return ReminderOverview(state, bool(shown), next_on)


def _forget_gone(
    session: Session, user: User, kind: ReminderKind, records: Sequence[ReminderRecord]
) -> None:
    """Answers about records that are done or gone are of no use."""
    session.execute(
        delete(ReminderAnswer).where(
            ReminderAnswer.user_id == user.id,
            ReminderAnswer.kind == kind.id,
            ReminderAnswer.ref.not_in([record.ref for record in records]),
        )
    )


def reply_to_reminder(
    session: Session, user: User, kind: ReminderKind, reply: ReminderReply, *, days: int, ref: str
) -> date | None:
    """Hide a reminder. Returns the date it may come back on; None: never."""
    today = user_today(user)
    trigger = kind.trigger
    until: date | None = today + timedelta(days=days)
    if isinstance(trigger, ByRecords):
        records = trigger.records(session, user, today)
        if all(record.ref != ref for record in records):
            raise ReminderNotFoundError
        if reply is ReminderReply.SKIP:
            raise ReminderChangeError
        _forget_gone(session, user, kind, records)
        if reply is ReminderReply.MUTE:
            until = None
    else:
        if ref:
            raise ReminderNotFoundError
        if reply is ReminderReply.MUTE:
            raise ReminderChangeError
        if reply is ReminderReply.SKIP:
            state = _state(user, kind, _setting(session, user, kind))
            if trigger.code is ReminderTrigger.REPEATING:
                assert state.repeat is not None and state.starts_on is not None
                until = next_occurrence(state.starts_on, state.repeat, today)
            else:
                until = today + timedelta(days=state.days or WAITING_SKIP_DAYS)
    row = session.scalars(
        select(ReminderAnswer).where(
            ReminderAnswer.user_id == user.id,
            ReminderAnswer.kind == kind.id,
            ReminderAnswer.ref == ref,
        )
    ).one_or_none()
    if row is None:
        row = ReminderAnswer(user_id=user.id, kind=kind.id, ref=ref)
        session.add(row)
    row.hidden_until = until
    session.flush()
    return until


def take_back(session: Session, user: User, kind: ReminderKind, ref: str) -> None:
    """Undo an answer. Without one there is nothing to do."""
    session.execute(
        delete(ReminderAnswer).where(
            ReminderAnswer.user_id == user.id,
            ReminderAnswer.kind == kind.id,
            ReminderAnswer.ref == ref,
        )
    )
