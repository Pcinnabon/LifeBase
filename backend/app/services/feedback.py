"""Feedback: a member reports a problem or an idea, the people who run the server get a letter.

The message is stored first and the letter follows, so nothing is lost while the mail
server is away: the daily job (`manage_users.py purge-deleted`) sends what still waits.
The copy on the server lets messages be reviewed (`manage_feedback.py`). It is deleted by
closing the message, after FEEDBACK_KEEP_DAYS or with the account.

The letter names the member by display name and nickname, never by email.
Functions do not commit unless they say so: the caller does.
"""

import json
import logging
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import format_datetime, formataddr, make_msgid
from functools import cache
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.mail import MailError, send_mail
from app.core.storage import FileStorage
from app.core.version import app_version
from app.models import FeedbackKind, FeedbackMessage, User
from app.models.common import utc_now
from app.services.pictures import open_picture, shrink, to_webp

logger = logging.getLogger(__name__)

TEXTS_DIR = Path(__file__).resolve().parents[1] / "letter_texts"
MAX_PHOTOS = 3
# A phone's screenshot fits as it is; a photo of the camera gets smaller.
PHOTO_PIXELS = 3_000_000
PHOTO_QUALITY = 80
SUBJECT_LENGTH = 70
# The request sends the letter itself; the daily job leaves it that much time.
SENDING_TIME = timedelta(minutes=15)


@dataclass(frozen=True)
class NewFeedback:
    kind: FeedbackKind
    text: str
    app_version: str | None = None
    device: str | None = None


def photo_keys(message: FeedbackMessage) -> list[str]:
    """Where the message's photos lie in the file storage."""
    return [f"feedback/{message.id}-{number + 1}.webp" for number in range(message.photo_count)]


def submit(
    session: Session,
    storage: FileStorage,
    user: User,
    new: NewFeedback,
    photos: Sequence[bytes],
    *,
    max_kept: int,
) -> FeedbackMessage:
    """Store a message with its photos. Commits. Raises UnsupportedImageError before storing
    anything.

    The row goes first: files are only ever found through their row, so a file without one
    would outlive the member's account."""
    pictures = [to_webp(shrink(open_picture(data), PHOTO_PIXELS), PHOTO_QUALITY) for data in photos]
    message = FeedbackMessage(
        id=uuid.uuid4(),
        user_id=user.id,
        kind=new.kind,
        text=new.text,
        app_version=new.app_version,
        device=new.device,
        photo_count=len(pictures),
    )
    session.add(message)
    session.commit()
    try:
        for key, picture in zip(photo_keys(message), pictures, strict=True):
            storage.save(key, picture)
    except Exception:
        remove(session, storage, message)
        session.commit()
        raise
    # The storage cannot grow without an end: the oldest copies make room.
    kept = select(FeedbackMessage).where(FeedbackMessage.user_id == user.id)
    newest_first = kept.order_by(FeedbackMessage.created_at.desc(), FeedbackMessage.id)
    for old in session.scalars(newest_first.offset(max_kept)).all():
        remove(session, storage, old)
    session.commit()
    return message


def remove(session: Session, storage: FileStorage, message: FeedbackMessage) -> None:
    """Delete a message with its photos."""
    for key in photo_keys(message):
        storage.delete(key)
    session.delete(message)


def remove_photos_of(session: Session, storage: FileStorage, user_id: uuid.UUID) -> None:
    """Delete the files of a person whose account goes; the database removes the rows."""
    for message in session.scalars(
        select(FeedbackMessage).where(FeedbackMessage.user_id == user_id)
    ):
        for key in photo_keys(message):
            storage.delete(key)


def purge_old(
    session: Session, storage: FileStorage, *, keep_days: int, now: datetime | None = None
) -> int:
    """Delete messages kept long enough. Returns how many."""
    before = (now or utc_now()) - timedelta(days=keep_days)
    old = session.scalars(select(FeedbackMessage).where(FeedbackMessage.created_at < before)).all()
    for message in old:
        remove(session, storage, message)
    session.flush()
    return len(old)


@cache
def _texts(locale: str) -> dict[str, str]:
    texts: dict[str, str] = json.loads((TEXTS_DIR / f"feedback.{locale}.json").read_text("utf-8"))
    return texts


def _subject(kind: str, text: str) -> str:
    # One line: a line break is not allowed in a header.
    line = " ".join(text.split())
    if len(line) > SUBJECT_LENGTH:
        line = line[: SUBJECT_LENGTH - 1].rstrip() + "…"
    return f"[{kind}] {line}"


def compose(
    settings: Settings, storage: FileStorage, message: FeedbackMessage, author: User
) -> EmailMessage:
    """The letter about a message, with the photos attached."""
    texts = _texts(settings.feedback_email_locale)
    sender, recipient = settings.feedback_email_from or "", settings.feedback_email_to or ""
    letter = EmailMessage()
    letter["Subject"] = _subject(texts[message.kind], message.text)
    letter["From"] = formataddr((settings.app_name, sender))
    letter["To"] = recipient
    letter["Date"] = format_datetime(message.created_at)
    letter["Message-ID"] = make_msgid(message.id.hex, domain=sender.rpartition("@")[2])
    versions = texts["versions"].format(
        app=message.app_version or texts["unknown"], server=app_version()
    )
    facts = {
        # On one line, so that no name can look like another fact.
        "from": f"{' '.join(author.display_name.split())}, @{author.username}",
        "version": versions,
        "device": message.device or texts["unknown"],
        "settings": f"{author.locale}, {author.theme}",
        "sent": f"{message.created_at:%Y-%m-%d %H:%M} UTC",
        "number": message.id.hex[:8],
        "photos": str(message.photo_count),
    }
    lines = [f"{texts[name]}: {value}" for name, value in facts.items()]
    letter.set_content(message.text + "\n\n-- \n" + "\n".join(lines) + "\n")
    for number, key in enumerate(photo_keys(message), start=1):
        picture = storage.load(key)
        if picture is not None:
            letter.add_attachment(
                picture, maintype="image", subtype="webp", filename=f"photo-{number}.webp"
            )
    return letter


def send_letter(
    session: Session, storage: FileStorage, settings: Settings, message: FeedbackMessage
) -> bool:
    """Send the letter about a message and note it. Commits. False if the mail server
    did not take it: the message waits for the next try."""
    author = session.get_one(User, message.user_id)
    try:
        send_mail(settings, compose(settings, storage, message, author))
    except MailError as error:
        logger.warning("Feedback %s waits: the letter was not sent (%s)", message.id, error)
        return False
    message.emailed_at = utc_now()
    session.commit()
    return True


def send_waiting(
    session: Session, storage: FileStorage, settings: Settings, now: datetime | None = None
) -> tuple[int, int]:
    """Send the letters that did not go out with the request. Commits after each one.
    Returns how many were sent and how many still wait."""
    before = (now or utc_now()) - SENDING_TIME
    waiting = session.scalars(
        select(FeedbackMessage)
        .where(FeedbackMessage.emailed_at.is_(None), FeedbackMessage.created_at < before)
        .order_by(FeedbackMessage.created_at)
    ).all()
    sent = 0
    for message in waiting:
        if not send_letter(session, storage, settings, message):
            # The mail server is away: the others would only wait for it as well.
            break
        sent += 1
    return sent, len(waiting) - sent
