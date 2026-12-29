"""Logging: our own messages reach the server log, secrets in request addresses do not.

uvicorn prints its own access log, but messages of the application's loggers (`app.*`)
below WARNING would go nowhere. `configure_logging` gives them a handler at INFO, so for
example the reason a sign-in was refused is in the log.

Request addresses can carry one-time secrets: an invite token (`?invite=`, `/invite/<token>`
and `/storage/join/<token>` on the website, `/invites/<token>` in the API) and Google's `code`
and `state`. They can also carry private words: what a member looks for (`q`, `name`), whom
they look for (`username`), the shop and the person a question of Expenses is about (`key`),
what somebody eats and does not (`wishes`). The access log replaces them with REDACTED. The
same rule is applied by Caddy (deploy/caddy/Caddyfile).

A library that reads PDF files can quote a damaged one in its messages, and this file is a
bank statement: these loggers are silent.
"""

import logging
import re

REDACTED = "REDACTED"
# A value of the query that is a secret or private (Google's code contains "/").
SECRET_IN_QUERY = re.compile(r"([?&](?:invite|code|state|q|key|name|username|wishes)=)[^&#\s\"]+")
# The path segment after /invite/ and /storage/join/ (website) or /invites/ (API).
SECRET_IN_PATH = re.compile(r"(/invites?/|/storage/join/)[^/?#\s\"]+")

# Loggers that can print what is inside a member's file.
QUOTES_FILES = ("pdfminer", "pdfplumber")

_HANDLER_NAME = "lifebase"


def redact_url(text: str) -> str:
    """The address with every secret it may carry replaced by REDACTED."""
    text = SECRET_IN_QUERY.sub(rf"\g<1>{REDACTED}", text)
    return SECRET_IN_PATH.sub(rf"\g<1>{REDACTED}", text)


class RedactUrlSecrets(logging.Filter):
    """Redacts secrets in the arguments of uvicorn's access log lines (one of them is the
    path with its query)."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(
                redact_url(arg) if isinstance(arg, str) else arg for arg in record.args
            )
        return True


def configure_logging() -> None:
    """Idempotent: safe to call every time an application is created (tests do)."""
    app_logger = logging.getLogger("app")
    app_logger.setLevel(logging.INFO)
    if not any(handler.get_name() == _HANDLER_NAME for handler in app_logger.handlers):
        handler = logging.StreamHandler()
        handler.set_name(_HANDLER_NAME)
        handler.setFormatter(logging.Formatter("%(levelname)s:     %(name)s - %(message)s"))
        app_logger.addHandler(handler)
    access_logger = logging.getLogger("uvicorn.access")
    if not any(isinstance(item, RedactUrlSecrets) for item in access_logger.filters):
        access_logger.addFilter(RedactUrlSecrets())
    for name in QUOTES_FILES:
        logging.getLogger(name).setLevel(logging.CRITICAL + 1)
