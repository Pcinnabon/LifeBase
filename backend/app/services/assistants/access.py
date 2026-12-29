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
    "get_expense_receipts_request": READ,
    "check_expense_receipts": READ,
    "create_expense_transaction": WRITE,
    "update_expense_transaction": WRITE,
    "add_expense_receipt": WRITE,
    "add_expense_receipts": WRITE,
    "add_expense_statement": WRITE,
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

# Operations of the section that are left out on purpose. They take the file of a statement or
# teach the website to read one. An assistant reads the file itself, whatever the bank is, and
# sends only what it has read (`add_expense_statement`): files of members never come from it.
LEFT_OUT = frozenset(
    {
        "upload_expense_statement",
        "check_expense_statement",
        "check_expense_bank",
        "get_expense_bank_request",
        "add_expense_bank",
    }
)

# The assistant's own endpoints: they check the permission of every tool themselves.
OWN_OPERATIONS = frozenset({"list_assistant_tools", "call_assistant_tool"})
