"""Which operations of the API an assistant may use, and how.

Closed by default: an operation that is not here answers an assistant 403, whatever its
router is. So a new endpoint, the rest of the profile or the connections themselves stay out
of reach until somebody writes them down here. `LEFT_OUT` names the operations of the sections
that are closed on purpose; a test asks for a decision about each of them.

A member lets their assistant into LifeBase as a whole or not at all: what they can do in the
sections, it can do too. There are two limits, and both hold for every operation here:

- a section the member has switched off is closed (`Access.area`);
- what cannot be taken back, or reaches other people, waits for the member's yes (`Kind.ASKS`).
"""

from dataclasses import dataclass
from enum import StrEnum

from app.models import Section

# Parts of LifeBase that are no section and cannot be switched off: the plan of the day, and
# the few things of the profile an assistant may do.
PLAN = "plan"
PROFILE = "profile"
ALWAYS_OPEN = frozenset({PLAN, PROFILE})


class Kind(StrEnum):
    READS = "reads"
    CHANGES = "changes"
    # Only after the member has seen what will happen and said yes.
    ASKS = "asks"


@dataclass(frozen=True)
class Access:
    # A section by its id, or one of `ALWAYS_OPEN`.
    area: str
    kind: Kind


_EXPENSES: dict[str, Kind] = {
    # Checks store nothing, so they are reading, though they are sent as POST.
    "get_expense_overview": Kind.READS,
    "list_expense_transactions": Kind.READS,
    "get_expense_transaction": Kind.READS,
    "get_expense_suggestions": Kind.READS,
    "list_expense_questions": Kind.READS,
    "list_expense_rules": Kind.READS,
    "list_expense_categories": Kind.READS,
    "list_expense_products": Kind.READS,
    "get_expense_product": Kind.READS,
    "list_expense_sellers": Kind.READS,
    "get_expense_seller": Kind.READS,
    "list_expense_statements": Kind.READS,
    "list_expense_banks": Kind.READS,
    "get_expense_receipts_request": Kind.READS,
    "check_expense_receipts": Kind.READS,
    "create_expense_transaction": Kind.CHANGES,
    "update_expense_transaction": Kind.CHANGES,
    "add_expense_receipt": Kind.CHANGES,
    "add_expense_receipts": Kind.CHANGES,
    "add_expense_statement": Kind.CHANGES,
    "answer_expense_question": Kind.CHANGES,
    # Takes back what the assistant has just answered: the question is open again.
    "undo_expense_answer": Kind.CHANGES,
    "update_expense_rule": Kind.CHANGES,
    "create_expense_category": Kind.CHANGES,
    "update_expense_category": Kind.CHANGES,
    "update_expense_product": Kind.CHANGES,
    # The other product is gone for good.
    "merge_expense_products": Kind.ASKS,
    "delete_expense_transaction": Kind.ASKS,
    "delete_expense_receipt": Kind.ASKS,
    "delete_expense_statement": Kind.ASKS,
    "delete_expense_bank": Kind.ASKS,
    "delete_expense_rule": Kind.ASKS,
    "delete_expense_category": Kind.ASKS,
}

_PLAN: dict[str, Kind] = {
    "get_plan_day": Kind.READS,
    "get_plan_calendar": Kind.READS,
    "list_someday_plan_items": Kind.READS,
    "get_plan_item": Kind.READS,
    # Changes nothing: it only says where things would fit.
    "draft_plan_day": Kind.READS,
    "get_plan_hours": Kind.READS,
    # The friends something can be given to. Friends themselves stay closed.
    "list_plan_people": Kind.READS,
    "create_plan_item": Kind.CHANGES,
    "plan_title": Kind.CHANGES,
    "update_plan_item": Kind.CHANGES,
    "arrange_plan_day": Kind.CHANGES,
    "finish_plan_item": Kind.CHANGES,
    "reopen_plan_item": Kind.CHANGES,
    "skip_plan_item": Kind.CHANGES,
    "postpone_plan_item": Kind.CHANGES,
    # The friend who handed it over sees the answer at once.
    "answer_plan_item": Kind.ASKS,
    "put_plan_hours": Kind.CHANGES,
    "delete_plan_item": Kind.ASKS,
}

