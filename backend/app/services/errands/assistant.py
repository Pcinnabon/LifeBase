"""Errands from an assistant of the member's choice. The section gives a request, the member
takes it there with their own words ("take mum to the doctor on Saturday at 10") and brings
the answer back as JSON. LifeBase sends nothing itself.

The member looks every errand through before anything is stored, so what cannot be read is
left empty and named, never guessed.
"""

import re
import uuid
from collections import Counter
from collections.abc import Sequence
from datetime import date
from typing import Any

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.models import ErrandImportance, User
from app.models.errand import (
    ERRAND_NOTES_MAX_LENGTH,
    ERRAND_STEP_MAX_LENGTH,
    ERRAND_TITLE_MAX_LENGTH,
)
from app.schemas.errands import (
    MAX_ANSWER_ERRANDS,
    MAX_LABELS_ON_ERRAND,
    MAX_STEPS,
    ErrandCreate,
    ErrandDraft,
    ErrandProblem,
    ErrandRepeat,
    ErrandsCheck,
    ErrandsProblem,
    length_of,
)
from app.services.assistant_requests import filled_text
from app.services.errands.labels import all_labels
from app.services.friends import list_people
from app.services.json_answers import UnreadableError, read_all
from app.services.local_dates import user_today

_TRIMMED = " \t\r\n"


def errands_request(session: Session, user: User) -> str:
    """The request holds the member's day and the names they use, and nothing about their
    errands."""
    today = user_today(user)
    labels = ", ".join(f"`{_one_line(label.name)}`" for label in all_labels(session, user))
    people = ", ".join(f"`{_one_line(name)}`" for name in _people(session, user))
    return filled_text(
        "errands.{locale}.md",
        user.locale,
        today=f"{today.isoformat()} ({today.isoweekday()}/7)",
        labels=labels or "-",
        people=people or "-",
    )


def _people(session: Session, user: User) -> dict[str, uuid.UUID]:
    """The member's friends by name; two with one name go by their nicknames."""
    friends = list_people(session, user.id).friends
    names = Counter(one.display_name.casefold() for one in friends)
    return {
        one.display_name if names[one.display_name.casefold()] == 1 else one.username: one.id
        for one in friends
    }


def _one_line(text: str) -> str:
    return " ".join(text.replace("`", "'").split())


# ---- The answer ----


def read_errands(session: Session, user: User, text: str) -> ErrandsCheck:
    try:
        values = read_all(text, "title")
    except UnreadableError as error:
        return _none(error.problem, error.near, error.line)
    found, is_empty = _errands_in(values)
    if not found:
        return _none("empty" if is_empty else "foreign")
    if len(found) > MAX_ANSWER_ERRANDS:
        return _none("too_many")
    labels = {label.name.casefold(): label.id for label in all_labels(session, user)}
    people = {name.casefold(): one for name, one in _people(session, user).items()}
    return ErrandsCheck(errands=[_draft(one, labels, people) for one in found], problem=None)


def _none(code: str, near: str | None = None, line: int | None = None) -> ErrandsCheck:
    return ErrandsCheck(errands=[], problem=ErrandsProblem(code=code, near=near, line=line))


def _errands_in(values: Sequence[Any]) -> tuple[list[dict[str, Any]], bool]:
    """The errands of every piece of the answer: a document, a list, or one errand."""
    found: list[dict[str, Any]] = []
    is_empty = False
    for value in values:
        listed = value.get("errands") if isinstance(value, dict) else value
        if isinstance(listed, list):
            is_empty = is_empty or (isinstance(value, dict) and not listed)
            found += [one for one in listed if _is_errand(one)]
        elif _is_errand(value):
            found.append(value)
    return found, is_empty


def _is_errand(value: Any) -> bool:
    return isinstance(value, dict) and bool(_text(value.get("title"), ERRAND_TITLE_MAX_LENGTH))


