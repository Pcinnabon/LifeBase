"""The sample programs and practices that ship with LifeBase and the examples in
docs/program-format.md and docs/practice-format.md are valid files, so a member or an AI
assistant can start from them."""

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

from app.models import Locale
from app.schemas.programs import AnyDefinition, PracticeDefinition, ProgramDefinition
from app.services.program_samples import SAMPLES_DIR, load_samples
from tests.conftest import SignedInUser

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = sorted(SAMPLES_DIR.glob("*.json"))
FORMAT_DOC = ROOT / "docs" / "program-format.md"
PRACTICE_FORMAT_DOC = ROOT / "docs" / "practice-format.md"
PROGRAM_SAMPLE = SAMPLES_DIR / "full-body-home.en.json"
PROGRAM_SAMPLE_RU = SAMPLES_DIR / "full-body-home.ru.json"
CODES = sorted({path.name.split(".")[0] for path in SAMPLES})


def _load(path: Path) -> dict[str, Any]:
    value: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return value


def _numbers_only(value: Any) -> Any:
    """The program without its text: what the language versions must share."""
    if isinstance(value, dict):
        return {key: _numbers_only(item) for key, item in value.items() if key != "format"}
    if isinstance(value, list):
        return [_numbers_only(item) for item in value]
    return None if isinstance(value, str) else value


def test_there_are_samples_in_both_languages() -> None:
    assert CODES == ["evening-stretching", "full-body-home", "morning-exercises"]
    assert [path.name for path in SAMPLES] == [
        f"{code}.{locale}.json" for code in CODES for locale in ("en", "ru")
    ]


@pytest.mark.parametrize("path", SAMPLES, ids=lambda path: path.name)
def test_samples_are_valid_documents(path: Path) -> None:
    TypeAdapter(AnyDefinition).validate_python(_load(path))


@pytest.mark.parametrize("code", CODES)
def test_language_versions_are_the_same_document(code: str) -> None:
    english = _load(SAMPLES_DIR / f"{code}.en.json")
    russian = _load(SAMPLES_DIR / f"{code}.ru.json")

    assert _numbers_only(english) == _numbers_only(russian)
    assert english["name"] != russian["name"]


def test_the_format_example_is_a_valid_program() -> None:
    text = FORMAT_DOC.read_text(encoding="utf-8")
    example = re.search(r"```json\n(.*?)\n```", text, re.DOTALL)
    assert example is not None, "docs/program-format.md has no JSON example"

    ProgramDefinition.model_validate(json.loads(example.group(1)))


def test_the_practice_format_example_is_a_valid_practice() -> None:
    text = PRACTICE_FORMAT_DOC.read_text(encoding="utf-8")
    example = re.search(r"```json\n(.*?)\n```", text, re.DOTALL)
    assert example is not None, "docs/practice-format.md has no JSON example"

    PracticeDefinition.model_validate(json.loads(example.group(1)))


def test_samples_are_listed_in_the_members_language(
    make_client: Callable[[], TestClient], user_a: SignedInUser
) -> None:
    client = make_client()
    english = _load(PROGRAM_SAMPLE)

    listed = client.get("/api/v1/program-samples", headers=user_a.headers).json()

    assert [(sample["code"], sample["kind"]) for sample in listed] == [
        ("evening-stretching", "practice"),
        ("full-body-home", "program"),
        ("morning-exercises", "practice"),
    ]
    assert listed[1] == {
        "code": "full-body-home",
        "kind": "program",
        "name": english["name"],
        "description": english["description"],
        "workouts_per_week": 3,
        "weeks": 8,
    }
    practice = _load(SAMPLES_DIR / "morning-exercises.en.json")
    assert listed[2] == {
        "code": "morning-exercises",
        "kind": "practice",
        "name": practice["name"],
        "description": practice["description"],
        "workouts_per_week": None,
        "weeks": None,
    }
    client.patch("/api/v1/auth/me", json={"locale": "ru"}, headers=user_a.headers)
    russian = client.get("/api/v1/program-samples", headers=user_a.headers).json()
    assert russian[1]["name"] == _load(PROGRAM_SAMPLE_RU)["name"]


def test_a_sample_starts_through_the_api(
    make_client: Callable[[], TestClient], user_a: SignedInUser
) -> None:
    client = make_client()
    client.patch("/api/v1/auth/me", json={"locale": "ru"}, headers=user_a.headers)
    sample = client.get("/api/v1/program-samples/full-body-home", headers=user_a.headers)
    assert sample.json()["name"] == _load(PROGRAM_SAMPLE_RU)["name"]

    body = {"definition": sample.json(), "weekdays": [1, 3, 5]}
    response = client.post("/api/v1/programs", json=body, headers=user_a.headers)

    assert response.status_code == 201
    assert response.json()["definition"] == sample.json()


def test_an_unknown_sample(make_client: Callable[[], TestClient], user_a: SignedInUser) -> None:
    response = make_client().get("/api/v1/program-samples/nothing", headers=user_a.headers)

    assert (response.status_code, response.json()) == (
        404,
        {"error": {"code": "program_sample_not_found"}},
    )


def test_a_language_without_its_own_version_falls_back_to_english(tmp_path: Path) -> None:
    (tmp_path / "solo.en.json").write_text(json.dumps(_load(PROGRAM_SAMPLE)), encoding="utf-8")
    (tmp_path / "no-english.ru.json").write_text(
        json.dumps(_load(PROGRAM_SAMPLE_RU)), encoding="utf-8"
    )

    samples = load_samples(tmp_path)

    # A sample needs its English version; any other language falls back to it.
    assert list(samples) == ["solo"]
    assert samples["solo"].in_language(Locale.RU).name == _load(PROGRAM_SAMPLE)["name"]