_PERSONAL: dict[str, Kind] = {
    "get_errand_home": Kind.READS,
    "list_errands": Kind.READS,
    "get_errand": Kind.READS,
    "list_errand_labels": Kind.READS,
    "list_errand_templates": Kind.READS,
    "create_errand": Kind.CHANGES,
    "create_errands": Kind.CHANGES,
    "update_errand": Kind.CHANGES,
    "finish_errand": Kind.CHANGES,
    "skip_errand": Kind.CHANGES,
    "reopen_errand": Kind.CHANGES,
    "move_errand": Kind.CHANGES,
    # As with the plan, a friend sees the answer.
    "accept_errand": Kind.ASKS,
    "decline_errand": Kind.ASKS,
    "tick_errand_step": Kind.CHANGES,
    "create_errand_label": Kind.CHANGES,
    "update_errand_label": Kind.CHANGES,
    "create_errand_template": Kind.CHANGES,
    "update_errand_template": Kind.CHANGES,
    "delete_errand": Kind.ASKS,
    "delete_errand_label": Kind.ASKS,
    "delete_errand_template": Kind.ASKS,
}

_STORAGE: dict[str, Kind] = {
    "get_storage_overview": Kind.READS,
    "list_stock_items": Kind.READS,
    "get_stock_item": Kind.READS,
    "find_stock_barcode": Kind.READS,
    "list_storage_categories": Kind.READS,
    "list_storage_receipts": Kind.READS,
    "list_storage_rules": Kind.READS,
    "get_shopping_list": Kind.READS,
    "list_storage_orders": Kind.READS,
    "list_recipes": Kind.READS,
    "get_recipe": Kind.READS,
    "list_meals": Kind.READS,
    # Who keeps the storage together: everybody sees what is changed there.
    "get_household": Kind.READS,
    "create_stock_item": Kind.CHANGES,
    "update_stock_item": Kind.CHANGES,
    "change_stock_item": Kind.CHANGES,
    "check_stock_item": Kind.CHANGES,
    "update_stock_movement": Kind.CHANGES,
    # Takes one change of an amount back.
    "delete_stock_movement": Kind.CHANGES,
    "link_stock_barcode": Kind.CHANGES,
    "unlink_stock_barcode": Kind.CHANGES,
    "put_away_scanned": Kind.CHANGES,
    "create_storage_category": Kind.CHANGES,
    "update_storage_category": Kind.CHANGES,
    "import_storage_receipts": Kind.CHANGES,
    "answer_storage_receipts": Kind.CHANGES,
    "reopen_storage_receipt_row": Kind.CHANGES,
    "add_to_shopping_list": Kind.CHANGES,
    "mark_shopping_row": Kind.CHANGES,
    "finish_shopping": Kind.CHANGES,
    "create_storage_order": Kind.CHANGES,
    "update_storage_order": Kind.CHANGES,
    "receive_storage_order": Kind.CHANGES,
    "add_recipes": Kind.CHANGES,
    "create_meal": Kind.CHANGES,
    "update_meal": Kind.CHANGES,
    # A dish off a day of the menu: the recipe stays, so it is as easy to put back.
    "delete_meal": Kind.CHANGES,
    "cook_meal": Kind.CHANGES,
    "uncook_meal": Kind.CHANGES,
    "delete_stock_item": Kind.ASKS,
    "delete_storage_category": Kind.ASKS,
    "delete_storage_rule": Kind.ASKS,
    "delete_storage_order": Kind.ASKS,
    "delete_recipe": Kind.ASKS,
}

_WORKOUTS: dict[str, Kind] = {
    "list_programs": Kind.READS,
    "get_program": Kind.READS,
    "get_program_request": Kind.READS,
    "get_program_update_request": Kind.READS,
    "check_program": Kind.READS,
    "get_workouts_today": Kind.READS,
    "list_workout_sessions": Kind.READS,
    "get_workout_session": Kind.READS,
    "get_workout_calendar": Kind.READS,
    "get_workout_stats": Kind.READS,
    "start_program": Kind.CHANGES,
    "update_program": Kind.CHANGES,
    "keep_program": Kind.CHANGES,
    "archive_program": Kind.CHANGES,
    "restore_program": Kind.CHANGES,
    "start_workout": Kind.CHANGES,
    "update_workout_session": Kind.CHANGES,
    "mark_workout_sets": Kind.CHANGES,
    "mark_missed_days": Kind.CHANGES,
    "delete_program": Kind.ASKS,
    "delete_workout_session": Kind.ASKS,
}

