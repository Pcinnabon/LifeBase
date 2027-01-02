"""The tools of Health: body weight and its goal."""

from app.services.assistants.tool import Tool, over

HEALTH: tuple[Tool, ...] = (
    over("health_weights", "list_body_weights", "Body weights by day, the newest first."),
    over(
        "health_stats",
        "get_body_weight_stats",
        "Body weight over a period: the change, the lowest and the highest, how far the goal is.",
    ),
    over("health_goal", "get_body_weight_goal", "The goal weight; 404 when there is none."),
    over(
        "health_log_weight",
        "put_body_weight",
        "Write down the weight of a day, in kilograms. A second one of the same day takes the "
        "place of the first. Written for a wrong day, it is written for the right one and the "
        "wrong one is deleted with `delete`.",
        # It deletes the weight of that day without a word.
        hides=frozenset({"moved_from"}),
    ),
    over("health_set_goal", "put_body_weight_goal", "Set the goal weight, in kilograms."),
)
