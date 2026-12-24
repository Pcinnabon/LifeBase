"""Sample workout programs to start from, in the member's language."""

from fastapi import APIRouter

from app.core.security import CurrentUser
from app.schemas.programs import ProgramSampleSummary
from app.services.program_samples import load_samples

router = APIRouter(prefix="/program-samples", tags=["workouts"])


@router.get("", response_model=list[ProgramSampleSummary], operation_id="list_program_samples")
def list_samples(user: CurrentUser) -> list[ProgramSampleSummary]:
    """The sample programs, in the member's language, ready to start with
    `POST /programs`. A short list, not paginated."""
    documents = {code: item.in_language(user.locale) for code, item in load_samples().items()}
    return [
        ProgramSampleSummary(
            code=code,
            document=document,
            name=document.name,
            description=document.description,
        )
        for code, document in documents.items()
    ]
