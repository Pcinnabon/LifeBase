"""Putting items without an hour into the free time of a day. A plain algorithm: the same
day always gives the same answer, and nothing here reads the database. Minutes are from
the member's local midnight."""

import uuid
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from app.models.planner import MINUTES_IN_DAY, PlanImportance, PlanPlace, PlanWindow

# The parts of the day.
WINDOWS = {
    PlanWindow.ANY: (0, MINUTES_IN_DAY),
    PlanWindow.MORNING: (0, 12 * 60),
    PlanWindow.DAY: (12 * 60, 18 * 60),
    PlanWindow.EVENING: (18 * 60, MINUTES_IN_DAY),
}
# Rest and getting ready between two things.
PAUSE = 10
# Starts are round: 14:05 is shown as 14:05, but offered as 14:15.
STEP = 15
# A shorter hole is not offered as free time.
MIN_GAP = 15
IMPORTANCE = {PlanImportance.HIGH: 0, PlanImportance.NORMAL: 1, PlanImportance.LOW: 2}


@dataclass(frozen=True)
class Span:
    start: int
    end: int
    place: PlanPlace = PlanPlace.ANY


@dataclass(frozen=True)
class Candidate:
    id: uuid.UUID
    duration: int
    window: PlanWindow
    importance: PlanImportance
    place: PlanPlace
    # Days until it is due, 0 for today; None without a due day.
    due_in: int | None
    # Planned for this very day, not taken from "some day".
    today: bool = True


@dataclass(frozen=True)
class Placement:
    id: uuid.UUID
    start: int


def free_spans(busy: Iterable[Span], first: int, last: int) -> list[Span]:
    """What is left between `first` and `last`."""
    free: list[Span] = []
    at = first
    for span in sorted(busy, key=lambda one: (one.start, one.end)):
        if span.end <= at:
            continue
        if span.start >= last:
            break
        if span.start > at:
            free.append(Span(at, span.start))
        at = span.end
    if at < last:
        free.append(Span(at, last))
    return free


def _round_up(minute: int) -> int:
    return -(-minute // STEP) * STEP


def urgency(one: Candidate) -> tuple[bool, bool, int, int, int]:
    """What goes first: due today, planned for today, important, due sooner, longer."""
    due = MINUTES_IN_DAY if one.due_in is None else one.due_in
    return (due > 0, not one.today, IMPORTANCE[one.importance], due, -one.duration)


def slot_for(one: Candidate, busy: Sequence[Span], first: int, last: int) -> int | None:
    """Where it fits: in its part of the day; one errand in the city next to another."""
    opens, closes = WINDOWS[one.window]
    starts = []
    for span in free_spans(busy, first, last):
        # A pause after what stands before it, and before what comes after.
        after = any(other.end == span.start for other in busy)
        before = any(other.start == span.end for other in busy)
        start = _round_up(max(span.start + (PAUSE if after else 0), opens))
        if start + one.duration <= min(span.end - (PAUSE if before else 0), closes):
            starts.append((start, span))
    if not starts:
        return None
    if one.place is PlanPlace.CITY:
        for start, span in starts:
            if any(o.place is PlanPlace.CITY and o.end == span.start for o in busy):
                return start
    return starts[0][0]


def arrange(
    candidates: Iterable[Candidate], busy: Iterable[Span], first: int, last: int
) -> tuple[list[Placement], list[uuid.UUID]]:
    """Places the candidates one by one, the most urgent first. Returns the places in the
    order of the day, and what did not fit."""
    taken = list(busy)
    placed: list[Placement] = []
    left: list[uuid.UUID] = []
    for one in sorted(candidates, key=urgency):
        start = slot_for(one, taken, first, last)
        if start is None:
            left.append(one.id)
        else:
            taken.append(Span(start, start + one.duration, one.place))
            placed.append(Placement(one.id, start))
    return sorted(placed, key=lambda one: one.start), left
