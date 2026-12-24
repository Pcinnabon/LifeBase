"""What the website's old Workouts pages read: the shape of format 1. The new pages
(roadmap step 11.5, part 2) replace them, and then this module goes away together with
`services/old_pages.py` and every field described as "Old pages only"."""

from datetime import date
from enum import StrEnum

from pydantic import BaseModel, Field

from app.schemas.former_programs import Load, WarmupItem


class ProgramKind(StrEnum):
    PROGRAM = "program"
    # A checklist: one workout without an end, stages or several sets.
    PRACTICE = "practice"


class PlanPlace(BaseModel):
    """Where a workout stands in its program."""

    sequence: int = Field(description="Which workout of the program it is, from 0.")
    week: int = Field(description="The program week, from 1.")
    workout_in_week: int = Field(description="The workout's place in its week, from 1.")
    phase_index: int
    phase_name: str
    day_type_index: int
    day_type_name: str
    variant_index: int
    variant_name: str


class UpcomingWorkout(PlanPlace):
    """A coming workout of an active program on its next scheduled day."""

    date: date


class PlanPosition(BaseModel):
    """The member's position in a program."""

    completed_workouts: int
    sequence: int
    week: int
    workout_in_week: int
    phase_index: int
    phase_name: str


class PlannedExercise(BaseModel):
    name: str
    tip: str
    load: Load


class PlannedWorkout(PlanPlace):
    """A workout as the program plans it: the stages that do not count as a warmup
    checklist, the others as exercises with one load."""

    phase_note: str
    focus: str
    warmup: list[WarmupItem]
    exercises: list[PlannedExercise]


class PracticeVersion(StrEnum):
    FULL = "full"
    SHORT = "short"


class WorkoutSetResponse(BaseModel):
    exercise: int = Field(description="The exercise's position in `planned.exercises`.")
    set: int = Field(description="The set's position, from 0.")
    done: bool
