"""The request a member takes to an assistant of their choice."""

from pydantic import BaseModel, Field


class RequestResults(BaseModel):
    """What the request says about the member's training, to be shown before it is copied."""

    workouts: int = Field(description="Finished workouts listed in it.")
    missed: int = Field(description="Missed days, counted by reason.")
    notes: int = Field(description="Workouts with a note.")


class AssistantRequest(BaseModel):
    """A text for any assistant: it asks the member questions and sends a program as JSON
    (`POST /programs/check` reads the answer). Never holds the member's name or email."""

    text: str
    results: RequestResults | None = Field(
        default=None, description="Null in the request for a first program."
    )
