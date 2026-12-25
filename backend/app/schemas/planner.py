"""The plan of the day through the API. Days are the member's local dates, hours are
"HH:MM" of their own clock."""

import uuid
from datetime import date, datetime
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.models import User
from app.models.planner import (
    MINUTES_IN_DAY,
    PLAN_NOTE_MAX_LENGTH,
    PLAN_TITLE_MAX_LENGTH,
    PlanAuthor,
    PlanChain,
    PlanCompletion,
    PlanHandover,
    PlanImportance,
    PlanItem,
    PlanKind,
    PlanPerson,
    PlanPlace,
    PlanSettings,
    PlanSource,
    PlanStatus,
    PlanSuggestion,
    PlanWindow,
)
from app.schemas.pagination import PageInfo
from app.services.avatars import avatar_url
from app.services.planner.clock import clock_text, local, minutes_of
from app.services.planner.day import DayPlan, Draft, PostponeTo
from app.services.planner.items import due_of
from app.services.profile import DefaultAvatar

Clock = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
# The end of a day may also be midnight.
ClockEnd = Annotated[str, StringConstraints(pattern=r"^(([01]\d|2[0-3]):[0-5]\d|24:00)$")]
Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=PLAN_TITLE_MAX_LENGTH),
]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=PLAN_NOTE_MAX_LENGTH)]
Duration = Annotated[int, Field(ge=1, le=MINUTES_IN_DAY, description="Minutes.")]


class PlanPersonBrief(BaseModel):
    """Another member, as the plan shows them. Never the email."""

    user_id: uuid.UUID
    display_name: str
    username: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None

    @classmethod
    def of(cls, user: User) -> "PlanPersonBrief":
        return cls(
            user_id=user.id,
            display_name=user.display_name,
            username=user.username,
            default_avatar=None
            if user.default_avatar is None
            else DefaultAvatar(user.default_avatar),
            avatar_url=avatar_url(user.avatar_token),
        )


class PlanStep(BaseModel):
    """A step of an item, in short."""

    id: uuid.UUID
    title: str
    status: PlanStatus
    source_section: PlanSource
    assignee: PlanPersonBrief | None
    handover: PlanHandover | None
    handover_note: str


class PlanItemResponse(BaseModel):
    id: uuid.UUID
    source_section: PlanSource = Field(description="The section the record belongs to.")
    source_ref: str | None = Field(
        description="The section's name of the record: the same record elsewhere (a reminder) "
        "has the same pair. Null for an item of another member."
    )
    kind: PlanKind
    title: str
    note: str
    status: PlanStatus
    day: date | None = Field(description="Null for some day.")
    start: Clock | None = Field(description="The hour on the member's clock; null without one.")
    start_at: datetime | None
    duration_min: int
    window: PlanWindow
    importance: PlanImportance
    place: PlanPlace
    due_day: date | None
    due_time: Clock | None = Field(
        description="For a step that is due before its parent starts: until what hour."
    )
    due_before_min: int | None
    fixed_day: bool = Field(
        description="The section plans the days itself: only the hour can be changed."
    )
    completion: PlanCompletion = Field(
        description="`section`: it is marked done on the section's page, see `link`."
    )
    link: str | None = Field(
        description="The section's page of the record on the website; null while it has none."
    )
    created_by: PlanAuthor
    editable: bool = Field(description="Title, note and kind can be changed here.")
    mine: bool = Field(description="False for an item another member handed to you.")
    owner: PlanPersonBrief | None = Field(description="Who handed it to you; null for your own.")
    assignee: PlanPersonBrief | None
    handover: PlanHandover | None
    handover_note: str
    parent_id: uuid.UUID | None = Field(description="Null also when the parent is not yours.")
    steps: list[PlanStep]
    waits_for: int = Field(description="Steps that are not done yet.")

    @classmethod
    def of(cls, item: PlanItem, viewer: User) -> Self:
        mine = item.user_id == viewer.id
        day, start = item.day, None
        if item.start_at is not None:
            day, minute = local(viewer, item.start_at)
            start = clock_text(minute)
        due_day, due_minute = due_of(item, viewer)
        steps = [one for one in item.steps if one.status is not PlanStatus.REMOVED]
        return cls(
            id=item.id,
            source_section=item.source_section,
            source_ref=item.source_ref if mine else None,
            kind=item.kind,
            title=item.title,
            note=item.note,
            status=item.status,
            day=day,
            start=start,
            start_at=item.start_at,
            duration_min=item.duration_min,
            window=item.window,
            importance=item.importance,
            place=item.place,
            due_day=due_day,
            due_time=None if due_minute is None else clock_text(due_minute),
            due_before_min=item.due_before_min,
            fixed_day=item.fixed_day,
            completion=item.completion,
            # The page of the owner's record is not theirs to open.
            link=item.link if mine else None,
            created_by=item.created_by,
            editable=mine and item.source_section is PlanSource.ERRANDS,
            mine=mine,
            owner=None if mine else PlanPersonBrief.of(item.owner),
            assignee=None if item.assignee is None else PlanPersonBrief.of(item.assignee),
            handover=item.handover,
            handover_note=item.handover_note,
            parent_id=item.parent_id if mine else None,
            steps=[
                PlanStep(
                    id=one.id,
                    title=one.title,
                    status=one.status,
                    source_section=one.source_section,
                    assignee=None if one.assignee is None else PlanPersonBrief.of(one.assignee),
                    handover=one.handover,
                    handover_note=one.handover_note,
                )
                for one in steps
            ]
            if mine
            else [],
            waits_for=sum(one.status is PlanStatus.PLANNED for one in steps) if mine else 0,
        )


