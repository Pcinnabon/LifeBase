"""Logged workouts and the plan through the API.

A workout of a program is started on a day (the member's "today"), its sets and warmup
items are ticked off, and it is finished: it counts when at least 70% of its sets are
done (status `done`), otherwise it is repeated next time (status `partial`). An open
workout is finished on its own once its day is over.

A practice's day is logged the same way: one set per checklist item, the version (full
or short) chosen when the day starts.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.models import ProgramKind, WorkoutStatus
from app.models.workout import NOTE_MAX_LENGTH
from app.schemas.pagination import PageInfo
from app.schemas.programs import Load, PlanPlace, Streak, WarmupItem

Index = Annotated[int, Field(ge=0, le=1000)]

MadeAt = Annotated[
    AwareDatetime | None,
    Field(
        description="When the member did this on the device, for a change queued "
        "without a network and sent later: at most 48 hours old and not in the future "
        "(code: device_time_invalid). It decides the day of a started workout, and a "
        "change made while the workout was open still counts after it was finished on "
        "its own at midnight. Omitted: now."
    ),
]


class PlannedExercise(BaseModel):
    name: str
    tip: str
    load: Load = Field(description="The load of the workout's phase.")


class PlannedWorkout(PlanPlace):
    """A workout as the program plans it: the day type's variant with the load of the
    phase, and the warmup (the day type's items, then the variant's)."""

    phase_note: str
    focus: str
    warmup: list[WarmupItem]
    exercises: list[PlannedExercise]


class WorkoutSetResponse(BaseModel):
    exercise: int = Field(description="The exercise's position in `planned.exercises`.")
    set: int = Field(description="The set's position, from 0.")
    done: bool


class WorkoutSessionResponse(BaseModel):
    id: uuid.UUID
    program_id: uuid.UUID
    kind: ProgramKind = Field(
        description="The kind of its program: a practice's day has one set per item."
    )
    date: date
    planned: PlannedWorkout
    warmup_done: list[int] = Field(description="Positions of the warmup items done.")
    sets: list[WorkoutSetResponse]
    done_sets: int
    total_sets: int
    status: WorkoutStatus | None = Field(description="Null while the workout is open.")
    open: bool
    reopenable: bool = Field(
        description="The workout is finished and is still the program's latest one."
    )
    note: str
    finished_at: datetime | None
    created_at: datetime
    updated_at: datetime


class WorkoutSessionPage(PageInfo):
    items: list[WorkoutSessionResponse]


class PracticeVersion(StrEnum):
    FULL = "full"
    SHORT = "short"


class WorkoutStart(BaseModel):
    """Start today's workout of a program (the next one the plan waits for), or today's
    practice in the version the member chose."""

    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID = Field(
        description="Chosen by the client, so sending the same start twice is safe."
    )
    program_id: uuid.UUID
    day: date | None = Field(
        default=None,
        description="A past day to log a workout that took place but was not recorded: "
        "it is saved as done with every set, if the program has no workout after it. "
        "Omitted (or today): start today's workout. A practice's past day can be logged "
        "whatever came after it.",
    )
    version: PracticeVersion = Field(
        default=PracticeVersion.FULL,
        description="A practice's version: `short` needs the practice to have one. "
        "Ignored for a program.",
    )
    made_at: MadeAt = None

    @model_validator(mode="after")
    def _one_day(self) -> "WorkoutStart":
        if self.day is not None and self.made_at is not None:
            raise ValueError("Send either a past day or the moment on the device")
        return self


class SetMark(BaseModel):
    model_config = ConfigDict(extra="forbid")

    exercise: Index
    set: Index
    done: bool


class WorkoutSetsUpdate(BaseModel):
    """Tick sets off (or untick them). Only the listed sets change, so repeating a
    request is safe."""

    model_config = ConfigDict(extra="forbid")

    sets: list[SetMark] = Field(min_length=1, max_length=500)
    made_at: MadeAt = None


class WorkoutUpdate(BaseModel):
    """Change an open workout's warmup or note, finish it, or reopen the program's latest
    finished workout. Send only what changes."""

    model_config = ConfigDict(extra="forbid")

    warmup_done: list[Index] | None = Field(default=None, max_length=100)
    note: str | None = Field(default=None, max_length=NOTE_MAX_LENGTH)
    finished: bool | None = None
    made_at: MadeAt = None


class BreakOffer(BaseModel):
    """The offer to go back in the plan after a break (8 days or more since the last
    counted workout), until the member answers it."""

    days: int = Field(description="Days since the last counted workout.")
    weeks: int = Field(description="Program weeks to go back: 1, 2 or 4.")
    workouts: int = Field(description="Workouts to go back (never past the first one).")


class TodayProgram(BaseModel):
    """One active program on the member's today."""

    program_id: uuid.UUID
    kind: ProgramKind
    name: str
    weekdays: list[int] = Field(
        description="The program's days: ISO weekdays, 1 = Monday ... 7 = Sunday."
    )
    scheduled: bool = Field(description="Today is one of the program's days.")
    session: WorkoutSessionResponse | None = Field(description="Today's workout, if started.")
    next_workout: PlannedWorkout = Field(
        description="The workout the plan waits for: what starting a workout now gives."
    )
    next_date: date = Field(description="The program's next scheduled day after today.")
    break_offer: BreakOffer | None = Field(
        description="After a break the plan offers to go back; null when there is "
        "nothing to decide, and always for a practice."
    )
    has_short_version: bool = Field(description="A practice with a short version.")
    short_workout: PlannedWorkout | None = Field(
        description="A practice's short version, what starting it in `short` gives; "
        "null without one and for a program."
    )
    streak: Streak


