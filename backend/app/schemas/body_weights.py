"""Body weight through the API."""

from datetime import date
from enum import StrEnum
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
    moved_from: date | None = Field(
        default=None,
        description="When the day of a record is corrected: the day it stood on before. "
        "That record goes in the same change.",
    )


class BodyWeightResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    date: date
    weight_kg: float


class BodyWeightPage(PageInfo):
    items: list[BodyWeightResponse]


class BodyWeightGoalPut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    weight_kg: WeightKg


class BodyWeightGoalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    weight_kg: float


class BodyWeightPeriod(StrEnum):
    """A period ending on the member's today: 30, 91 or 365 days, or since the first weight."""

    MONTH = "month"
    QUARTER = "quarter"
    YEAR = "year"
    ALL = "all"


class BodyWeightStats(BaseModel):
    """Body weight over a period, for a chart and a summary. Kilograms, rounded to 0.01."""

    period: BodyWeightPeriod
    first: date = Field(description="The first day of the period.")
    last: date = Field(description="The last day of the period: the member's today.")
    points: list[BodyWeightResponse] = Field(description="The period's weights, oldest first.")
    change_kg: float | None = Field(
        description="The period's last weight minus its first; null without weights."
    )
    min_kg: float | None
    max_kg: float | None
    latest: BodyWeightResponse | None = Field(
        description="The member's latest weight, in this period or before it."
    )
    previous: BodyWeightResponse | None = Field(description="The weight before the latest one.")
    goal_kg: float | None = Field(description="The member's goal weight; null if none is set.")
    to_goal_kg: float | None = Field(
        description="The goal minus the latest weight (negative: to lose); null without either."
    )
