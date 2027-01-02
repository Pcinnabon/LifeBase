"""Which operations of the API an assistant may use, and what permission each needs.

Closed by default: an operation that is not here answers an assistant 403, whatever its
router is. So a new endpoint, another section, the profile or the connections themselves
stay out of reach until somebody writes them down here. `LEFT_OUT` names the operations of
the open sections that are closed on purpose; a test asks for a decision about each of them.
"""

from app.models import AssistantPermission as Permission

_EXPENSES: dict[str, Permission] = {
    # Checks store nothing, so they are reading, though they are sent as POST.
    "get_expense_overview": Permission.EXPENSES_READ,
    "list_expense_transactions": Permission.EXPENSES_READ,
    "get_expense_transaction": Permission.EXPENSES_READ,
    "get_expense_suggestions": Permission.EXPENSES_READ,
    "list_expense_questions": Permission.EXPENSES_READ,
    "list_expense_rules": Permission.EXPENSES_READ,
    "list_expense_categories": Permission.EXPENSES_READ,
    "list_expense_products": Permission.EXPENSES_READ,
    "get_expense_product": Permission.EXPENSES_READ,
    "list_expense_sellers": Permission.EXPENSES_READ,
    "get_expense_seller": Permission.EXPENSES_READ,
    "list_expense_statements": Permission.EXPENSES_READ,
    "list_expense_banks": Permission.EXPENSES_READ,
    "get_expense_receipts_request": Permission.EXPENSES_READ,
    "check_expense_receipts": Permission.EXPENSES_READ,
    "create_expense_transaction": Permission.EXPENSES_WRITE,
    "update_expense_transaction": Permission.EXPENSES_WRITE,
    "add_expense_receipt": Permission.EXPENSES_WRITE,
    "add_expense_receipts": Permission.EXPENSES_WRITE,
    "add_expense_statement": Permission.EXPENSES_WRITE,
    "answer_expense_question": Permission.EXPENSES_WRITE,
    # Takes back what the assistant has just answered: the question is open again.
    "undo_expense_answer": Permission.EXPENSES_WRITE,
    "update_expense_rule": Permission.EXPENSES_WRITE,
    "create_expense_category": Permission.EXPENSES_WRITE,
    "update_expense_category": Permission.EXPENSES_WRITE,
    "update_expense_product": Permission.EXPENSES_WRITE,
    # The other product is gone for good, so it counts as deleting.
    "merge_expense_products": Permission.EXPENSES_DELETE,
    "delete_expense_transaction": Permission.EXPENSES_DELETE,
    "delete_expense_receipt": Permission.EXPENSES_DELETE,
    "delete_expense_statement": Permission.EXPENSES_DELETE,
    "delete_expense_bank": Permission.EXPENSES_DELETE,
    "delete_expense_rule": Permission.EXPENSES_DELETE,
    "delete_expense_category": Permission.EXPENSES_DELETE,
}

_PLAN: dict[str, Permission] = {
    "get_plan_day": Permission.PLAN_READ,
    "get_plan_calendar": Permission.PLAN_READ,
    "list_someday_plan_items": Permission.PLAN_READ,
    "get_plan_item": Permission.PLAN_READ,
    # Changes nothing: it only says where things would fit.
    "draft_plan_day": Permission.PLAN_READ,
    "get_plan_hours": Permission.PLAN_READ,
    "list_plan_chains": Permission.PLAN_READ,
    "create_plan_item": Permission.PLAN_WRITE,
    "plan_title": Permission.PLAN_WRITE,
    "update_plan_item": Permission.PLAN_WRITE,
    "arrange_plan_day": Permission.PLAN_WRITE,
    "finish_plan_item": Permission.PLAN_WRITE,
    "reopen_plan_item": Permission.PLAN_WRITE,
    "skip_plan_item": Permission.PLAN_WRITE,
    "postpone_plan_item": Permission.PLAN_WRITE,
    "answer_plan_item": Permission.PLAN_WRITE,
    "put_plan_hours": Permission.PLAN_WRITE,
    "create_plan_chain": Permission.PLAN_WRITE,
    "put_plan_chain": Permission.PLAN_WRITE,
    "delete_plan_item": Permission.PLAN_DELETE,
    "delete_plan_chain": Permission.PLAN_DELETE,
}

