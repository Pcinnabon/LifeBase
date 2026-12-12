"""Body weight through the API."""

from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from app.schemas.pagination import PageInfo

WeightKg = Annotated[
    float,
    Field(ge=20, le=500, description="Kilograms, rounded to 0.01."),
    AfterValidator(lambda value: round(value, 2)),
]


class BodyWeightPut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    weight_kg: WeightKg


class BodyWeightResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    date: date
    weight_kg: float


class BodyWeightPage(PageInfo):
    items: list[BodyWeightResponse]
