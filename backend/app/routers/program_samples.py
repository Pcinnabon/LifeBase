"""Sample workout programs and practices to start from, in the member's language."""

from typing import Annotated, Any

from fastapi import APIRouter, Path

from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.programs import (
    AnyDefinition,
    PracticeDefinition,
    ProgramDefinition,
    ProgramSampleSummary,
)
from app.services.program_samples import load_samples

router = APIRouter(prefix="/program-samples", tags=["workouts"])

NOT_FOUND: dict[int | str, dict[str, Any]] = {
    404: {"model": ErrorResponse, "description": "No such sample (code: program_sample_not_found)"}
}


@router.get("", response_model=list[ProgramSampleSummary], operation_id="list_program_samples")
def list_samples(user: CurrentUser) -> list[ProgramSampleSummary]:
    """The sample programs and practices, in the member's language. A short list, not
    paginated."""
    return [
        ProgramSampleSummary.of(sample.code, sample.in_language(user.locale))
        for sample in load_samples().values()
    ]


@router.get(
    "/{code}",
    response_model=AnyDefinition,
    operation_id="get_program_sample",
    responses=NOT_FOUND,
)
def get_sample(
    code: Annotated[str, Path(max_length=100)], user: CurrentUser
) -> ProgramDefinition | PracticeDefinition:
    """A sample program or practice in the member's language, ready to start with
    `POST /programs`."""
    sample = load_samples().get(code)
    if sample is None:
        raise ApiError(404, ErrorCode.PROGRAM_SAMPLE_NOT_FOUND)
    return sample.in_language(user.locale)
