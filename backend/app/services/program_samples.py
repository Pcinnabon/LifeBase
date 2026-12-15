"""Sample workout programs and practices that ship with LifeBase, in every interface
language.

Each sample is one program written once per language: `program_samples/<code>.<locale>.json`
(the same program, only the text differs; a test checks it). A member sees a sample in
their own language, falling back to English. Samples are product content, like
translations, so they live next to the code and are part of the backend image.
"""

import json
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from pydantic import TypeAdapter

from app.models import Locale
from app.schemas.programs import AnyDefinition, PracticeDefinition, ProgramDefinition

SAMPLES_DIR = Path(__file__).resolve().parents[1] / "program_samples"
FALLBACK_LOCALE = Locale.EN
Document = ProgramDefinition | PracticeDefinition
_DOCUMENT: TypeAdapter[Document] = TypeAdapter(AnyDefinition)


@dataclass(frozen=True)
class Sample:
    code: str
    translations: dict[Locale, Document]

    def in_language(self, locale: Locale) -> Document:
        return self.translations.get(locale) or self.translations[FALLBACK_LOCALE]


@cache
def load_samples(directory: Path = SAMPLES_DIR) -> dict[str, Sample]:
    """All samples by code, in the order of their codes. Read once per process."""
    found: dict[str, dict[Locale, Document]] = {}
    for path in sorted(directory.glob("*.json")):
        code, _, locale = path.stem.rpartition(".")
        definition = _DOCUMENT.validate_python(json.loads(path.read_text("utf-8")))
        found.setdefault(code, {})[Locale(locale)] = definition
    return {
        code: Sample(code=code, translations=translations)
        for code, translations in found.items()
        if FALLBACK_LOCALE in translations
    }
