"""The requests a member takes to an assistant: personal, without a name or an email.
Made-up data."""

import json
import re
import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.models import Locale
from app.services import assistant_requests
from app.services.assistant_requests import TEXTS_DIR, create_request
from tests.conftest import SignedInUser
from tests.training import (
    PROGRAMS,
    SESSIONS,
    change,
    counted,
    document,
    finish,
    live_in_zone,
    local_today,
    log_past,
    mark,
    program_of,
    routine,
    start,
    tick,
)

CREATE = f"{PROGRAMS}/assistant-request"
TEXT_NAMES = ("create.{}.md", "format.{}.md", "update.{}.md", "results.{}.json")


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def request_for(client: TestClient, user: SignedInUser, program_id: str) -> dict[str, Any]:
    response = client.get(f"{PROGRAMS}/{program_id}/assistant-request", headers=user.headers)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    return data


def program_in(text: str) -> dict[str, Any]:
    """The last program in the text: the member's own, after the example."""
    data: dict[str, Any] = json.loads(re.findall(r"```json\n(.*?)\n```", text, re.DOTALL)[-1])
    return data


def results_in(text: str) -> str:
    return text[text.rindex("# My results") :]


@pytest.mark.parametrize("name", TEXT_NAMES)
def test_every_text_exists_in_every_language(name: str) -> None:
    for locale in Locale:
        assert (TEXTS_DIR / name.format(locale.value)).is_file()


def test_results_phrases_are_the_same_set_in_every_language() -> None:
    english, *others = [
        json.loads((TEXTS_DIR / f"results.{locale.value}.json").read_text("utf-8"))
        for locale in (Locale.EN, Locale.RU)
    ]
    for other in others:
        assert list(other) == list(english)
        assert list(other["reasons"]) == list(english["reasons"])
        for key in ("months", "header", "letters"):
            assert len(other[key]) == len(english[key])


@pytest.mark.parametrize("locale", list(Locale))
def test_the_example_in_the_rules_is_a_valid_program(
    client: TestClient, user_a: SignedInUser, locale: Locale
) -> None:
    text = create_request(locale).text
    assert "{{" not in text

    response = client.post(f"{PROGRAMS}/check", json={"text": text}, headers=user_a.headers)

    data = response.json()
    assert (data["problem"], data["mistakes"], data["unknown_fields"]) == (None, [], [])
    assert data["document"]["total_workouts"] == 12
    # An assistant copies the example, so it has what the rules ask for: a short
    # description (`hint`) and a full one for every exercise.
    exercises = [
        exercise
        for workout in data["document"]["workouts"]
        for variant in workout["variants"]
        for stage in variant["stages"]
        for exercise in stage["exercises"]
    ]
    assert exercises
    for exercise in exercises:
        assert exercise["hint"] and exercise["description"]


def test_a_language_without_its_own_text_falls_back_to_english(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Any
) -> None:
    for name in ("create.en.md", "format.en.md"):
        (tmp_path / name).write_text((TEXTS_DIR / name).read_text("utf-8"), "utf-8")
    english = create_request(Locale.EN)
    monkeypatch.setattr(assistant_requests, "TEXTS_DIR", tmp_path)
    assistant_requests.text_of_locale.cache_clear()
    try:
        assert create_request(Locale.RU) == english
    finally:
        assistant_requests.text_of_locale.cache_clear()


def test_the_request_for_a_first_program(client: TestClient, user_a: SignedInUser) -> None:
    english = client.get(CREATE, headers=user_a.headers).json()
    assert english["results"] is None
    assert english["text"].startswith("You are a trainer.")

    client.patch("/api/v1/auth/me", json={"locale": "ru"}, headers=user_a.headers)
    russian = client.get(CREATE, headers=user_a.headers).json()
    assert russian["text"] == create_request(Locale.RU).text
    assert russian["text"] != english["text"]


