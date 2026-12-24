"""Logged workouts through the API.

A workout of a program is started on a day (the member's "today"), its sets are ticked
off, and it is finished: it counts when at least 70% of the sets of its required stages
are done (status `done`), otherwise it is repeated next time (status `partial`). An open
workout is finished on its own once its day is over.

Fields described as "Old pages only" serve the website's old Workouts pages until part 2
of roadmap step 11.5 (`schemas/old_pages.py`).
"""

import uuid
from datetime import date, datetime
from enum import StrEnum
from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.models import WorkoutStatus
from app.models.workout import NOTE_MAX_LENGTH
from app.schemas.old_pages import (
    PlannedWorkout,
    PracticeVersion,
    ProgramKind,
    WorkoutSetResponse,
)
from app.schemas.pagination import PageInfo
from app.schemas.programs import ProgramProgress, Streak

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


class PlanSet(BaseModel):
    """One set: repetitions, a time, or to failure."""

    reps: int | None = None
    reps_max: int | None = Field(default=None, description="Upper end of a range.")
    duration_seconds: int | None = None
    to_failure: bool = False
    weight_kg: float | None = None
    note: str = ""


class PlanExercise(BaseModel):
    name: str
    hint: str = ""
    description: str = ""
    per_side: bool = False
    rest_seconds: int | None = None
    sets: list[PlanSet]


class PlanStage(BaseModel):
    name: str = ""
    required: bool = Field(default=True, description="Its sets decide whether the workout counts.")
    exercises: list[PlanExercise]


class WorkoutPlan(BaseModel):
    """A workout as the program plans it: a copy, so that later changes of the program
    never change the log."""

    sequence: int = Field(description="Whose turn it is in the program, from 0.")
    number: int = Field(description="The workout's number in the program, from 1.")
    total: int | None = Field(description="The program's length in workouts; null for no end.")
    workout_index: int
    workout_name: str
    variant_index: int = Field(description="The variant's place among all the workout's.")
    letter_index: int | None = Field(
        description="The variant's place among those that take turns (0 is A); null when "
        "there is only one, and for the short version."
    )
    short: bool = Field(description="The short version.")
    minutes: int = Field(description="About how long it takes.")
    stages: list[PlanStage]


class WorkoutMark(BaseModel):
    """One set of the workout, ticked off or not."""

    stage: int = Field(description="The stage's position in `workout.stages`.")
    exercise: int = Field(description="The exercise's position in its stage.")
    set: int = Field(description="The set's position in its exercise, from 0.")
    done: bool


class WorkoutSessionResponse(BaseModel):
    id: uuid.UUID
    program_id: uuid.UUID
    program_name: str
    date: date
    workout: WorkoutPlan
    marks: list[WorkoutMark]
    done_sets: int = Field(description="Of the required stages.")
    total_sets: int = Field(description="Of the required stages.")
    status: WorkoutStatus | None = Field(description="Null while the workout is open.")
    open: bool
    reopenable: bool = Field(
        description="The workout is finished and is still the program's latest one."
    )
    note: str
    finished_at: datetime | None
    created_at: datetime
    updated_at: datetime

    kind: ProgramKind = Field(description="Old pages only.")
    planned: PlannedWorkout = Field(description="Old pages only.")
    warmup_done: list[int] = Field(description="Old pages only.")
    sets: list[WorkoutSetResponse] = Field(description="Old pages only.")


class WorkoutSessionPage(PageInfo):
    items: list[WorkoutSessionResponse]


class WorkoutStart(BaseModel):
    """Start today's workout of a program: the one whose turn it is, or another one the
    member chose. The program then goes on from it."""

    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID = Field(
        description="Chosen by the client, so sending the same start twice is safe."
    )
    program_id: uuid.UUID
    day: date | None = Field(
        default=None,
        description="A past day to log a workout that took place but was not recorded: "
        "it is saved as done with every set, if the program has no workout after it. "
        "Omitted (or today): start today's workout. A program of one workout has no "
        "turns, so its past day can be logged whatever came after it.",
    )
    workout_index: Index | None = Field(
        default=None, description="Another workout of the program; omitted: whose turn it is."
    )
    variant_index: Index | None = Field(
        default=None,
        description="A variant of that workout, also the short one; omitted: whose turn it is.",
    )
    version: PracticeVersion = Field(
        default=PracticeVersion.FULL,
        description="Old pages only: `short` picks the short version.",
    )
    made_at: MadeAt = None

    @model_validator(mode="after")
    def _one_day(self) -> "WorkoutStart":
        if self.day is not None and self.made_at is not None:
            raise ValueError("Send either a past day or the moment on the device")
        return self


