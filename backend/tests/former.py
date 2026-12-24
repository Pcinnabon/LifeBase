"""Made-up documents of format 1: a program with phases and a practice. Members keep such
files, the migration converts them, and the old pages still send them."""

from typing import Any


def former_program(name: str = "Demo program") -> dict[str, Any]:
    """A small valid program: two phases, two day types, two variants of the first."""
    return {
        "format": "lifebase.program",
        "version": 1,
        "name": name,
        "description": "Made-up program for tests.",
        "workouts_per_week": 3,
        "phases": [
            {"name": "Start", "note": "Learn the moves.", "weeks": 2},
            {"name": "Growth", "weeks": 4},
        ],
        "day_types": [
            {
                "name": "Day A",
                "focus": "upper body",
                "warmup": [
                    {"name": "Arm circles", "dose": {"reps_min": 10, "per_side": True}},
                ],
                "variants": [
                    {
                        "name": "Classic",
                        "warmup": [{"name": "Light push-ups", "dose": {"reps_min": 5}}],
                        "exercises": [
                            {
                                "name": "Push-ups",
                                "tip": "Body in one line.",
                                "loads": [
                                    {"sets": 2, "reps_min": 6, "reps_max": 8, "note": "bench"},
                                    {"sets": 3, "reps_min": 8, "reps_max": 10},
                                ],
                            },
                            {
                                "name": "Plank",
                                "loads": [
                                    {"sets": 2, "duration_seconds": 20, "rest_seconds": 45},
                                    {"sets": 3, "duration_seconds": 40},
                                ],
                            },
                        ],
                    },
                    {
                        "name": "Wide grip",
                        "exercises": [
                            {
                                "name": "Dumbbell row",
                                "loads": [
                                    {"sets": 2, "reps_min": 10, "weight_kg": 5, "per_side": True},
                                    {"sets": 3, "reps_min": 10, "weight_kg": 7.5, "per_side": True},
                                ],
                            }
                        ],
                    },
                ],
            },
            {
                "name": "Day B",
                "variants": [
                    {
                        "name": "Legs",
                        "exercises": [
                            {
                                "name": "Squats",
                                "loads": [
                                    {"sets": 2, "reps_min": 10},
                                    {"sets": 3, "reps_min": 12},
                                ],
                            }
                        ],
                    }
                ],
            },
        ],
    }


def former_practice(*, short: bool = True) -> dict[str, Any]:
    items = [{"name": f"Item {number}", "dose": {"reps_min": 10}} for number in range(1, 10)] + [
        {"name": "Plank", "dose": {"duration_seconds": 30}}
    ]
    document: dict[str, Any] = {
        "format": "lifebase.practice",
        "version": 1,
        "name": "Demo practice",
        "items": items,
    }
    if short:
        document["short_items"] = items[:3]
    return document
