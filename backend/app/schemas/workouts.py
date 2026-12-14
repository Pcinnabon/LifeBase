"""Logged workouts and the plan through the API.

A workout of a program is started on a day (the member's "today"), its sets and warmup
items are ticked off, and it is finished: it counts when at least 70% of its sets are
done (status `done`), otherwise it is repeated next time (status `partial`). An open
workout is finished on its own once its day is over.
"""

import uuid
from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.models import WorkoutStatus
from app.models.workout import NOTE_MAX_LENGTH
from app.schemas.pagination import PageInfo
from app.schemas.programs import Load, PlanPlace, WarmupItem

Index = Annotated[int, Field(ge=0, le=1000)]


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


class WorkoutStart(BaseModel):
    """Start today's workout of a program: the next one the plan waits for."""

    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID = Field(
        description="Chosen by the client, so sending the same start twice is safe."
    )
    program_id: uuid.UUID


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


class WorkoutUpdate(BaseModel):
    """Change an open workout's warmup or note, finish it, or reopen the program's latest
    finished workout. Send only what changes."""

    model_config = ConfigDict(extra="forbid")

    warmup_done: list[Index] | None = Field(default=None, max_length=100)
    note: str | None = Field(default=None, max_length=NOTE_MAX_LENGTH)
    finished: bool | None = None


class TodayProgram(BaseModel):
    """One active program on the member's today."""

    program_id: uuid.UUID
    name: str
    scheduled: bool = Field(description="Today is one of the program's days.")
    session: WorkoutSessionResponse | None = Field(description="Today's workout, if started.")
    next_workout: PlannedWorkout = Field(
        description="The workout the plan waits for: what starting a workout now gives."
    )
    next_date: date = Field(description="The program's next scheduled day after today.")


class TodayResponse(BaseModel):
    date: Annotated[date, Field(description="The member's today, in the profile's time zone.")]
    programs: list[TodayProgram]