def test_the_request_to_update_a_program(client: TestClient, user_a: SignedInUser) -> None:
    today = local_today()
    program = program_of(client, user_a, days_ago=5)
    # Done in full, then a day the member could not, a day with no reason, a day they did
    # not want to; yesterday has no workout either. Today: one set of four and a note.
    log_past(client, user_a, program["id"], today - timedelta(days=5))
    mark(client, user_a, today - timedelta(days=4), today - timedelta(days=4), "skipped_unable")
    mark(client, user_a, today - timedelta(days=2), today - timedelta(days=2), "skipped_unwilling")
    workout = tick(client, user_a, start(client, user_a, program["id"]), 1)
    client.patch(
        f"{SESSIONS}/{workout['id']}",
        json={"note": "Knees | ached\nafter a run"},
        headers=user_a.headers,
    )
    finish(client, user_a, workout["id"])

    data = request_for(client, user_a, program["id"])

    assert data["results"] == {"workouts": 2, "missed": 4, "notes": 1}
    assert "{{" not in data["text"]
    # The program can be read back, and says of every stage whether it counts.
    sent = program_in(data["text"])
    stages = sent["workouts"][0]["variants"][0]["stages"]
    assert [stage["required"] for stage in stages] == [False, True]
    assert (sent["name"], sent["total_workouts"]) == ("Demo program", 12)

    results = results_in(data["text"])
    assert 'Program "Demo program". Days a week as planned: 7.' in results
    assert "Workouts that counted: 1 of 12, from " in results
    table = [line for line in results.splitlines() if line.startswith("|")]
    assert table[0] == "| Date | Workout | Sets done | Note |"
    # The newest first. A note never breaks the table.
    assert table[2].startswith(f"| {today:%B} {today.day} | Lower | 1 of 4, didn't count, ")
    assert table[2].endswith("not done: Squats 3 | Knees / ached after a run |")
    assert table[3].endswith("| Upper A | 4 of 4 |  |")
    assert len(table) == 4
    assert "Missed days: 4. I couldn't: 1, didn't feel like it: 1, no reason: 2." in results


def test_a_request_never_names_the_member(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a)
    workout = start(client, user_a, program["id"])
    tick(client, user_a, workout, 2)
    finish(client, user_a, workout["id"])
    me = client.get("/api/v1/auth/me", headers=user_a.headers).json()

    text = request_for(client, user_a, program["id"])["text"]

    assert me["email"]
    for value in (me["email"], me["username"], me.get("display_name"), me["id"]):
        assert not value or value not in text
    # Nor any other id: of the program, its version or the workouts in the results.
    assert not re.search(r"[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}", text)


def test_a_request_without_workouts(client: TestClient, user_a: SignedInUser) -> None:
    program = program_of(client, user_a, routine())

    data = request_for(client, user_a, program["id"])

    assert data["results"] == {"workouts": 0, "missed": 0, "notes": 0}
    results = results_in(data["text"])
    assert "No workouts yet." in results
    assert "|" not in results
    assert "Missed" not in results


def test_a_short_version_and_a_program_without_an_end(
    client: TestClient, user_a: SignedInUser
) -> None:
    program = program_of(client, user_a, routine())
    workout = start(client, user_a, program["id"], variant_index=1)
    tick(client, user_a, workout, len(counted(workout)))
    finish(client, user_a, workout["id"])

    results = results_in(request_for(client, user_a, program["id"])["text"])

    assert "Workouts that counted: 1, from " in results
    assert "| Morning routine, short version | 3 of 3 |  |" in results


def test_the_results_start_with_the_program_and_have_a_limit(
    client: TestClient, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    today = local_today()
    program = program_of(client, user_a, routine(), days_ago=3)
    for ago in (3, 2, 1):
        log_past(client, user_a, program["id"], today - timedelta(days=ago))
    monkeypatch.setattr(assistant_requests, "MAX_WORKOUTS", 2)

    data = request_for(client, user_a, program["id"])

    assert data["results"]["workouts"] == 2
    results = results_in(data["text"])
    first = today - timedelta(days=3)
    assert f"Workouts that counted: 3, from {first:%B} {first.day} to " in results
    assert "The latest 2 are listed." in results

    # A new program begins a new count: the old results are not about it.
    status, _ = change(
        client, user_a, program["id"], document=document("New program"), starts_over=True
    )
    assert status == 200
    data = request_for(client, user_a, program["id"])
    assert data["results"] == {"workouts": 0, "missed": 0, "notes": 0}
    assert program_in(data["text"])["name"] == "New program"


def test_requests_are_personal(
    client: TestClient, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    program = program_of(client, user_a)
    live_in_zone(client, user_b)

    for program_id in (program["id"], str(uuid.uuid4())):
        response = client.get(f"{PROGRAMS}/{program_id}/assistant-request", headers=user_b.headers)
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "program_not_found"
    assert client.get(CREATE).status_code == 401
    assert client.get(f"{PROGRAMS}/{program['id']}/assistant-request").status_code == 401