class TodayResponse(BaseModel):
    date: Annotated[date, Field(description="The member's today, in the profile's time zone.")]
    programs: list[TodayProgram]


class MissedReason(StrEnum):
    SKIPPED_LAZY = "skipped_lazy"
    SKIPPED_SICK = "skipped_sick"
    SKIPPED_BUSY = "skipped_busy"
    REST = "rest"


class BulkStatusUpdate(BaseModel):
    """Mark the scheduled days of a period without a workout as missed with a reason,
    or clear their reason (`status: null`). Days with a workout keep it."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    first: date = Field(alias="from")
    last: date = Field(alias="to", description="Up to this day (not after today).")
    status: MissedReason | None
    program_id: uuid.UUID | None = Field(
        default=None, description="Only this program's days; omitted: every active program."
    )


class BulkStatusResult(BaseModel):
    changed: int = Field(description="Days whose reason was set, changed or cleared.")


class CalendarStatus(StrEnum):
    DONE = "done"
    PARTIAL = "partial"
    OPEN = "open"
    SKIPPED_LAZY = "skipped_lazy"
    SKIPPED_SICK = "skipped_sick"
    SKIPPED_BUSY = "skipped_busy"
    REST = "rest"
    # A past scheduled day with no workout and no reason.
    MISSED = "missed"
    # Today or a coming scheduled day with no workout yet.
    PLANNED = "planned"


class CalendarEntry(BaseModel):
    day: date
    program_id: uuid.UUID
    kind: ProgramKind
    status: CalendarStatus
    session_id: uuid.UUID | None = Field(description="The logged workout or missed day.")
    day_type_name: str | None = Field(description="What was planned, for a logged day.")
    variant_name: str | None
    variant_index: int | None = Field(
        description="For a logged day: the variant's place in its day type; for a "
        "practice 0 is the full version, 1 the short one."
    )


class CalendarResponse(BaseModel):
    first: date = Field(serialization_alias="from")
    last: date = Field(serialization_alias="to")
    today: date
    entries: list[CalendarEntry] = Field(
        description="Per day and program: logged days of every program, and the active "
        "programs' scheduled days without a workout. Sorted by day."
    )
