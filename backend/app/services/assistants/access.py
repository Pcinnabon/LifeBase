"""Which operations of the API an assistant may use, and what permission each needs.

Closed by default: an operation that is not here answers an assistant 403, whatever its
router is. So a new endpoint, another section, the profile or the connections themselves
stay out of reach until somebody writes them down here.
"""

from app.models import AssistantPermission

READ = AssistantPermission.EXPENSES_READ
WRITE = AssistantPermission.EXPENSES_WRITE
DELETE = AssistantPermission.EXPENSES_DELETE

# Checks store nothing, so they are reading, though they are sent as POST.
OPERATIONS: dict[str, AssistantPermission] = {
    "get_expense_overview": READ,
    "list_expense_transactions": READ,
    "get_expense_transaction": READ,
    "get_expense_suggestions": READ,
    "list_expense_questions": READ,
    "list_expense_rules": READ,
    "list_expense_categories": READ,
    "list_expense_products": READ,
    "get_expense_product": READ,
    "list_expense_sellers": READ,
    "get_expense_seller": READ,
    "list_expense_statements": READ,
    "list_expense_banks": READ,
    "get_expense_bank_request": READ,
    "get_expense_receipts_request": READ,
    "check_expense_receipts": READ,
    "check_expense_statement": READ,
    "check_expense_bank": READ,
    "list_expense_waiting_statements": READ,
    "read_expense_waiting_statement": READ,
    "check_expense_waiting_statement": READ,
    "check_expense_waiting_bank": READ,
    "create_expense_transaction": WRITE,
    "update_expense_transaction": WRITE,
    "add_expense_receipt": WRITE,
    "add_expense_receipts": WRITE,
    "upload_expense_statement": WRITE,
    "keep_expense_waiting_statement": WRITE,
    "add_expense_waiting_statement": WRITE,
    # The file is a copy that would be gone in a day anyway.
    "drop_expense_waiting_statement": WRITE,
    "add_expense_bank": WRITE,
    "answer_expense_question": WRITE,
    # Takes back what the assistant has just answered: the question is open again.
    "undo_expense_answer": WRITE,
    "update_expense_rule": WRITE,
    "create_expense_category": WRITE,
    "update_expense_category": WRITE,
    "update_expense_product": WRITE,
    # The other product is gone for good, so it counts as deleting.
    "merge_expense_products": DELETE,
    "delete_expense_transaction": DELETE,
    "delete_expense_receipt": DELETE,
    "delete_expense_statement": DELETE,
    "delete_expense_bank": DELETE,
    "delete_expense_rule": DELETE,
    "delete_expense_category": DELETE,
}

# The assistant's own endpoints: they check the permission of every tool themselves.
OWN_OPERATIONS = frozenset({"list_assistant_tools", "call_assistant_tool"})

# All a pass for sending files opens (see `connections.issue_upload_pass`).
UPLOAD_OPERATION = "keep_expense_waiting_statement"