class PlanItemPage(PageInfo):
    items: list[PlanItemResponse]


class PlanItemCreate(BaseModel):
    """Something to do that belongs to no other section."""

    model_config = ConfigDict(extra="forbid")

    title: Title
    note: Note = ""
    kind: PlanKind = PlanKind.TASK
    day: date | None = None
    start: Clock | None = Field(default=None, description="Needs a day.")
    duration_min: Duration = 30
    window: PlanWindow = PlanWindow.ANY
    importance: PlanImportance = PlanImportance.NORMAL
    place: PlanPlace = PlanPlace.ANY
    due_day: date | None = None
    parent_id: uuid.UUID | None = Field(default=None, description="Makes it a step of that item.")
    due_before_min: Duration | None = Field(
        default=None, description="A step: due this long before the parent starts."
    )
    assignee_id: uuid.UUID | None = Field(
        default=None, description="Hand it to a person who agreed to that."
    )

    @model_validator(mode="after")
    def _start_needs_a_day(self) -> Self:
        if self.start is not None and self.day is None:
            raise ValueError("start needs day")
        return self


class PlanItemUpdate(BaseModel):
    """Only the fields given change. `title`, `note` and `kind` only for an item of your
    own that no other section keeps."""

    model_config = ConfigDict(extra="forbid")

    title: Title = ""
    note: Note = ""
    kind: PlanKind = PlanKind.TASK
    duration_min: Duration = 30
    window: PlanWindow = PlanWindow.ANY
    importance: PlanImportance = PlanImportance.NORMAL
    place: PlanPlace = PlanPlace.ANY
    due_day: date | None = None
    due_before_min: Duration | None = None
    day: date | None = Field(default=None, description="Null: some day.")
    start: Clock | None = Field(
        default=None, description="Null: without an hour. A new day keeps the hour if not given."
    )
    assignee_id: uuid.UUID | None = Field(
        default=None, description="Hand it over; null takes it back."
    )


class PlanDone(BaseModel):
    item: PlanItemResponse
    started: list[PlanItemResponse] = Field(
        description="What your chains put into the plan after it."
    )


class PlanPostpone(BaseModel):
    model_config = ConfigDict(extra="forbid")

    to: PostponeTo = Field(
        description="`later`: the next free time today; `tomorrow`: the same hour tomorrow; "
        "`someday`: without a day."
    )


class PlanAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    take: bool
    note: Note = Field(default="", description="Why not, for the owner.")


class PlanHours(BaseModel):
    """When the member's day begins and ends, and their working hours."""

    model_config = ConfigDict(extra="forbid")

    day_start: Clock
    day_end: ClockEnd
    work_start: Clock
    work_end: ClockEnd
    work_days: list[Annotated[int, Field(ge=1, le=7)]] = Field(
        max_length=7, description="ISO weekdays, 1 is Monday; empty for no working days."
    )

    @model_validator(mode="after")
    def _in_order(self) -> Self:
        if minutes_of(self.day_start) >= minutes_of(self.day_end):
            raise ValueError("day_start must be before day_end")
        if minutes_of(self.work_start) >= minutes_of(self.work_end):
            raise ValueError("work_start must be before work_end")
        self.work_days = sorted(set(self.work_days))
        return self

    @classmethod
    def of(cls, row: PlanSettings) -> Self:
        return cls(
            day_start=clock_text(row.day_start),
            day_end=clock_text(row.day_end),
            work_start=clock_text(row.work_start),
            work_end=clock_text(row.work_end),
            work_days=row.work_days,
        )


class PlanSpan(BaseModel):
    start: Clock
    end: ClockEnd


class PlanGap(PlanSpan):
    """Free time in the day."""

    minutes: int
    fits_id: uuid.UUID | None = Field(
        description="An item without an hour that fits here, of this day or of some day."
    )
    fits_title: str | None
    fits_start: Clock | None


class PlanSuggestionResponse(BaseModel):
    """Something a section offers to put into the plan."""

    id: uuid.UUID
    source_section: PlanSource
    kind: PlanKind
    title: str
    note: str
    day: date | None
    start: Clock | None
    duration_min: int
    place: PlanPlace

    @classmethod
    def of(cls, row: PlanSuggestion, viewer: User) -> Self:
        day, start = row.day, None
        if row.start_at is not None:
            day, minute = local(viewer, row.start_at)
            start = clock_text(minute)
        return cls(
            id=row.id,
            source_section=row.source_section,
            kind=row.kind,
            title=row.title,
            note=row.note,
            day=day,
            start=start,
            duration_min=row.duration_min,
            place=row.place,
        )


