"""The section Personal through the API: errands, what repeats, labels and templates.

A day is a date on the member's own calendar and a time is on their own clock, so a client
or an assistant never deals with time zones.
"""

import uuid
from datetime import date as Date
from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.models import ErrandImportance, ErrandLabelIcon, ErrandOrigin, ErrandStatus
from app.models.errand import (
    ERRAND_LABEL_MAX_LENGTH,
    ERRAND_NOTES_MAX_LENGTH,
    ERRAND_STEP_MAX_LENGTH,
    ERRAND_TITLE_MAX_LENGTH,
)
from app.schemas.pagination import PageInfo
from app.services.profile import DefaultAvatar

MAX_STEPS = 50
MAX_LABELS_ON_ERRAND = 10
MAX_EVERY = 365
# An answer of an assistant: a long list of chores at once.
MAX_ANSWER_ERRANDS = 100
MAX_ANSWER_LENGTH = 300_000

Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=ERRAND_TITLE_MAX_LENGTH),
]
Notes = Annotated[str, StringConstraints(strip_whitespace=True, max_length=ERRAND_NOTES_MAX_LENGTH)]
StepText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=ERRAND_STEP_MAX_LENGTH)
]
LabelName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=ERRAND_LABEL_MAX_LENGTH)
]
ClockTime = Annotated[
    str,
    StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$"),
    Field(description="On the member's clock, for example 09:30.", examples=["09:30"]),
]
Weekday = Annotated[int, Field(ge=1, le=7, description="1 is Monday, 7 is Sunday.")]


class ErrandFilter(StrEnum):
    # What the member does themselves, given to them included.
    MINE = "mine"
    # What the member gave to a friend.
    GIVEN = "given"
    # What a friend gave to the member, who has not answered yet.
    ASKED = "asked"


class ErrandWhen(StrEnum):
    # Today and everything before it.
    TODAY = "today"
    # From tomorrow on.
    AHEAD = "ahead"


class ErrandView(StrEnum):
    OPEN = "open"
    CLOSED = "closed"
    # Ticked off today, whatever day they were for.
    DONE_TODAY = "done_today"


class RepeatUnit(StrEnum):
    DAY = "day"
    WEEK = "week"
    MONTH = "month"
    YEAR = "year"
    # So many days after it was done last.
    AFTER_DONE = "after_done"


class ErrandRepeat(BaseModel):
    """A rule of repeating. What is left out follows the day of the errand: a weekly one
    repeats on its weekday, a monthly one on its day of the month."""

    model_config = ConfigDict(extra="forbid")

    unit: RepeatUnit
    every: int = Field(default=1, ge=1, le=MAX_EVERY, description="Every so many units.")
    weekdays: list[Weekday] = Field(
        default_factory=list, max_length=7, description="Of a week; for a month, one with `week`."
    )
    month_day: int | None = Field(
        default=None, ge=-1, le=31, description="Of a month or a year; -1 is the last day."
    )
    week: int | None = Field(
        default=None,
        ge=-1,
        le=4,
        description="Which `weekdays` day of the month: 1 is the first, -1 is the last.",
    )
    month: int | None = Field(default=None, ge=1, le=12, description="Of a year.")
    until: Date | None = Field(default=None, description="The last day; null: no end.")

    @model_validator(mode="after")
    def _fits(self) -> Self:
        if self.month_day == 0 or self.week == 0:
            raise ValueError("0 is not a day")
        if self.week is not None and (self.unit is not RepeatUnit.MONTH or len(self.weekdays) != 1):
            raise ValueError("week needs one weekday of a month")
        return self


def length_of(time: str, end: str) -> int:
    """Minutes from one clock to the other on the same day; an end at 00:00 is midnight."""
    first, last = (int(text[:2]) * 60 + int(text[3:]) for text in (time, end))
    return (last or 24 * 60) - first


End = Annotated[
    ClockTime | None,
    Field(
        description="Until what time of the same day, for example 19:00; 00:00 is midnight. "
        "Needs `time`, and no `deadline`."
    ),
]
Busy = Annotated[
    bool,
    Field(
        description="It only takes up its hours, as work does: nobody is asked to mark it, and "
        "when they are over it closes by itself. Needs `end`."
    ),
]


