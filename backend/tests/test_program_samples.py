"""The sample programs in seed/ and the example in docs/program-format.md are valid
program files, so a member or an AI assistant can start from them."""

import json
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.schemas.programs import ProgramDefinition
from tests.conftest import SignedInUser

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = sorted((ROOT / "seed" / "programs").glob("*.json"))
FORMAT_DOC = ROOT / "docs" / "program-format.md"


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
    assert [path.name for path in SAMPLES] == ["full-body-home.en.json", "full-body-home.ru.json"]


@pytest.mark.parametrize("path", SAMPLES, ids=lambda path: path.name)
def test_samples_are_valid_programs(path: Path) -> None:
    ProgramDefinition.model_validate(_load(path))


def test_language_versions_are_the_same_program() -> None:
    english, russian = (_load(path) for path in SAMPLES)

    assert _numbers_only(english) == _numbers_only(russian)
    assert english["name"] != russian["name"]


def test_the_format_example_is_a_valid_program() -> None:
    text = FORMAT_DOC.read_text(encoding="utf-8")
    example = re.search(r"```json\n(.*?)\n```", text, re.DOTALL)
    assert example is not None, "docs/program-format.md has no JSON example"

    ProgramDefinition.model_validate(json.loads(example.group(1)))


def test_a_sample_starts_through_the_api(
    make_client: Callable[[], TestClient], user_a: SignedInUser
) -> None:
    client = make_client()
    body = {"definition": _load(SAMPLES[1]), "weekdays": [1, 3, 5]}

    response = client.post("/api/v1/programs", json=body, headers=user_a.headers)

    assert response.status_code == 201
    assert response.json()["definition"]["name"] == _load(SAMPLES[1])["name"]