_PERSONAL: dict[str, Permission] = {
    "get_errand_home": Permission.PERSONAL_READ,
    "list_errands": Permission.PERSONAL_READ,
    "get_errand": Permission.PERSONAL_READ,
    "list_errand_labels": Permission.PERSONAL_READ,
    "list_errand_templates": Permission.PERSONAL_READ,
    # The friends an errand can be given to. Friends themselves stay closed.
    "list_plan_people": Permission.PERSONAL_READ,
    "create_errand": Permission.PERSONAL_WRITE,
    "create_errands": Permission.PERSONAL_WRITE,
    "update_errand": Permission.PERSONAL_WRITE,
    "finish_errand": Permission.PERSONAL_WRITE,
    "skip_errand": Permission.PERSONAL_WRITE,
    "reopen_errand": Permission.PERSONAL_WRITE,
    "move_errand": Permission.PERSONAL_WRITE,
    "accept_errand": Permission.PERSONAL_WRITE,
    "decline_errand": Permission.PERSONAL_WRITE,
    "tick_errand_step": Permission.PERSONAL_WRITE,
    "create_errand_label": Permission.PERSONAL_WRITE,
    "update_errand_label": Permission.PERSONAL_WRITE,
    "create_errand_template": Permission.PERSONAL_WRITE,
    "update_errand_template": Permission.PERSONAL_WRITE,
    "delete_errand": Permission.PERSONAL_DELETE,
    "delete_errand_label": Permission.PERSONAL_DELETE,
    "delete_errand_template": Permission.PERSONAL_DELETE,
}

_STORAGE: dict[str, Permission] = {
    "get_storage_overview": Permission.STORAGE_READ,
    "list_stock_items": Permission.STORAGE_READ,
    "get_stock_item": Permission.STORAGE_READ,
    "find_stock_barcode": Permission.STORAGE_READ,
    "list_storage_categories": Permission.STORAGE_READ,
    "list_storage_receipts": Permission.STORAGE_READ,
    "list_storage_rules": Permission.STORAGE_READ,
    "get_shopping_list": Permission.STORAGE_READ,
    "list_storage_orders": Permission.STORAGE_READ,
    "list_recipes": Permission.STORAGE_READ,
    "get_recipe": Permission.STORAGE_READ,
    "list_meals": Permission.STORAGE_READ,
    "create_stock_item": Permission.STORAGE_WRITE,
    "update_stock_item": Permission.STORAGE_WRITE,
    "change_stock_item": Permission.STORAGE_WRITE,
    "check_stock_item": Permission.STORAGE_WRITE,
    "update_stock_movement": Permission.STORAGE_WRITE,
    # Takes one change of an amount back.
    "delete_stock_movement": Permission.STORAGE_WRITE,
    "link_stock_barcode": Permission.STORAGE_WRITE,
    "unlink_stock_barcode": Permission.STORAGE_WRITE,
    "put_away_scanned": Permission.STORAGE_WRITE,
    "create_storage_category": Permission.STORAGE_WRITE,
    "update_storage_category": Permission.STORAGE_WRITE,
    "import_storage_receipts": Permission.STORAGE_WRITE,
    "answer_storage_receipts": Permission.STORAGE_WRITE,
    "reopen_storage_receipt_row": Permission.STORAGE_WRITE,
    "add_to_shopping_list": Permission.STORAGE_WRITE,
    "mark_shopping_row": Permission.STORAGE_WRITE,
    "finish_shopping": Permission.STORAGE_WRITE,
    "create_storage_order": Permission.STORAGE_WRITE,
    "update_storage_order": Permission.STORAGE_WRITE,
    "receive_storage_order": Permission.STORAGE_WRITE,
    "add_recipes": Permission.STORAGE_WRITE,
    "create_meal": Permission.STORAGE_WRITE,
    "update_meal": Permission.STORAGE_WRITE,
    # A dish off a day of the menu: the recipe stays, so it is as easy to put back.
    "delete_meal": Permission.STORAGE_WRITE,
    "cook_meal": Permission.STORAGE_WRITE,
    "uncook_meal": Permission.STORAGE_WRITE,
    "delete_stock_item": Permission.STORAGE_DELETE,
    "delete_storage_category": Permission.STORAGE_DELETE,
    "delete_storage_rule": Permission.STORAGE_DELETE,
    "delete_storage_order": Permission.STORAGE_DELETE,
    "delete_recipe": Permission.STORAGE_DELETE,
}