class SetMark(BaseModel):
    model_config = ConfigDict(extra="forbid")

    stage: Index | None = Field(
        default=None,
        description="The stage's position. Omitted (old pages only): `exercise` counts "
        "the exercises of the required stages.",
    )
    exercise: Index = Field(description="The exercise's position in its stage.")
    set: Index
    done: bool


class WorkoutSetsUpdate(BaseModel):
    """Tick sets off (or untick them). Only the listed sets change, so repeating a
    request is safe."""

    model_config = ConfigDict(extra="forbid")

    sets: list[SetMark] = Field(min_length=1, max_length=500)
    made_at: MadeAt = None


class WorkoutUpdate(BaseModel):
    """Change an open workout, finish it, or reopen the program's latest finished
    workout. Send only what changes."""

    model_config = ConfigDict(extra="forbid")

    variant_index: Index | None = Field(
        default=None,
        description="Plan the open workout again, by this variant of the program as it is "
        "now: the short version instead of the full one, or the same variant after an "
        "exercise was edited. The ticks of the exercises that stay are kept.",
    )
    warmup_done: list[Index] | None = Field(
        default=None, max_length=100, description="Old pages only."
    )
    note: str | None = Field(default=None, max_length=NOTE_MAX_LENGTH)
    finished: bool | None = None
    made_at: MadeAt = None


class TodayProgram(BaseModel):
    """One active program on the member's today."""

    program_id: uuid.UUID
    name: str
    weekdays: list[int] = Field(
        description="The program's days: ISO weekdays, 1 = Monday ... 7 = Sunday."
    )
    scheduled: bool = Field(description="Today is one of the program's days.")
    session: WorkoutSessionResponse | None = Field(description="Today's workout, if started.")
    choices: list[WorkoutPlan] = Field(
        description="What can be started today: first the workout whose turn it is, then "
        "the program's other workouts and variants in turn, then the short versions."
    )
    next_date: date = Field(description="The program's next scheduled day after today.")
    progress: ProgramProgress
    break_days: int | None = Field(
        description="Days since the last counted workout, when there were more than 14 and "
        "the member can be offered to make the program easier; null otherwise and once "
        "the member kept it as it is (`POST /programs/{id}/keep`)."
    )
    streak: Streak

    kind: ProgramKind = Field(description="Old pages only.")
    next_workout: PlannedWorkout = Field(description="Old pages only.")
    has_short_version: bool = Field(description="Old pages only.")
    short_workout: PlannedWorkout | None = Field(description="Old pages only.")


class TodayResponse(BaseModel):
    date: Annotated[date, Field(description="The member's today, in the profile's time zone.")]
    programs: list[TodayProgram]


class MissedReason(StrEnum):
    # "I can't": left out of the completion rate, the streak stays.
    SKIPPED_UNABLE = "skipped_unable"
    # "I don't feel like it": a missed day.
    SKIPPED_UNWILLING = "skipped_unwilling"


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
    SKIPPED_UNABLE = "skipped_unable"
    SKIPPED_UNWILLING = "skipped_unwilling"
    # A past scheduled day with no workout and no reason.
    MISSED = "missed"
    # Today or a coming scheduled day with no workout yet.
    PLANNED = "planned"


class CalendarEntry(BaseModel):
    day: date
    program_id: uuid.UUID
    program_name: str
    status: CalendarStatus
    session_id: uuid.UUID | None = Field(description="The logged workout or missed day.")
    workout_name: str | None = Field(
        description="What was done, or what is planned if every workout before it counts; "
        "null for a missed day."
    )
    letter_index: int | None = Field(
        description="The variant's place among those that take turns (0 is A)."
    )
    short: bool = Field(description="The short version was done.")
    done_sets: int = Field(description="Of the required stages; 0 for a day without a workout.")
    total_sets: int

    kind: ProgramKind = Field(description="Old pages only.")
    day_type_name: str | None = Field(description="Old pages only.")
    variant_name: str | None = Field(description="Old pages only.")
    variant_index: int | None = Field(description="Old pages only.")


class CalendarResponse(BaseModel):
    first: date = Field(serialization_alias="from")
    last: date = Field(serialization_alias="to")
    today: date
    entries: list[CalendarEntry] = Field(
        description="Per day and program: logged days of every program, and the active "
        "programs' scheduled days without a workout. Sorted by day."
    )