_HEALTH: dict[str, Kind] = {
    "list_body_weights": Kind.READS,
    "get_body_weight_goal": Kind.READS,
    "get_body_weight_stats": Kind.READS,
    "put_body_weight": Kind.CHANGES,
    "put_body_weight_goal": Kind.CHANGES,
    "delete_body_weight": Kind.ASKS,
    "delete_body_weight_goal": Kind.ASKS,
}

# The terms of TMDB forbid its data to AI applications: what of an entry may be told is
# decided in answers.py, for every answer of these operations.
_WATCHLIST: dict[str, Kind] = {
    "list_watchlists": Kind.READS,
    "list_watchlist_labels": Kind.READS,
    "list_watchlist_members": Kind.READS,
    "list_titles": Kind.READS,
    "get_title": Kind.READS,
    "create_watchlist": Kind.CHANGES,
    "update_watchlist": Kind.CHANGES,
    "create_title": Kind.CHANGES,
    "update_title": Kind.CHANGES,
    "rate_title": Kind.CHANGES,
    "remove_title_rating": Kind.CHANGES,
    "create_watchlist_label": Kind.CHANGES,
    "update_label": Kind.CHANGES,
    "delete_watchlist": Kind.ASKS,
    "delete_title": Kind.ASKS,
    "delete_label": Kind.ASKS,
}

_PROFILE: dict[str, Kind] = {
    "list_reminders": Kind.READS,
    "update_reminder": Kind.CHANGES,
    "reset_reminder": Kind.CHANGES,
    # Only the list of sections: `switch_section` sends nothing else of the profile.
    "update_current_user": Kind.ASKS,
    # Goes to the people who run the server, with the name of the member.
    "send_feedback": Kind.ASKS,
}

OPERATIONS: dict[str, Access] = {
    operation: Access(area, kind)
    for area, kinds in (
        (Section.EXPENSES, _EXPENSES),
        (PLAN, _PLAN),
        (Section.PERSONAL, _PERSONAL),
        (Section.STORAGE, _STORAGE),
        (Section.WORKOUTS, _WORKOUTS),
        (Section.HEALTH, _HEALTH),
        (Section.WATCHLIST, _WATCHLIST),
        (PROFILE, _PROFILE),
    )
    for operation, kind in kinds.items()
}

# Operations of the sections that are left out on purpose.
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
        # Pairs one after another are gone; the API keeps their addresses for a while.
        "list_plan_chains",
        "create_plan_chain",
        "put_plan_chain",
        "delete_plan_chain",
        # They only fill in a form of the website.
        "suggest_stock_minimum",
        "get_stock_hint",
        # Who keeps the storage together is for the people themselves to change.
        "create_household_invite",
        "get_household_invite",
        "join_household",
        "leave_household",
        # For the editor of the website.
        "list_program_samples",
        "get_former_definition",
        # Says nothing that the list does not.
        "get_watchlist",
        # Who is in a watchlist is for the people themselves to change, too.
        "remove_watchlist_member",
        "transfer_watchlist_ownership",
        "list_watchlist_invites",
        "create_watchlist_invite",
        "revoke_watchlist_invite",
        "list_people_to_invite",
        "find_person_to_invite",
        "invite_person_to_watchlist",
        "revoke_watchlist_invitation",
        # An entry has the marks of everybody already.
        "list_title_ratings",
        # The data of TMDB.
        "list_genres",
        "search_media",
        # What is open now has names of records in it, also of movies; each section tells it itself.
        "list_open_reminders",
        "answer_reminder",
        "take_back_reminder_answer",
    }
)

# The assistant's own endpoints: they check every tool themselves.
OWN_OPERATIONS = frozenset({"list_assistant_tools", "call_assistant_tool"})
