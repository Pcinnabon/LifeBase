"""Sample workout programs to start from, in the member's language."""

from typing import Annotated, Any

from fastapi import APIRouter, Path

from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.former_programs import AnyDefinition, PracticeDefinition, ProgramDefinition
from app.schemas.program_document import ProgramDocument
from app.schemas.programs import ProgramSampleSummary
from app.services.old_pages import kind_of, old_definition
from app.services.program_samples import load_samples

router = APIRouter(prefix="/program-samples", tags=["workouts"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No such sample (code: program_sample_not_found)"}
}


@router.get("", response_model=list[ProgramSampleSummary], operation_id="list_program_samples")
def list_samples(user: CurrentUser) -> list[ProgramSampleSummary]:
    """The sample programs, in the member's language, ready to start with
    `POST /programs`. A short list, not paginated."""
    return [
        _summary(sample.code, sample.in_language(user.locale)) for sample in load_samples().values()
    ]


def _summary(code: str, document: ProgramDocument) -> ProgramSampleSummary:
    old = _old(document)
    program = old if isinstance(old, ProgramDefinition) else None
    return ProgramSampleSummary(
        code=code,
        document=document,
        kind=kind_of(document),
        name=document.name,
        description=document.description,
        workouts_per_week=program and program.workouts_per_week,
        weeks=program and program.phases[0].weeks,
    )


def _old(document: ProgramDocument) -> ProgramDefinition | PracticeDefinition:
    return old_definition(document, list(range(1, (document.days_per_week or 7) + 1)))


@router.get(
    "/{code}",
    response_model=AnyDefinition,
    operation_id="get_program_sample",
    responses=NOT_FOUND,
)
def get_sample(
    code: Annotated[str, Path(max_length=100)], user: CurrentUser
) -> ProgramDefinition | PracticeDefinition:
    """Old pages only: a sample in format 1. The list holds the whole documents."""
    sample = load_samples().get(code)
    if sample is None:
        raise ApiError(404, ErrorCode.PROGRAM_SAMPLE_NOT_FOUND)
    return _old(sample.in_language(user.locale))
