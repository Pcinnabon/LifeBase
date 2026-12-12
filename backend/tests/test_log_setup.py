"""Logging setup: application messages are printed, secrets in addresses are not."""

import logging

import pytest

from app.core.log_setup import REDACTED, RedactUrlSecrets, configure_logging, redact_url

TOKEN = "made-up-token_0123456789abcdef"


@pytest.mark.parametrize(
    ("address", "expected"),
    [
        (
            f"/api/v1/auth/google/start?invite={TOKEN}",
            f"/api/v1/auth/google/start?invite={REDACTED}",
        ),
        (
            "/api/v1/auth/google/callback?state=s3cr3t&iss=https://accounts.google.com&code=4/0Ab",
            f"/api/v1/auth/google/callback?state={REDACTED}&iss=https://accounts.google.com"
            f"&code={REDACTED}",
        ),
        (f"/invite/{TOKEN}", f"/invite/{REDACTED}"),
        (f"/api/v1/invites/{TOKEN}/accept", f"/api/v1/invites/{REDACTED}/accept"),
        ("/api/v1/titles?watchlist_id=1&status=done", "/api/v1/titles?watchlist_id=1&status=done"),
        # Other parameters that only end in "code" stay.
        ("/api/v1/x?zipcode=123", "/api/v1/x?zipcode=123"),
    ],
)
def test_secrets_in_addresses_are_redacted(address: str, expected: str) -> None:
    assert redact_url(address) == expected


def test_the_access_log_line_is_redacted() -> None:
    record = logging.LogRecord(
        "uvicorn.access",
        logging.INFO,
        __file__,
        1,
        '%s - "%s %s HTTP/%s" %d',
        ("10.0.0.1:0", "GET", f"/api/v1/auth/google/start?invite={TOKEN}", "1.1", 302),
        None,
    )

    assert RedactUrlSecrets().filter(record) is True
    assert TOKEN not in record.getMessage()
    assert REDACTED in record.getMessage()


def test_configure_logging_is_idempotent() -> None:
    configure_logging()
    configure_logging()

    app_logger = logging.getLogger("app")
    assert app_logger.level == logging.INFO
    assert [h.get_name() for h in app_logger.handlers].count("lifebase") == 1
    access_filters = logging.getLogger("uvicorn.access").filters
    assert sum(isinstance(item, RedactUrlSecrets) for item in access_filters) == 1