_WORKOUTS: dict[str, Permission] = {
    "list_programs": Permission.WORKOUTS_READ,
    "get_program": Permission.WORKOUTS_READ,
    "get_program_request": Permission.WORKOUTS_READ,
    "get_program_update_request": Permission.WORKOUTS_READ,
    "check_program": Permission.WORKOUTS_READ,
    "get_workouts_today": Permission.WORKOUTS_READ,
    "list_workout_sessions": Permission.WORKOUTS_READ,
    "get_workout_session": Permission.WORKOUTS_READ,
    "get_workout_calendar": Permission.WORKOUTS_READ,
    "get_workout_stats": Permission.WORKOUTS_READ,
    "start_program": Permission.WORKOUTS_WRITE,
    "update_program": Permission.WORKOUTS_WRITE,
    "keep_program": Permission.WORKOUTS_WRITE,
    "archive_program": Permission.WORKOUTS_WRITE,
    "restore_program": Permission.WORKOUTS_WRITE,
    "start_workout": Permission.WORKOUTS_WRITE,
    "update_workout_session": Permission.WORKOUTS_WRITE,
    "mark_workout_sets": Permission.WORKOUTS_WRITE,
    "mark_missed_days": Permission.WORKOUTS_WRITE,
    "delete_program": Permission.WORKOUTS_DELETE,
    "delete_workout_session": Permission.WORKOUTS_DELETE,
}

_HEALTH: dict[str, Permission] = {
    "list_body_weights": Permission.HEALTH_READ,
    "get_body_weight_goal": Permission.HEALTH_READ,
    "get_body_weight_stats": Permission.HEALTH_READ,
    "put_body_weight": Permission.HEALTH_WRITE,
    "put_body_weight_goal": Permission.HEALTH_WRITE,
    "delete_body_weight": Permission.HEALTH_DELETE,
    "delete_body_weight_goal": Permission.HEALTH_DELETE,
}

# The terms of TMDB forbid its data to AI applications: what of an entry may be told is
# decided in watchlists.py, for every answer of these operations.
_WATCHLIST: dict[str, Permission] = {
    "list_watchlists": Permission.WATCHLIST_READ,
    "list_watchlist_labels": Permission.WATCHLIST_READ,
    "list_titles": Permission.WATCHLIST_READ,
    "get_title": Permission.WATCHLIST_READ,
    "create_watchlist": Permission.WATCHLIST_WRITE,
    "update_watchlist": Permission.WATCHLIST_WRITE,
    "create_title": Permission.WATCHLIST_WRITE,
    "update_title": Permission.WATCHLIST_WRITE,
    "rate_title": Permission.WATCHLIST_WRITE,
    "remove_title_rating": Permission.WATCHLIST_WRITE,
    "create_watchlist_label": Permission.WATCHLIST_WRITE,
    "update_label": Permission.WATCHLIST_WRITE,
    "delete_title": Permission.WATCHLIST_DELETE,
    "delete_label": Permission.WATCHLIST_DELETE,
}

OPERATIONS: dict[str, Permission] = {
    **_EXPENSES,
    **_PLAN,
    **_PERSONAL,
    **_STORAGE,
    **_WORKOUTS,
    **_HEALTH,
    **_WATCHLIST,
}

# The sections a key may also ask without a tool. The others are open only through the tools,
# which leave out what is not for an assistant and ask about what reaches other people.
DIRECT = frozenset({"expenses"})

# Operations of the open sections that are left out on purpose.
LEFT_OUT = frozenset(
    {
        # They take the file of a statement or teach the website to read one. An assistant reads
        # the file itself, whatever the bank is, and sends only what it has read
        # (`add_expense_statement`): files of members never come from it.
        "upload_expense_statement",
        "check_expense_statement",
        "check_expense_bank",
        "get_expense_bank_request",
        "add_expense_bank",
        # Copy and paste, for an assistant that is not connected.
        "get_errands_request",
        "check_errands",
        "get_recipes_request",
        "check_recipes",
        # Photos are files, too.
        "upload_stock_photo",
        "delete_stock_photo",
        "get_stock_photo",
        # They only fill in a form of the website.
        "suggest_stock_minimum",
        "get_stock_hint",
        # Who keeps the storage together is for the people themselves.
        "get_household",
        "create_household_invite",
        "get_household_invite",
        "join_household",
        "leave_household",
        # For the editor of the website.
        "list_program_samples",
        "get_former_definition",
        # Says nothing that the list does not.
        "get_watchlist",
        # Everybody's watchlist, and who is in it.
        "delete_watchlist",
        "list_watchlist_members",
        "remove_watchlist_member",
        "transfer_watchlist_ownership",
        "list_watchlist_invites",
        "create_watchlist_invite",
        "revoke_watchlist_invite",
        "list_people_to_invite",
        "find_person_to_invite",
        "invite_person_to_watchlist",
        "revoke_watchlist_invitation",
        # What others think of a title, and the data of TMDB.
        "list_title_ratings",
        "list_genres",
        "search_media",
    }
)

# The assistant's own endpoints: they check the permission of every tool themselves.
OWN_OPERATIONS = frozenset({"list_assistant_tools", "call_assistant_tool"})
