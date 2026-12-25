"""Free time and placing items into it. Pure functions, minutes from midnight."""

import uuid
from typing import Any

import pytest

from app.models.planner import PlanImportance, PlanPlace, PlanWindow
from app.services.planner.arrange import Candidate, Span, arrange, free_spans, slot_for

MORNING, EVENING = 8 * 60, 23 * 60
WORK = Span(10 * 60, 19 * 60)


def one(duration: int = 30, **values: Any) -> Candidate:
    defaults: dict[str, Any] = {
        "id": uuid.uuid4(),
        "duration": duration,
        "window": PlanWindow.ANY,
        "importance": PlanImportance.NORMAL,
        "place": PlanPlace.ANY,
        "due_in": None,
    }
    return Candidate(**{**defaults, **values})


def test_free_time_is_what_is_left() -> None:
    busy = [Span(600, 660), Span(630, 700), Span(480, 500), Span(1300, 1500)]

    assert free_spans(busy, 480, 1380) == [Span(500, 600), Span(700, 1300)]
    assert free_spans([], 480, 1380) == [Span(480, 1380)]
    assert free_spans([Span(0, 1440)], 480, 1380) == []


def test_a_pause_stands_between_two_things() -> None:
    # 08:00-10:00 is free before work: with the pause before it an hour and fifty fit.
    assert slot_for(one(110), [WORK], MORNING, EVENING) == MORNING
    # Two hours do not, so it goes after work, ten minutes and up to a round quarter.
    assert slot_for(one(120), [WORK], MORNING, EVENING) == 19 * 60 + 15


@pytest.mark.parametrize(
    ("window", "start"),
    [
        (PlanWindow.MORNING, 8 * 60),
        (PlanWindow.DAY, 12 * 60),
        (PlanWindow.EVENING, 18 * 60),
        (PlanWindow.ANY, 8 * 60),
    ],
)
def test_a_part_of_the_day_is_kept(window: PlanWindow, start: int) -> None:
    assert slot_for(one(window=window), [], MORNING, EVENING) == start


def test_a_part_of_the_day_that_is_taken_leaves_it_out() -> None:
    placed, left = arrange([one(window=PlanWindow.DAY)], [WORK], MORNING, EVENING)

    assert placed == []
    assert len(left) == 1


def test_urgent_things_go_first() -> None:
    plain, important = one(60), one(60, importance=PlanImportance.HIGH)
    due, someday = one(60, due_in=0), one(60, importance=PlanImportance.HIGH, today=False)

    placed, left = arrange([someday, plain, important, due], [], MORNING, EVENING)

    assert [item.id for item in placed] == [due.id, important.id, plain.id, someday.id]
    assert [item.start for item in placed] == [480, 555, 630, 705]
    assert left == []


def test_what_does_not_fit_is_named() -> None:
    long, short = one(300, importance=PlanImportance.HIGH), one(45)

    placed, left = arrange([long, short], [WORK], MORNING, EVENING)

    assert left == [long.id]
    assert [item.id for item in placed] == [short.id]


def test_two_errands_in_the_city_stand_together() -> None:
    shop = Span(20 * 60, 20 * 60 + 50, PlanPlace.CITY)

    assert slot_for(one(20, place=PlanPlace.CITY), [shop], MORNING, EVENING) == 21 * 60
    assert slot_for(one(20, place=PlanPlace.HOME), [shop], MORNING, EVENING) == MORNING


def test_the_same_day_gives_the_same_answer() -> None:
    items = [one(30), one(30), one(45, place=PlanPlace.CITY)]

    assert arrange(items, [WORK], MORNING, EVENING) == arrange(items, [WORK], MORNING, EVENING)
