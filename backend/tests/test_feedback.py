"""Feedback: receiving messages, the letter about them, keeping and closing copies.

No letter leaves the machine: the mail server is a class of this file.
"""

import io
import json
import smtplib
import ssl
from collections.abc import Callable, Iterator
from datetime import timedelta
from email.message import EmailMessage
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.cli.manage_feedback import main as manage_feedback
from app.cli.manage_users import main as manage_users
from app.core.config import Settings, get_settings
from app.core.mail import MailError, send_mail
from app.core.storage import get_storage
from app.models import FeedbackMessage, User
from app.models.common import utc_now
from app.services.account_deletion import purge_due_accounts
from app.services.feedback import PHOTO_PIXELS, TEXTS_DIR, purge_old, send_waiting
from app.services.pictures import MAX_UPLOAD_BYTES
from tests.conftest import SignedInUser
from tests.test_avatars import photo_with_location, picture

FEEDBACK = "/api/v1/feedback"
TEXT = "The tick of a set is gone after I come back."
WEB_ORIGIN = {"Origin": "http://localhost:5173"}


class MailServer:
    """Takes letters instead of smtplib.SMTP_SSL and remembers them."""

    letters: list[EmailMessage]
    logins: list[tuple[str, str]]
    failure: OSError | None

    def __init__(self) -> None:
        self.letters, self.logins, self.failure = [], [], None

    def connect(self, host: str, port: int, *, timeout: float, context: ssl.SSLContext) -> object:
        assert (host, port) == ("smtp.example.test", 465)
        assert context.verify_mode == ssl.CERT_REQUIRED and context.check_hostname
        if self.failure:
            raise self.failure
        return self

    def __enter__(self) -> "MailServer":
        return self

    def __exit__(self, *_: object) -> None:
        pass

    def login(self, username: str, password: str) -> None:
        self.logins.append((username, password))

    def send_message(self, letter: EmailMessage) -> None:
        letter.as_bytes()  # a letter that cannot be written down fails here
        self.letters.append(letter)


@pytest.fixture
def mail(monkeypatch: pytest.MonkeyPatch) -> MailServer:
    """Outgoing mail is configured, and this server takes it."""
    server = MailServer()
    monkeypatch.setattr(smtplib, "SMTP_SSL", server.connect)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.test")
    monkeypatch.setenv("SMTP_USERNAME", "made-up-user")
    monkeypatch.setenv("SMTP_PASSWORD", "made-up-password")
    monkeypatch.setenv("FEEDBACK_EMAIL_FROM", "feedback@example.test")
    monkeypatch.setenv("FEEDBACK_EMAIL_TO", "owner@example.test")
    get_settings.cache_clear()
    return server


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


@pytest.fixture
def factory(db_session: Session) -> Iterator[sessionmaker[Session]]:
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)
    yield sessionmaker(bind=engine)


def send(client: TestClient, user: SignedInUser, *photos: bytes, **fields: str) -> str:
    response = client.post(
        FEEDBACK,
        data={"kind": "problem", "text": TEXT, **fields},
        files=[("photos", (f"{n}.png", data, "image/png")) for n, data in enumerate(photos)],
        headers=user.headers,
    )
    assert response.status_code == 201, response.text
    assert set(response.json()) == {"id", "created_at"}
    return str(response.json()["id"])


def messages(db_session: Session) -> list[FeedbackMessage]:
    db_session.expire_all()
    query = select(FeedbackMessage).order_by(FeedbackMessage.created_at)
    return list(db_session.scalars(query))


def photos_on_disk() -> list[Path]:
    return sorted((get_settings().storage_dir / "feedback").glob("*"))


def attachments(letter: EmailMessage) -> list[Image.Image]:
    return [Image.open(io.BytesIO(part.get_content())) for part in letter.iter_attachments()]


def body(letter: EmailMessage) -> str:
    part = letter.get_body(("plain",))
    assert part is not None
    return str(part.get_content())


def test_a_message_is_kept_and_goes_out_as_a_letter(
    client: TestClient, db_session: Session, user_a: SignedInUser, mail: MailServer
) -> None:
    send(client, user_a, picture("PNG"), app_version="1.2.3", device="Firefox 140, Windows 11")

    [message] = messages(db_session)
    assert (message.user_id, message.kind, message.text) == (user_a.user.id, "problem", TEXT)
    assert message.emailed_at is not None
    [letter] = mail.letters
    assert mail.logins == [("made-up-user", "made-up-password")]
    assert letter["To"] == "owner@example.test"
    assert letter["From"] == "LifeBase <feedback@example.test>"
    assert letter["Subject"] == f"[Problem] {TEXT}"
    text = body(letter)
    assert text.startswith(TEXT)
    assert f"From: User A, @{user_a.user.username}" in text
    assert "app 1.2.3, server " in text and "Firefox 140, Windows 11" in text
    assert message.id.hex[:8] in text
    # Who runs the server learns the nickname; the email stays private.
    assert "user-a@example.test" not in letter.as_string()
    assert len(attachments(letter)) == 1