class ErrandContent(BaseModel):
    """What a template and a series keep of an errand: everything but its day."""

    model_config = ConfigDict(extra="forbid")

    title: Title
    notes: Notes = ""
    importance: ErrandImportance = ErrandImportance.NORMAL
    time: ClockTime | None = None
    end: End = None
    busy: Busy = False
    deadline: bool = False
    label_ids: list[uuid.UUID] = Field(default_factory=list, max_length=MAX_LABELS_ON_ERRAND)
    steps: list[StepText] = Field(default_factory=list, max_length=MAX_STEPS)

    @model_validator(mode="after")
    def _hours(self) -> Self:
        if self.end is not None:
            if self.time is None or self.deadline:
                raise ValueError("an end needs a time and no deadline")
            if length_of(self.time, self.end) <= 0:
                raise ValueError("end must be after time")
        elif self.busy:
            raise ValueError("busy needs an end")
        return self


class SeriesContent(ErrandContent):
    person_id: uuid.UUID | None = Field(
        default=None, description="A friend who does it (GET /friends); null: the member."
    )


class ErrandCreate(SeriesContent):
    id: uuid.UUID | None = Field(
        default=None,
        description="Chosen by the client, so sending the same request again adds nothing.",
    )
    date: Date | None = Field(default=None, description="Null: some day.")
    deadline: bool = Field(default=False, description="The day is the last one to do it.")
    repeat: ErrandRepeat | None = None

    @model_validator(mode="after")
    def _whole(self) -> Self:
        if self.date is None and self.repeat is None and (self.time or self.deadline):
            raise ValueError("a time and a deadline need a date")
        return self


class ErrandStepUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID | None = Field(default=None, description="Of a step that stays; null: a new one.")
    text: StepText


