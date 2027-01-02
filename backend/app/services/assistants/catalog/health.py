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
        "place of the first. `moved_from` corrects a wrong day.",
    ),
    over("health_set_goal", "put_body_weight_goal", "Set the goal weight, in kilograms."),
)
