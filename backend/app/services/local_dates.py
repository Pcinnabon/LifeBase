"""Members' local calendar dates.

A workout, a practice check-in or a body weight belongs to the day on the member's own
calendar, not to a UTC day: a workout at 00:30 in Berlin is on that local date, even
though it is still the previous day in UTC. The day starts at local midnight.

The member's time zone is an IANA name stored in the profile (`users.timezone`). Until a
client sends one, UTC is used. All "today" logic on the backend (the plan shift after a
break, bulk marking of a period, the assistant) goes through `user_today`, so clients
never have to send their own idea of today.
"""

from datetime import UTC, date, datetime, time, tzinfo
from functools import cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError, available_timezones

from app.models import User
from app.models.common import utc_now


@cache
def _known_timezones() -> frozenset[str]:
    return frozenset(available_timezones())


def is_valid_timezone(name: str) -> bool:
    """True for a name in the IANA time zone database, such as "Europe/Berlin".

    Older aliases the database still carries ("Asia/Calcutta") are accepted too, because
    some browsers report them.
    """
    return name in _known_timezones()


def zone_of(user: User) -> tzinfo:
    """The member's time zone; UTC while the profile has none or it is no longer known."""
    if user.timezone is None:
        return UTC
    try:
        return ZoneInfo(user.timezone)
    except (ZoneInfoNotFoundError, ValueError):
        # A name removed from a later database release: fall back rather than fail.
        return UTC


def local_date(user: User, moment: datetime) -> date:
    """The member's calendar date at a given moment (timezone-aware)."""
    if moment.tzinfo is None:
        raise ValueError("Naive datetime: pass a timezone-aware value")
    return moment.astimezone(zone_of(user)).date()


def start_of_day(user: User, day: date) -> datetime:
    """The moment a day begins on the member's calendar."""
    return datetime.combine(day, time.min, zone_of(user)).astimezone(UTC)


def user_today(user: User, now: datetime | None = None) -> date:
    """Today's date on the member's calendar."""
    return local_date(user, now or utc_now())
