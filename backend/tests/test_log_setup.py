"""Logging setup: application messages are printed, secrets in addresses are not."""

import logging

import pytest

from app.core.log_setup import REDACTED, RedactUrlSecrets, configure_logging, redact_url
from app.services.expenses.statements import read_pdf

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
        (f"/storage/join/{TOKEN}", f"/storage/join/{REDACTED}"),
        (
            f"/api/v1/storage/household/invites/{TOKEN}",
            f"/api/v1/storage/household/invites/{REDACTED}",
        ),
        ("/api/v1/titles?watchlist_id=1&status=done", "/api/v1/titles?watchlist_id=1&status=done"),
        # What a member looks for, and the person a question is about.
        (
            "/api/v1/expenses/sellers?q=Kiosk%20N&limit=50",
            f"/api/v1/expenses/sellers?q={REDACTED}&limit=50",
        ),
        (
            "/api/v1/expenses/transactions?key=to:anna",
            f"/api/v1/expenses/transactions?key={REDACTED}",
        ),
        (
            "/api/v1/storage/recipes/assistant-request?wishes=no%20sugar",
            f"/api/v1/storage/recipes/assistant-request?wishes={REDACTED}",
        ),
        ("/api/v1/storage/items/hint?name=Milk", f"/api/v1/storage/items/hint?name={REDACTED}"),
        # Whom a member looks for: friends, people to invite, a username being chosen.
        (
            "/api/v1/friends/search?username=made_up_person",
            f"/api/v1/friends/search?username={REDACTED}",
        ),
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


def damaged_statement(line: bytes) -> bytes:
    """A small PDF whose text operator has a line of the statement where a number belongs."""
    content = b"BT /F1 12 Tf 20 100 Td (" + line + b") Ts (text) Tj ET"
    objects = (
        b"<</Type/Catalog/Pages 2 0 R>>",
        b"<</Type/Pages/Kids[3 0 R]/Count 1>>",
        b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R"
        b"/Resources<</Font<</F1 5 0 R>>>>>>",
        b"<</Length %d>>stream\n%s\nendstream" % (len(content), content),
        b"<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    )
    body = b"%PDF-1.4\n"
    places = []
    for number, one in enumerate(objects, start=1):
        places.append(len(body))
        body += b"%d 0 obj%s\nendobj\n" % (number, one)
    table = b"".join(b"%010d 00000 n \n" % place for place in places)
    return body + (
        b"xref\n0 6\n0000000000 65535 f \n%strailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF"
        % (table, len(body))
    )


def test_a_damaged_statement_leaves_no_trace(caplog: pytest.LogCaptureFixture) -> None:
    line = b"23.12.2026 -3900 KOFE 3"
    logging.getLogger("pdfminer").setLevel(logging.NOTSET)
    read_pdf(damaged_statement(line))
    # The library does quote it, so the silence below is ours.
    assert "KOFE 3" in caplog.text

    caplog.clear()
    configure_logging()
    read_pdf(damaged_statement(line))
    assert caplog.text == ""
