"""The sample programs that ship with LifeBase and the example in docs/program-format.md
are valid files, so a member or an AI assistant can start from them."""

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.models import Locale
from app.schemas.program_document import ProgramDocument
from app.services.program_samples import SAMPLES_DIR, load_samples
from tests.conftest import SignedInUser

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = sorted(SAMPLES_DIR.glob("*.json"))
FORMAT_DOC = ROOT / "docs" / "program-format.md"
CODES = sorted({path.name.split(".")[0] for path in SAMPLES})
SAMPLES_URL = "/api/v1/program-samples"


def _load(name: str) -> dict[str, Any]:
    value: dict[str, Any] = json.loads((SAMPLES_DIR / name).read_text(encoding="utf-8"))
    return value


def _numbers_only(value: Any) -> Any:
    """The program without its text: what the language versions must share."""
    if isinstance(value, dict):
        return {key: _numbers_only(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_numbers_only(item) for item in value]
    return None if isinstance(value, str) else value


def test_there_are_samples_in_both_languages() -> None:
    assert CODES == ["evening-stretching", "full-body-home", "morning-exercises"]
    assert [path.name for path in SAMPLES] == [
        f"{code}.{locale}.json" for code in CODES for locale in ("en", "ru")
    ]


@pytest.mark.parametrize("path", SAMPLES, ids=lambda path: path.name)
def test_samples_are_stored_as_programs_are(path: Path) -> None:
    data = _load(path.name)

    assert ProgramDocument.model_validate(data).compact() == data


@pytest.mark.parametrize("code", CODES)
def test_language_versions_are_the_same_program(code: str) -> None:
    english = _load(f"{code}.en.json")
    russian = _load(f"{code}.ru.json")

    assert _numbers_only(english) == _numbers_only(russian)
    assert english["name"] != russian["name"]


def test_the_format_example_is_a_valid_program() -> None:
    text = FORMAT_DOC.read_text(encoding="utf-8")
    example = re.search(r"```json\n(.*?)\n```", text, re.DOTALL)
    assert example is not None, "docs/program-format.md has no JSON example"

    ProgramDocument.model_validate(json.loads(example.group(1)))


def test_a_sample_in_the_members_language_starts_as_it_is(
    make_client: Callable[[], TestClient], user_a: SignedInUser
) -> None:
    client = make_client()

    def listed() -> dict[str, Any]:
        samples = client.get(SAMPLES_URL, headers=user_a.headers).json()
        assert [sample["code"] for sample in samples] == CODES
        value: dict[str, Any] = samples[1]
        return value

    assert listed()["document"]["name"] == _load("full-body-home.en.json")["name"]
    client.patch("/api/v1/auth/me", json={"locale": "ru"}, headers=user_a.headers)
    sample = listed()["document"]
    assert sample["name"] == _load("full-body-home.ru.json")["name"]

    body = {"document": sample, "weekdays": [1, 3, 5]}
    response = client.post("/api/v1/programs", json=body, headers=user_a.headers)

    assert response.status_code == 201
    assert response.json()["document"] == sample


def test_samples_need_sign_in(make_client: Callable[[], TestClient]) -> None:
    assert make_client().get(SAMPLES_URL).status_code == 401


def test_a_language_without_its_own_version_falls_back_to_english(tmp_path: Path) -> None:
    for name, source in [("solo.en", "full-body-home.en"), ("no-english.ru", "full-body-home.ru")]:
        (tmp_path / f"{name}.json").write_text(
            json.dumps(_load(f"{source}.json")), encoding="utf-8"
        )

    samples = load_samples(tmp_path)

    # A sample needs its English version; any other language falls back to it.
    assert list(samples) == ["solo"]
    solo = samples["solo"].in_language(Locale.RU)
    assert solo.name == _load("full-body-home.en.json")["name"]
