"""Local days and hours of the plan. Points in time are stored in UTC; the member sees
and sends a date and an hour of their own clock."""

from datetime import UTC, date, datetime, time, timedelta

from app.models import User
from app.models.planner import MINUTES_IN_DAY
from app.services.local_dates import zone_of


def minutes_of(text: str) -> int:
    """ "19:30" as minutes from midnight."""
    hours, minutes = text.split(":")
    return int(hours) * 60 + int(minutes)


def clock_text(minutes: int) -> str:
    return f"{minutes // 60:02}:{minutes % 60:02}"


def moment(user: User, day: date, minutes: int) -> datetime:
    """An hour of the member's clock on a day; `MINUTES_IN_DAY` is the next midnight."""
    extra, rest = divmod(minutes, MINUTES_IN_DAY)
    local = datetime.combine(
        day + timedelta(days=extra), time(rest // 60, rest % 60), tzinfo=zone_of(user)
    )
    return local.astimezone(UTC)


def local(user: User, at: datetime) -> tuple[date, int]:
    """The member's date and minutes from midnight at a moment."""
    here = at.astimezone(zone_of(user))
    return here.date(), here.hour * 60 + here.minute


def day_bounds(user: User, first: date, last: date) -> tuple[datetime, datetime]:
    """From the local midnight that starts `first` to the one that ends `last`."""
    return moment(user, first, 0), moment(user, last, MINUTES_IN_DAY)