class ErrandUpdate(BaseModel):
    """Only the fields sent change. A series is changed for the errands to come with
    `for_series`; `repeat` always concerns the series: null stops it."""

    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    notes: Notes | None = None
    importance: ErrandImportance | None = None
    date: Date | None = None
    time: ClockTime | None = Field(default=None, description="A new one keeps the length.")
    end: End = None
    busy: bool | None = Field(
        default=None, description="Turns off by itself when the errand loses its time or end."
    )
    deadline: bool | None = None
    person_id: uuid.UUID | None = Field(
        default=None, description="A friend who does it; null takes it back."
    )
    label_ids: list[uuid.UUID] | None = Field(default=None, max_length=MAX_LABELS_ON_ERRAND)
    steps: list[ErrandStepUpdate] | None = Field(default=None, max_length=MAX_STEPS)
    repeat: ErrandRepeat | None = None
    for_series: bool = False

    @model_validator(mode="after")
    def _not_cleared(self) -> Self:
        for name in ("title", "notes", "importance", "deadline", "busy", "label_ids", "steps"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null")
        return self


class ErrandMove(BaseModel):
    model_config = ConfigDict(extra="forbid")

    date: Date | None = Field(description="Null: some day.")
    time: ClockTime | None = None


class ErrandStepDone(BaseModel):
    model_config = ConfigDict(extra="forbid")

    done: bool


class ErrandPerson(BaseModel):
    id: uuid.UUID
    display_name: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None


class ErrandLabelBrief(BaseModel):
    id: uuid.UUID
    name: str
    icon: ErrandLabelIcon


class ErrandResponse(BaseModel):
    id: uuid.UUID
    title: str
    notes: str
    importance: ErrandImportance
    status: ErrandStatus
    late: bool = Field(description="It is open and its day has passed.")
    date: Date | None
    time: ClockTime | None
    end: ClockTime | None = Field(description="Until what time; 00:00 is midnight.")
    busy: bool = Field(description="It only takes up its hours: nobody marks it.")
    deadline: bool
    owner: ErrandPerson | None = Field(description="Null: it is the member's own.")
    person: ErrandPerson | None = Field(description="The friend it was given to.")
    accepted: bool = Field(description="`person` has said they will do it.")
    declined_by: ErrandPerson | None = Field(description="Who gave it back last.")
    can_edit: bool
    can_close: bool = Field(description="It is open and the member is the one to do it.")
    labels: list[ErrandLabelBrief]
    steps_done: int
    steps_total: int
    repeat: ErrandRepeat | None
    origin: ErrandOrigin
    closed_at: datetime | None
    closed_by: ErrandPerson | None
    created_at: datetime
    updated_at: datetime


class ErrandStepResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    text: str
    done: bool


class ErrandDetails(ErrandResponse):
    steps: list[ErrandStepResponse]
    next_dates: list[Date] = Field(description="The next days of a series by its rule.")


class ErrandPage(PageInfo):
    items: list[ErrandResponse]


class ErrandHome(BaseModel):
    """The first page of the section: how much there is and where."""

    empty: bool = Field(description="The member has never had an errand.")
    today: int = Field(description="Errands of today and those that are late.")
    late: int = Field(description="Those of days before today.")
    late_on: Date | None = Field(description="The earliest day with a late errand.")
    ahead: int = Field(description="Errands of the days to come.")
    ahead_on: Date | None = Field(description="The nearest day to come with an errand.")
    given: int = Field(description="Open errands the member gave to friends.")
    asked: int = Field(description="Errands of friends that wait for an answer.")
    asked_by: ErrandPerson | None = Field(description="Whose errand has waited longest.")
    unlabelled: int = Field(description="Open errands without a label.")


class ErrandClosed(BaseModel):
    errand: ErrandResponse
    next: ErrandResponse | None = Field(description="The next one of the series.")


# --- Labels and templates ---


class ErrandLabelResponse(ErrandLabelBrief):
    open_count: int = Field(description="How many open errands carry it.")


class ErrandLabelPage(PageInfo):
    items: list[ErrandLabelResponse]


class ErrandLabelCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: LabelName
    icon: ErrandLabelIcon = ErrandLabelIcon.TAG


class ErrandLabelUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: LabelName | None = None
    icon: ErrandLabelIcon | None = None

    @model_validator(mode="after")
    def _not_cleared(self) -> Self:
        if any(getattr(self, name) is None for name in self.model_fields_set):
            raise ValueError("a field cannot be null")
        return self


class ErrandTemplateContent(ErrandContent):
    repeat: ErrandRepeat | None = None


class ErrandTemplateSave(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Title
    content: ErrandTemplateContent


class ErrandTemplateResponse(ErrandTemplateSave):
    id: uuid.UUID


class ErrandTemplatePage(PageInfo):
    items: list[ErrandTemplateResponse]


# --- An assistant ---


class ErrandsRequest(BaseModel):
    text: str = Field(description="Take it to any assistant together with your own words.")


class ErrandsText(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=MAX_ANSWER_LENGTH)


class ErrandProblem(StrEnum):
    """What the assistant wrote and LifeBase could not read; the member fills it in."""

    DATE = "date"
    TIME = "time"
    REPEAT = "repeat"
    PERSON = "person"


class ErrandDraft(BaseModel):
    errand: ErrandCreate
    problems: list[ErrandProblem]
    unknown_labels: list[str] = Field(description="There are no such labels; they are left out.")


class ErrandsProblem(BaseModel):
    code: str = Field(description="no_json, cut, broken, foreign, empty or too_many.")
    near: str | None = None
    line: int | None = None


class ErrandsCheck(BaseModel):
    errands: list[ErrandDraft]
    problem: ErrandsProblem | None = Field(description="Why there are none.")


class ErrandsCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    errands: list[ErrandCreate] = Field(min_length=1, max_length=MAX_ANSWER_ERRANDS)


class ErrandsAdded(BaseModel):
    added: int


def stored(content: BaseModel) -> dict[str, Any]:
    """How a template and a series are kept: plain JSON without what is not set."""
    return content.model_dump(mode="json", exclude_defaults=True)
