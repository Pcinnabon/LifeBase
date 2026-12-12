"""Members' local dates: the day a workout, check-in or weight belongs to."""

from datetime import UTC, date, datetime, timedelta, timezone

import pytest

from app.models import User
from app.services.local_dates import is_valid_timezone, local_date, user_today, zone_of


def member(zone: str | None) -> User:
    return User(email="demo@example.test", display_name="Demo", timezone=zone)


@pytest.mark.parametrize(
    ("zone", "moment", "expected"),
    [
        # UTC+5: from 19:00 UTC it is already the next day.
        ("Asia/Karachi", datetime(2026, 3, 9, 19, 0, tzinfo=UTC), date(2026, 3, 10)),
        ("Asia/Karachi", datetime(2026, 3, 9, 18, 59, tzinfo=UTC), date(2026, 3, 9)),
        # UTC-5 in winter: early UTC hours are still the previous day.
        ("America/New_York", datetime(2026, 1, 1, 4, 59, tzinfo=UTC), date(2025, 12, 31)),
        ("America/New_York", datetime(2026, 1, 1, 5, 0, tzinfo=UTC), date(2026, 1, 1)),
        # Daylight saving time: UTC-4 in summer, so midnight moves an hour earlier in UTC.
        ("America/New_York", datetime(2026, 7, 1, 4, 0, tzinfo=UTC), date(2026, 7, 1)),
        ("America/New_York", datetime(2026, 7, 1, 3, 59, tzinfo=UTC), date(2026, 6, 30)),
        # Half-hour offsets (UTC+5:30).
        ("Asia/Kolkata", datetime(2026, 5, 1, 18, 30, tzinfo=UTC), date(2026, 5, 2)),
        ("Asia/Kolkata", datetime(2026, 5, 1, 18, 29, tzinfo=UTC), date(2026, 5, 1)),
        # No time zone yet: the UTC date.
        (None, datetime(2026, 5, 1, 23, 59, tzinfo=UTC), date(2026, 5, 1)),
    ],
)
def test_local_date_around_midnight(zone: str | None, moment: datetime, expected: date) -> None:
    assert local_date(member(zone), moment) == expected


def test_the_moment_may_be_given_in_any_zone() -> None:
    moment = datetime(2026, 5, 2, 1, 0, tzinfo=timezone(timedelta(hours=3)))  # 22:00 UTC

    assert local_date(member("Asia/Karachi"), moment) == date(2026, 5, 2)
    assert local_date(member("UTC"), moment) == date(2026, 5, 1)


def test_naive_moments_are_rejected() -> None:
    with pytest.raises(ValueError, match="Naive"):
        local_date(member("Asia/Karachi"), datetime(2026, 5, 1, 12, 0))


def test_changing_the_time_zone_changes_today() -> None:
    now = datetime(2026, 5, 1, 21, 0, tzinfo=UTC)
    user = member("Europe/London")
    assert user_today(user, now) == date(2026, 5, 1)

    user.timezone = "Asia/Tokyo"

    assert user_today(user, now) == date(2026, 5, 2)


def test_today_defaults_to_the_current_moment() -> None:
    user = member("Pacific/Kiritimati")

    before = datetime.now(UTC)
    today = user_today(user)
    after = datetime.now(UTC)

    assert today in {local_date(user, before), local_date(user, after)}


def test_an_unknown_stored_zone_falls_back_to_utc() -> None:
    # A name removed from a later release of the time zone database must not break requests.
    assert zone_of(member("Nowhere/Gone")) == UTC
    assert zone_of(member("../etc/passwd")) == UTC


@pytest.mark.parametrize(
    ("name", "valid"),
    [
        ("Asia/Karachi", True),
        ("Europe/Moscow", True),
        ("UTC", True),
        ("Asia/Calcutta", True),
        ("asia/karachi", False),
        ("Mars/Olympus_Mons", False),
        ("../etc/passwd", False),
        ("", False),
    ],
)
def test_valid_time_zone_names(name: str, valid: bool) -> None:
    assert is_valid_timezone(name) is valid
