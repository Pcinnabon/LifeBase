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
    PlanPlace,
    PlanSettings,
    PlanSource,
    PlanStatus,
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
        "has the same pair. Null for an item of another member, unless it is an errand, which "
        "both of them see in their section."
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
    due_time: Clock | None = Field(description="Until what hour of `due_day`, when there is one.")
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
    checklist_done: int
    checklist_total: int = Field(
        description="The checklist of an errand, ticked in its section; 0 without one."
    )
    parent_id: uuid.UUID | None = Field(description="Null also when the parent is not yours.")
    steps: list[PlanStep]
    waits_for: int = Field(description="Steps that are not done yet.")

    @classmethod
    def of(cls, item: PlanItem, viewer: User) -> Self:
        mine = item.user_id == viewer.id
        known = mine or item.source_section is PlanSource.PERSONAL
        day, start = item.day, None
        if item.start_at is not None:
            day, minute = local(viewer, item.start_at)
            start = clock_text(minute)
        due_day, due_minute = due_of(item, viewer)
        steps = [one for one in item.steps if one.status is not PlanStatus.REMOVED]
        return cls(
            id=item.id,
            source_section=item.source_section,
            source_ref=item.source_ref if known else None,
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
            # With the due time it would tell when the parent starts.
            due_before_min=item.due_before_min if mine else None,
            fixed_day=item.fixed_day,
            completion=item.completion,
            # The page of the owner's record is not theirs to open; that of an errand is.
            link=item.link if known else None,
            created_by=item.created_by,
            editable=mine and item.source_section is PlanSource.PERSONAL,
            mine=mine,
            owner=None if mine else PlanPersonBrief.of(item.owner),
            assignee=None if item.assignee is None else PlanPersonBrief.of(item.assignee),
            handover=item.handover,
            handover_note=item.handover_note,
            checklist_done=item.checklist_done,
            checklist_total=item.checklist_total,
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
    assignee_id: uuid.UUID | None = Field(default=None, description="Hand it to a friend.")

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
        default_factory=list, deprecated=True, description="Always empty: chains are gone."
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


NO_WORK = "Not used any more: work is an errand that only takes up its hours (`busy`)."


class PlanHours(BaseModel):
    """When the member's day begins and ends."""

    model_config = ConfigDict(extra="forbid")

    day_start: Clock
    day_end: ClockEnd
    work_start: Clock = Field(default="10:00", deprecated=True, description=NO_WORK)
    work_end: ClockEnd = Field(default="19:00", deprecated=True, description=NO_WORK)
    work_days: list[Annotated[int, Field(ge=1, le=7)]] = Field(
        default_factory=list,
        max_length=7,
        deprecated=True,
        description=f"{NO_WORK} Always empty.",
    )

    @model_validator(mode="after")
    def _in_order(self) -> Self:
        if minutes_of(self.day_start) >= minutes_of(self.day_end):
            raise ValueError("day_start must be before day_end")
        return self

    @classmethod
    def of(cls, row: PlanSettings) -> Self:
        return cls(day_start=clock_text(row.day_start), day_end=clock_text(row.day_end))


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


AHEAD = (
    "The next times of errands that repeat. They take up their time and can be looked at; an item "
    "of its own comes with the day, so no other endpoint knows their `id`. `link` is the errand."
)


class PlanDayResponse(BaseModel):
    day: date
    today: date
    now: Clock | None = Field(description="Only for today.")
    hours: PlanHours
    work: PlanSpan | None = Field(
        default=None, deprecated=True, description=f"{NO_WORK} Always null."
    )
    timed: list[PlanItemResponse] = Field(description="By the hour.")
    untimed: list[PlanItemResponse] = Field(description="Of this day, without an hour.")
    ahead: list[PlanItemResponse] = Field(description=AHEAD)
    gaps: list[PlanGap]
    questions: list[PlanItemResponse] = Field(
        description="Today only: what should be over and is not marked, the latest first."
    )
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
            timed=[PlanItemResponse.of(one, viewer) for one in plan.timed],
            untimed=[PlanItemResponse.of(one, viewer) for one in plan.untimed],
            ahead=[PlanItemResponse.of(one, viewer) for one in plan.ahead],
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
    ahead: list[PlanItemResponse] = Field(description=AHEAD)


class PlanCalendar(BaseModel):
    today: date
    hours: PlanHours
    days: list[PlanCalendarDay]


class PlanTitleAdd(BaseModel):
    """A title of one of your watchlists to watch on a day."""

    model_config = ConfigDict(extra="forbid")

    title_id: uuid.UUID
    day: date
    start: Clock | None = None


class PlanChainBase(BaseModel):
    """ "After this, do that". Nothing starts a chain any more."""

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


class PlanPersonPage(PageInfo):
    items: list[PlanPersonBrief]
