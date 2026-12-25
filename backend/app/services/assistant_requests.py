"""The requests a member takes to an assistant of their choice: for a first program, and
to update a program by its results. LifeBase sends nothing itself. The request to read
receipts is in services/expenses/assistant_receipts.py.

The texts are product content written once per language, like the sample programs:
`assistant_texts/<name>.<locale>`. `format.*.md` describes the format of the answer and is
a part of both requests, so a change of the format is written down in one place.
"""

import json
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from functools import cache
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import SKIP_STATUSES, Locale, Program, User, WorkoutSession, WorkoutStatus
from app.schemas.assistant_requests import AssistantRequest, RequestResults
from app.services.program_log import run_of, scheduled_days
from app.services.programs import document_of
from app.services.workouts import plan_of

TEXTS_DIR = Path(__file__).resolve().parents[1] / "assistant_texts"
FALLBACK_LOCALE = Locale.EN
# Enough for an assistant to see how the training goes; a daily routine has no end.
MAX_WORKOUTS = 40
# A piece of JSON that is shorter stands on one line, so the request stays readable.
LINE_LENGTH = 120


@cache
def text_of_locale(name: str, locale: Locale) -> str:
    path = TEXTS_DIR / name.format(locale=locale)
    if not path.exists():
        path = TEXTS_DIR / name.format(locale=FALLBACK_LOCALE)
    return path.read_text("utf-8").strip()


def filled_text(name: str, locale: Locale, **parts: str) -> str:
    text = text_of_locale(name, locale)
    for key, part in {
        "format_rules": text_of_locale("format.{locale}.md", locale),
        **parts,
    }.items():
        text = text.replace("{{" + key + "}}", part)
    return text + "\n"


def create_request(locale: Locale) -> AssistantRequest:
    return AssistantRequest(text=filled_text("create.{locale}.md", locale))


def update_request(session: Session, user: User, program: Program, today: date) -> AssistantRequest:
    """The request to update one of the member's programs by the results since it last
    started over."""
    results = _results(session, program, today)
    return AssistantRequest(
        text=filled_text(
            "update.{locale}.md",
            user.locale,
            program_json=f"```json\n{_program_json(program)}\n```",
            results=_results_text(program, results, user.locale),
        ),
        results=RequestResults(
            workouts=len(results.workouts),
            missed=sum(results.missed.values()),
            notes=sum(1 for workout in results.workouts if workout.note),
        ),
    )


# ---- The program ----


def _program_json(program: Program) -> str:
    data = document_of(program.current).compact()
    for workout in data["workouts"]:
        for variant in workout["variants"]:
            for stage in variant["stages"]:
                # Left out in a stored document, but the rules speak about it.
                stage["required"] = stage.get("required", True)
    return json_lines(data, "")


def json_lines(value: Any, indent: str) -> str:
    """JSON with short pieces on one line: an exercise takes one or two."""
    line = json.dumps(value, ensure_ascii=False)
    if len(line) + len(indent) <= LINE_LENGTH or not isinstance(value, dict | list):
        return line
    deeper = indent + "  "
    if isinstance(value, dict):
        parts = [f"{json.dumps(key)}: {json_lines(item, deeper)}" for key, item in value.items()]
    else:
        parts = [json_lines(item, deeper) for item in value]
    inside = ",\n".join(deeper + part for part in parts)
    opening, closing = "{}" if isinstance(value, dict) else "[]"
    return f"{opening}\n{inside}\n{indent}{closing}"


# ---- The results ----


@dataclass(frozen=True)
class _Results:
    # The finished workouts to list, the newest first, and the days of all of them.
    workouts: Sequence[WorkoutSession]
    days: Sequence[date]
    counted: int
    missed: Counter[str]


def _results(session: Session, program: Program, today: date) -> _Results:
    run = run_of(program, program.current)
    rows = list(
        session.scalars(
            select(WorkoutSession)
            .options(selectinload(WorkoutSession.sets))
            .where(WorkoutSession.program_id == program.id, WorkoutSession.version_id.in_(run))
            .order_by(WorkoutSession.date.desc(), WorkoutSession.created_at.desc())
        )
    )
    first = min(version.first_day for version in program.versions if version.id in run)
    logged = {row.date for row in rows}
    missed = Counter(row.status.value for row in rows if row.status in SKIP_STATUSES)
    missed["none"] = sum(
        1 for day in scheduled_days(program, first, today - timedelta(days=1)) if day not in logged
    )
    workouts = [row for row in rows if row.status in (WorkoutStatus.DONE, WorkoutStatus.PARTIAL)]
    return _Results(
        workouts=workouts[:MAX_WORKOUTS],
        days=[row.date for row in workouts],
        counted=sum(1 for row in workouts if row.status is WorkoutStatus.DONE),
        missed=missed,
    )


def _results_text(program: Program, results: _Results, locale: Locale) -> str:
    words = json.loads(text_of_locale("results.{locale}.json", locale))
    document = document_of(program.current)

    def day(value: date) -> str:
        month = words["months"][value.month - 1]
        return str(words["date"].format(day=value.day, month=month))

    lines = [words["program"].format(name=document.name, days=len(program.current.weekdays))]
    if results.workouts:
        key = "workouts" if document.total_workouts is None else "workouts_of"
        lines[0] += " " + words[key].format(
            done=results.counted,
            total=document.total_workouts,
            first=day(results.days[-1]),
            last=day(results.days[0]),
        )
        if len(results.days) > len(results.workouts):
            lines[0] += " " + words["latest"].format(count=len(results.workouts))
        lines += ["", _row(words["header"]), _row(["---"] * len(words["header"]))]
        lines += [
            _row([day(item.date), _title(item, words), _done(item, words), item.note])
            for item in results.workouts
        ]
    else:
        lines[0] += " " + words["none"]
    reasons = [
        f"{words['reasons'][key]}: {results.missed[key]}"
        for key in words["reasons"]
        if results.missed[key]
    ]
    if reasons:
        count = sum(results.missed.values())
        lines += ["", words["missed"].format(count=count) + " " + ", ".join(reasons) + "."]
    return "\n".join(lines)


def _row(cells: Iterable[str]) -> str:
    """A row of a table; a member's own words never break it."""
    return "| " + " | ".join(" ".join(cell.replace("|", "/").split()) for cell in cells) + " |"


def _title(workout: WorkoutSession, words: dict[str, Any]) -> str:
    plan = plan_of(workout)
    if plan.short:
        return f"{plan.workout_name}, {words['short']}"
    if plan.letter_index is None:
        return plan.workout_name
    return f"{plan.workout_name} {words['letters'][plan.letter_index]}"


def _done(workout: WorkoutSession, words: dict[str, Any]) -> str:
    """How many counted sets were done, and which were not."""
    plan = plan_of(workout)
    counted = [row for row in workout.sets if row.counts]
    names = [exercise.name for stage in plan.stages for exercise in stage.exercises]
    left = Counter(names[row.exercise_index] for row in counted if not row.done)
    parts = [words["sets"].format(done=len(counted) - left.total(), total=len(counted))]
    if workout.status is WorkoutStatus.PARTIAL:
        parts.append(words["not_counted"])
    if left:
        parts.append(
            f"{words['not_done']}: " + ", ".join(f"{name} {count}" for name, count in left.items())
        )
    return ", ".join(parts)
