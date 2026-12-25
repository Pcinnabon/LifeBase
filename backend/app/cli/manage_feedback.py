"""Review the members' feedback from the command line: read it and close what is settled.

Run from the repository root (see scripts/manage_feedback.py):
    python scripts/manage_feedback.py --help
Closing deletes the message and its photos; the letter in the mailbox stays.
"""

import argparse
import sys
from collections.abc import Callable, Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_session_factory
from app.core.storage import FileStorage, get_storage
from app.models import FeedbackMessage, User
from app.services.feedback import photo_keys, remove


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="manage_feedback", description="Read and close the members' feedback."
    )
    commands = parser.add_subparsers(dest="command", required=True, metavar="COMMAND")
    commands.add_parser("list", help="every message with its text, oldest first")
    photo = commands.add_parser("photo", help="write one photo to the standard output")
    photo.add_argument("number", help="the message's number, or its beginning")
    photo.add_argument("index", type=int, help="which photo: 1, 2 or 3")
    close = commands.add_parser("close", help="delete settled messages with their photos")
    close.add_argument("numbers", nargs="+", metavar="number")
    return parser


def _find(session: Session, number: str) -> FeedbackMessage | None:
    """The message whose ID starts like this, if there is exactly one."""
    start = number.lower().replace("-", "")
    if not start:
        return None
    found = [
        message
        for message in session.scalars(select(FeedbackMessage))
        if message.id.hex.startswith(start)
    ]
    return found[0] if len(found) == 1 else None


def _visible(text: str) -> str:
    """Without control characters: a message cannot steer the terminal that shows it."""
    return "".join(
        letter if letter.isprintable() else "\N{REPLACEMENT CHARACTER}" for letter in text
    )


def _list(session: Session) -> None:
    rows = session.execute(
        select(FeedbackMessage, User)
        .join(User, User.id == FeedbackMessage.user_id)
        .order_by(FeedbackMessage.created_at)
    ).all()
    for message, author in rows:
        state = "sent" if message.emailed_at else "letter waits"
        print(
            f"{message.id.hex[:8]}  {message.created_at:%Y-%m-%d %H:%M} UTC  {message.kind}  "
            f"@{author.username}  photos: {message.photo_count}  {state}"
        )
        print(f"    app {_visible(message.app_version or '-')}; {_visible(message.device or '-')}")
        for line in message.text.splitlines():
            print(f"    {_visible(line)}")
        print()
    print(f"{len(rows)} message(s).")


def _photo(session: Session, storage: FileStorage, number: str, index: int) -> bytes | None:
    message = _find(session, number)
    if message is None or not 1 <= index <= message.photo_count:
        return None
    return storage.load(photo_keys(message)[index - 1])


def main(
    argv: Sequence[str] | None = None,
    session_factory: Callable[[], Session] | None = None,
) -> int:
    args = _build_parser().parse_args(argv)
    make_session = session_factory or get_session_factory()
    with make_session() as session:
        match args.command:
            case "list":
                _list(session)
            case "photo":
                picture = _photo(session, get_storage(), args.number, args.index)
                if picture is None:
                    print("Error: no such photo.", file=sys.stderr)
                    return 1
                sys.stdout.buffer.write(picture)
            case "close":
                messages = [_find(session, number) for number in args.numbers]
                found = {message.id: message for message in messages if message is not None}
                if len(found) < len(args.numbers):
                    print(
                        "Error: a number fits no message, or several. Nothing was deleted.",
                        file=sys.stderr,
                    )
                    return 1
                for message in found.values():
                    remove(session, get_storage(), message)
                session.commit()
                print(f"Closed {len(found)} message(s).")
    return 0