def _draft(
    raw: dict[str, Any],
    labels: dict[str, uuid.UUID],
    people: dict[str, uuid.UUID],
) -> ErrandDraft:
    problems: list[ErrandProblem] = []

    def noted[T](value: T | None, name: str, problem: ErrandProblem) -> T | None:
        if value is None and raw.get(name) not in (None, "", {}):
            problems.append(problem)
        return value

    day = noted(_day(raw.get("date")), "date", ErrandProblem.DATE)
    repeat = noted(_repeat(raw.get("repeat")), "repeat", ErrandProblem.REPEAT)
    clock = noted(_clock(raw.get("time")), "time", ErrandProblem.TIME)
    has_day = day is not None or repeat is not None
    if clock is not None and not has_day:
        # "At ten", but which day?
        clock = None
        problems.append(ErrandProblem.DATE)
    deadline = raw.get("deadline") is True and has_day
    end = noted(_clock(raw.get("end")), "end", ErrandProblem.TIME)
    if clock is None or deadline or (end is not None and length_of(clock, end) <= 0):
        end = None
    person_id = _person(raw.get("person"), people, problems)
    names = [_text(one, 100) for one in _list(raw.get("labels"))]
    known = [labels[name.casefold()] for name in names if name and name.casefold() in labels]
    unknown = [name for name in names if name and name.casefold() not in labels]
    steps = [_text(one, ERRAND_STEP_MAX_LENGTH) for one in _list(raw.get("steps"))]
    importance = str(raw.get("importance")).strip().lower()
    return ErrandDraft(
        errand=ErrandCreate(
            title=_text(raw.get("title"), ERRAND_TITLE_MAX_LENGTH) or "",
            notes=_text(raw.get("notes"), ERRAND_NOTES_MAX_LENGTH, lines=True) or "",
            importance=ErrandImportance(importance)
            if importance in set(ErrandImportance)
            else ErrandImportance.NORMAL,
            date=day,
            time=clock,
            end=end,
            busy=raw.get("busy") is True and end is not None,
            deadline=deadline,
            person_id=person_id,
            label_ids=list(dict.fromkeys(known))[:MAX_LABELS_ON_ERRAND],
            steps=[step for step in steps if step][:MAX_STEPS],
            repeat=repeat,
        ),
        problems=list(dict.fromkeys(problems)),
        unknown_labels=unknown[:MAX_LABELS_ON_ERRAND],
    )


def _person(
    value: Any, people: dict[str, uuid.UUID], problems: list[ErrandProblem]
) -> uuid.UUID | None:
    name = _text(value, 100)
    if name is None:
        return None
    found = people.get(name.removeprefix("@").casefold())
    if found is None:
        problems.append(ErrandProblem.PERSON)
    return found


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _text(value: Any, length: int, *, lines: bool = False) -> str | None:
    if isinstance(value, bool) or not isinstance(value, str | int):
        return None
    # Half of a character that a cut escape leaves cannot be stored.
    text = str(value).encode("utf-8", "ignore").decode("utf-8").replace("\0", "")
    text = text if lines else " ".join(text.split())
    return text.strip(_TRIMMED)[:length].strip(_TRIMMED) or None


def _day(value: Any) -> date | None:
    if not isinstance(value, str):
        return None
    if found := re.match(r"\s*(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)", value):
        year, month, day = found.groups()
    elif found := re.match(r"\s*(\d{1,2})[./](\d{1,2})[./](\d{4})(?!\d)", value):
        day, month, year = found.groups()
    else:
        return None
    try:
        return date(int(year), int(month), int(day))
    except ValueError:
        return None


def _clock(value: Any) -> str | None:
    found = re.match(r"\s*([01]?\d|2[0-3]):([0-5]\d)", value) if isinstance(value, str) else None
    return f"{int(found[1]):02}:{found[2]}" if found else None


def _repeat(value: Any) -> ErrandRepeat | None:
    if not isinstance(value, dict):
        return None
    known = {
        name: one
        for name, one in value.items()
        if name in ErrandRepeat.model_fields and one is not None
    }
    try:
        return ErrandRepeat.model_validate(known)
    except ValidationError:
        return None
