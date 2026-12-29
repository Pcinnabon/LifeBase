"""Sending letters by SMTP. Any provider works: the address and the key are settings."""

import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import Settings

TIMEOUT_SECONDS = 20


class MailError(Exception):
    """The mail server did not take the letter. Sending it again later may help."""


def send_mail(settings: Settings, letter: EmailMessage) -> None:
    """Hand the letter to the mail server over TLS. The server's certificate is checked."""
    if (
        settings.smtp_host is None
        or settings.smtp_username is None
        or settings.smtp_password is None
    ):
        raise MailError("Mail is not configured")
    try:
        with smtplib.SMTP_SSL(
            settings.smtp_host,
            settings.smtp_port,
            timeout=TIMEOUT_SECONDS,
            context=ssl.create_default_context(),
        ) as server:
            server.login(settings.smtp_username, settings.smtp_password.get_secret_value())
            server.send_message(letter)
    except OSError as error:  # smtplib's own errors are among them
        # The server's answer may quote the letter or the addresses: name the error only.
        code = getattr(error, "smtp_code", None)
        raise MailError(type(error).__name__ + (f" {code}" if code else "")) from None