class PlanSuggestionAccept(BaseModel):
    model_config = ConfigDict(extra="forbid")

    day: date | None = Field(default=None, description="Another day than the one offered.")
    start: Clock | None = None


class PlanDayResponse(BaseModel):
    day: date
    today: date
    now: Clock | None = Field(description="Only for today.")
    hours: PlanHours
    work: PlanSpan | None = Field(description="Working time of this day.")
    timed: list[PlanItemResponse] = Field(description="By the hour.")
    untimed: list[PlanItemResponse] = Field(description="Of this day, without an hour.")
    gaps: list[PlanGap]
    questions: list[PlanItemResponse] = Field(
        description="Today only: what should be over and is not marked, the latest first."
    )
    suggestions: list[PlanSuggestionResponse]
    handed: list[PlanItemResponse] = Field(description="Yours, but another person does it.")
    done: int
    total: int = Field(description="Everything of the day that was not skipped.")

    @classmethod
    def of(cls, plan: DayPlan, viewer: User) -> Self:
        counted = [
            one
            for one in [*plan.timed, *plan.untimed]
            if one.status is not PlanStatus.SKIPPED and one.kind is not PlanKind.WORK
        ]
        return cls(
            day=plan.day,
            today=plan.today,
            now=None if plan.now is None else clock_text(plan.now),
            hours=PlanHours.of(plan.settings),
            work=None
            if plan.work is None
            else PlanSpan(start=clock_text(plan.work.start), end=clock_text(plan.work.end)),
            timed=[PlanItemResponse.of(one, viewer) for one in plan.timed],
            untimed=[PlanItemResponse.of(one, viewer) for one in plan.untimed],
            gaps=[
                PlanGap(
                    start=clock_text(gap.start),
                    end=clock_text(gap.end),
                    minutes=gap.end - gap.start,
                    fits_id=gap.fits.id if gap.fits else None,
                    fits_title=gap.fits.title if gap.fits else None,
                    fits_start=None if gap.fits_at is None else clock_text(gap.fits_at),
                )
                for gap in plan.gaps
            ],
            questions=[PlanItemResponse.of(one, viewer) for one in plan.questions],
            suggestions=[PlanSuggestionResponse.of(one, viewer) for one in plan.suggestions],
            handed=[PlanItemResponse.of(one, viewer) for one in plan.handed],
            done=sum(one.status is PlanStatus.DONE for one in counted),
            total=len(counted),
        )


class PlanPlacement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    item_id: uuid.UUID
    start: Clock


class PlanDraftEntry(BaseModel):
    item: PlanItemResponse
    start: Clock


class PlanDraft(BaseModel):
    """Where the items without an hour would stand. Nothing is changed yet."""

    day: date
    placed: list[PlanDraftEntry]
    left: list[PlanItemResponse] = Field(description="Did not fit into the day.")

    @classmethod
    def of(cls, day: date, draft: Draft, viewer: User) -> Self:
        return cls(
            day=day,
            placed=[
                PlanDraftEntry(item=PlanItemResponse.of(item, viewer), start=clock_text(start))
                for item, start in draft.placed
            ],
            left=[PlanItemResponse.of(item, viewer) for item in draft.left],
        )


class PlanArrangement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    placed: list[PlanPlacement] = Field(max_length=100)


class PlanCalendarDay(BaseModel):
    day: date
    items: list[PlanItemResponse]


class PlanCalendar(BaseModel):
    today: date
    hours: PlanHours
    days: list[PlanCalendarDay]


class PlanTitleAdd(BaseModel):
    """A title of one of your watchlists to watch on a day."""

    model_config = ConfigDict(extra="forbid")

    title_id: uuid.UUID
    day: date
    start: Clock


class PlanChainBase(BaseModel):
    after_section: PlanSource = Field(description="An item of this section starts it when done.")
    after_kind: PlanKind | None = Field(default=None, description="Only of this kind; null: any.")
    section: PlanSource = Field(description="Whose item appears.")
    title: Title
    duration_min: Duration = 15
    enabled: bool = True


class PlanChainPut(PlanChainBase):
    model_config = ConfigDict(extra="forbid")


class PlanChainResponse(PlanChainBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID

    @classmethod
    def of(cls, row: PlanChain) -> Self:
        return cls.model_validate(row)


class PlanChainPage(PageInfo):
    items: list[PlanChainResponse]


class PlanLink(BaseModel):
    """A person you may hand items to, or a question about it that waits."""

    person: PlanPersonBrief
    agreed: bool
    asked_by_me: bool

    @classmethod
    def of(cls, row: PlanPerson, viewer: User) -> Self:
        mine = row.user_id == viewer.id
        return cls(
            person=PlanPersonBrief.of(row.person if mine else row.asker),
            agreed=row.accepted_at is not None,
            asked_by_me=mine,
        )


class PlanLinkPage(PageInfo):
    items: list[PlanLink]


class PlanPersonPage(PageInfo):
    items: list[PlanPersonBrief]


class PlanLinkCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: uuid.UUID