def test_the_letter_can_be_in_russian(
    client: TestClient, user_a: SignedInUser, mail: MailServer, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FEEDBACK_EMAIL_LOCALE", "ru")
    get_settings.cache_clear()

    send(client, user_a, kind="idea")

    russian = json.loads((TEXTS_DIR / "feedback.ru.json").read_text("utf-8"))
    english = json.loads((TEXTS_DIR / "feedback.en.json").read_text("utf-8"))
    assert russian.keys() == english.keys()
    assert str(mail.letters[0]["Subject"]).startswith(f"[{russian['idea']}] ")
    assert f"{russian['device']}: {russian['unknown']}" in body(mail.letters[0])


def test_a_long_text_of_several_lines_gives_a_short_subject(
    client: TestClient, db_session: Session, user_a: SignedInUser, mail: MailServer
) -> None:
    # A line break in a header could add headers of its own.
    text = "First line\r\nBcc: other@example.test\n" + "word " * 40
    send(client, user_a, text=text)

    [letter] = mail.letters
    subject = str(letter["Subject"])
    assert subject.startswith("[Problem] First line Bcc: other@example.test word")
    assert len(subject) <= 80 and subject.endswith("…")
    assert letter["Bcc"] is None
    # A browser sends a line break as two characters; it is stored and counted as one.
    assert messages(db_session)[0].text == text.strip().replace("\r\n", "\n")
    send(client, user_a, text="x\r\n" * 1999 + "xx")
    assert len(messages(db_session)[1].text) == 4000


def test_photos_lose_their_metadata_and_get_smaller(
    client: TestClient, user_a: SignedInUser, mail: MailServer
) -> None:
    long_screenshot = picture("PNG", size=(1000, 8000))
    send(client, user_a, photo_with_location(), long_screenshot, picture("WEBP"))

    first, second, third = attachments(mail.letters[0])
    assert first.size == (800, 600) and third.size == (800, 600)
    assert not first.getexif()
    width, height = second.size
    assert width * height <= PHOTO_PIXELS and abs(height / width - 8) < 0.1
    files = [path.read_bytes() for path in photos_on_disk()]
    assert len(files) == 3
    assert not any(b"Made-up Phone" in data for data in files)


def test_without_mail_settings_the_message_is_only_kept(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    send(client, user_a, picture("JPEG"))

    [message] = messages(db_session)
    assert message.emailed_at is None and message.photo_count == 1


@pytest.mark.parametrize(
    ("fields", "status"),
    [
        ({"text": ""}, 422),
        ({"text": "   \n "}, 422),
        ({"text": "x" * 4001}, 422),
        ({"kind": "praise"}, 422),
        ({"device": "x" * 501}, 422),
        ({"app_version": "x" * 65}, 422),
        ({"text": "x" * 4000}, 201),
        ({"app_version": " ", "device": ""}, 201),
    ],
)
def test_fields_are_checked(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    fields: dict[str, str],
    status: int,
) -> None:
    data = {"kind": "problem", "text": TEXT, **fields}
    response = client.post(FEEDBACK, data=data, headers=user_a.headers)

    assert response.status_code == status
    assert len(messages(db_session)) == (status == 201)
    if status == 201:
        assert messages(db_session)[0].device is None


@pytest.mark.parametrize(
    ("photos", "status", "code"),
    [
        ([picture("PNG")] * 4, 422, "validation_error"),
        ([picture("PNG"), b"not a picture"], 400, "unsupported_image"),
        ([picture("PNG"), picture("PNG") + b"\0" * MAX_UPLOAD_BYTES], 413, "file_too_large"),
    ],
    ids=["four", "not a picture", "over 5 MB"],
)
def test_a_wrong_photo_stores_nothing(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    mail: MailServer,
    photos: list[bytes],
    status: int,
    code: str,
) -> None:
    response = client.post(
        FEEDBACK,
        data={"kind": "problem", "text": TEXT},
        files=[("photos", ("a.png", data, "image/png")) for data in photos],
        headers=user_a.headers,
    )

    assert (response.status_code, response.json()["error"]["code"]) == (status, code)
    assert messages(db_session) == [] and photos_on_disk() == [] and mail.letters == []


def test_ten_messages_a_day(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    for _ in range(10):
        send(client, user_a)

    response = client.post(FEEDBACK, data={"kind": "idea", "text": TEXT}, headers=user_a.headers)

    assert response.status_code == 429 and int(response.headers["retry-after"]) > 0
    assert len(messages(db_session)) == 10
    send(client, user_b)  # everyone has a limit of their own


def test_the_oldest_copies_make_room(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAX_FEEDBACK_PER_USER", "2")
    get_settings.cache_clear()
    send(client, user_b, picture("PNG"), text="Of the other one")
    for number in range(4):
        send(client, user_a, picture("PNG"), text=f"Message {number}")

    texts = [message.text for message in messages(db_session)]
    assert texts == ["Of the other one", "Message 2", "Message 3"]
    assert len(photos_on_disk()) == 3


def test_nobody_reads_or_changes_messages_through_the_api(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    number = send(client, user_a, picture("PNG"))
    key = photos_on_disk()[0].name

    for user in (user_a, user_b):
        assert client.get(FEEDBACK, headers=user.headers).status_code == 405
        for path in (f"{FEEDBACK}/{number}", f"/api/v1/avatars/{key.partition('.')[0]}"):
            for method in ("GET", "PATCH", "DELETE"):
                answer = client.request(method, path, headers=user.headers)
                assert answer.status_code in (404, 405), (method, path)
    # The author is always the person who is signed in.
    send(client, user_b, user_id=str(user_a.user.id))
    assert [m.user_id for m in messages(db_session)] == [user_a.user.id, user_b.user.id]


def test_needs_sign_in_and_our_site(client: TestClient, user_a: SignedInUser) -> None:
    data = {"kind": "problem", "text": TEXT}
    assert client.post(FEEDBACK, data=data).status_code == 401

    client.cookies.set("access_token", user_a.tokens.access_token, path="/api")
    foreign = client.post(FEEDBACK, data=data, headers={"Origin": "https://evil.example.test"})
    own = client.post(FEEDBACK, data=data, headers=WEB_ORIGIN)
    assert (foreign.status_code, own.status_code) == (403, 201)


def test_the_message_waits_while_the_mail_server_is_away(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    mail: MailServer,
    caplog: pytest.LogCaptureFixture,
) -> None:
    mail.failure = smtplib.SMTPDataError(451, b"try later, owner@example.test")
    send(client, user_a, picture("PNG"))
    send(client, user_a)
    assert [message.emailed_at for message in messages(db_session)] == [None, None]
    # The log names the error, never the text or an address.
    assert "SMTPDataError 451" in caplog.text
    assert TEXT not in caplog.text and "example.test" not in caplog.text

    storage, settings = get_storage(), get_settings()
    assert send_waiting(db_session, storage, settings) == (0, 0)  # the request may be sending
    later = utc_now() + timedelta(hours=1)
    assert send_waiting(db_session, storage, settings, now=later) == (0, 2)

    mail.failure = None
    assert send_waiting(db_session, storage, settings, now=later) == (2, 0)
    assert len(mail.letters) == 2 and len(attachments(mail.letters[0])) == 1
    assert send_waiting(db_session, storage, settings, now=later) == (0, 0)
    assert len(mail.letters) == 2


def test_a_missing_photo_does_not_stop_the_letter(
    client: TestClient, db_session: Session, user_a: SignedInUser, mail: MailServer
) -> None:
    mail.failure = ConnectionRefusedError()
    send(client, user_a, picture("PNG"))
    photos_on_disk()[0].unlink()
    mail.failure = None

    later = utc_now() + timedelta(hours=1)
    assert send_waiting(db_session, get_storage(), get_settings(), now=later) == (1, 0)
    assert attachments(mail.letters[0]) == []


def test_a_failure_leaves_no_photo_behind(
    make_client: Callable[[], TestClient],
    db_session: Session,
    user_a: SignedInUser,
    mail: MailServer,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # A file without its row would outlive the member's account.
    client = TestClient(make_client().app, raise_server_exceptions=False)
    replace, calls = Path.replace, 0

    def disk_full(self: Path, target: Path) -> Path:
        nonlocal calls
        calls += 1
        if calls == 2:
            raise OSError("No space left on device")
        return replace(self, target)

    monkeypatch.setattr(Path, "replace", disk_full)
    response = client.post(
        FEEDBACK,
        data={"kind": "problem", "text": TEXT},
        files=[("photos", ("a.png", picture("PNG"), "image/png"))] * 2,
        headers=user_a.headers,
    )

    assert response.status_code == 500 and calls == 2
    assert messages(db_session) == [] and mail.letters == []
    assert [path for path in get_settings().storage_dir.rglob("*") if path.is_file()] == []


def test_nobody_can_write_in_the_name_of_another(
    client: TestClient,
    db_session: Session,
    user_b: SignedInUser,
    mail: MailServer,
    factory: sessionmaker[Session],
    capsys: pytest.CaptureFixture[str],
) -> None:
    user = db_session.get_one(User, user_b.user.id)
    user.display_name = "Demo\nFrom: Someone, @user_a"
    db_session.commit()
    send(
        client,
        user_b,
        text="One\x1b[2JTwo",
        device="Firefox\r\nFrom: Someone, @user_a",
        app_version="1.0\n0000  @user_a",
    )

    facts = body(mail.letters[0]).partition("\n-- \n")[2].splitlines()
    assert [line for line in facts if line.startswith("From:")] == [
        f"From: Demo From: Someone, @user_a, @{user.username}"
    ]
    assert manage_feedback(["list"], session_factory=factory) == 0
    listed = capsys.readouterr().out
    assert "\x1b" not in listed
    assert [line for line in listed.splitlines() if line.startswith("0000")] == []


def test_sending_needs_the_settings() -> None:
    with pytest.raises(MailError):
        send_mail(get_settings(), EmailMessage())


def test_half_of_the_mail_settings_is_an_error() -> None:
    with pytest.raises(ValueError, match="FEEDBACK_EMAIL_TO") as error:
        Settings(smtp_host="smtp.example.test", smtp_password="made-up-secret")
    # Names only: the values include a secret.
    assert "SMTP_HOST" not in str(error.value).split("missing: ")[1]
    assert "made-up-secret" not in str(error.value) and "example.test" not in str(error.value)
    assert not Settings(smtp_host="", feedback_email_to="").sends_mail


def test_old_messages_are_deleted_with_their_photos(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    send(client, user_a, picture("PNG"), text="Old")
    send(client, user_a, picture("PNG"), text="New")
    old = messages(db_session)[0]
    old.created_at = utc_now() - timedelta(days=366)
    db_session.commit()

    assert purge_old(db_session, get_storage(), keep_days=365) == 1
    db_session.commit()

    assert [message.text for message in messages(db_session)] == ["New"]
    assert len(photos_on_disk()) == 1


def test_messages_go_with_the_account(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    send(client, user_a, picture("PNG"), picture("PNG"))
    send(client, user_b, picture("PNG"))
    user = db_session.get_one(User, user_a.user.id)
    user.deletion_scheduled_at = utc_now() - timedelta(seconds=1)
    db_session.commit()

    purge_due_accounts(db_session, get_storage())
    db_session.commit()

    assert [message.user_id for message in messages(db_session)] == [user_b.user.id]
    assert len(photos_on_disk()) == 1


def test_the_daily_job_cleans_up_and_sends_what_waits(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    mail: MailServer,
    factory: sessionmaker[Session],
    capsys: pytest.CaptureFixture[str],
) -> None:
    mail.failure = ConnectionRefusedError()
    send(client, user_a, text="Old")
    send(client, user_a, text="Waits")
    old, waits = messages(db_session)
    old.created_at = utc_now() - timedelta(days=366)
    waits.created_at = utc_now() - timedelta(hours=1)
    db_session.commit()

    # The deletions are done although the mail server is away, and the exit code says so.
    assert manage_users(["purge-deleted"], session_factory=factory) == 1
    assert "0 sent, 1 waiting" in capsys.readouterr().out
    assert [message.text for message in messages(db_session)] == ["Waits"]

    mail.failure = None
    assert manage_users(["purge-deleted"], session_factory=factory) == 0
    assert "1 sent, 0 waiting" in capsys.readouterr().out
    assert messages(db_session)[0].emailed_at is not None
    assert manage_users(["purge-deleted"], session_factory=factory) == 0
    assert "Feedback" not in capsys.readouterr().out


def test_reviewing_messages_from_the_command_line(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    factory: sessionmaker[Session],
    capsysbinary: pytest.CaptureFixture[bytes],
) -> None:
    first = send(client, user_a, picture("PNG"), text="One\nTwo", device="Firefox")
    second = send(client, user_a, text="Another")

    def run(*args: str) -> tuple[int, bytes, bytes]:
        code = manage_feedback(args, session_factory=factory)
        out, err = capsysbinary.readouterr()
        return code, out, err

    code, out, _ = run("list")
    assert code == 0 and b"2 message(s)." in out
    assert first[:8].encode() in out and b"    Two" in out and b"letter waits" in out
    assert b"user-a@example.test" not in out

    code, out, _ = run("photo", first[:8], "1")
    assert code == 0 and Image.open(io.BytesIO(out)).size == (800, 600)
    for wrong in (("photo", first[:8], "2"), ("photo", second, "1"), ("photo", "", "1")):
        assert run(*wrong)[0] == 1

    # One wrong number stops the whole command; a dash alone fits nothing.
    code, _, err = run("close", first, "ffffffffffff")
    assert code == 1 and b"Nothing was deleted" in err
    assert db_session.scalar(select(func.count()).select_from(FeedbackMessage)) == 2
    assert run("close", first)[0] == 0
    assert run("close", "-")[0] == 1
    assert [message.text for message in messages(db_session)] == ["Another"]
    assert photos_on_disk() == []
