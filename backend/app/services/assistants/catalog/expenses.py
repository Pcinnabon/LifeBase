"""The tools of Expenses."""

from typing import TYPE_CHECKING

from app.models import AssistantPermission
from app.services.assistants.tool import CONFIRM, Arguments, Result, Tool, over, takes, text

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


async def _merge(call: "Call", arguments: Arguments) -> Result:
    stays, goes = str(arguments.get("product_id")), str(arguments.get("other_id"))
    found = []
    for product_id in (stays, goes):
        product = await call.request("get_expense_product", {"product_id": product_id})
        if product.is_error:
            return product
        found.append({key: one for key, one in product.data.items() if key != "history"})
    shown = {"merged": False, "stays": found[0], "goes": found[1]}
    if question := call.question(f"merge:{stays}:{goes}", arguments.get("confirm"), shown):
        return question
    both = {"product_id": stays, "other_id": goes}
    done = await call.confirmed("merge_expense_products", both)
    return done if done.is_error else Result(200, {"merged": True})


EXPENSES: tuple[Tool, ...] = (
    over(
        "get_overview",
        "get_expense_overview",
        "A month at a glance: spent and earned, by category with limits, by day, against the "
        "month before, monthly payments, how many questions are open.",
    ),
    over(
        "list_transactions",
        "list_expense_transactions",
        "Purchases, income and transfers, the newest first. Filter by month, kind, category, "
        "shop (`key`) or words (`q`). `total` says how many there are in all pages.",
    ),
    over(
        "get_transaction",
        "get_expense_transaction",
        "One transaction with its receipt and products.",
    ),
    over(
        "add_transaction",
        "create_expense_transaction",
        "Write down one purchase or income by hand. Not for receipts and statements: they "
        "have tools of their own.",
    ),
    over(
        "update_transaction",
        "update_expense_transaction",
        "Correct a transaction: its kind, category, name or note; the date and the sum only "
        "of one written by hand. `remember` teaches the section for the same shop, `past` "
        "changes earlier ones too: use them only when the member wants that.",
    ),
    over(
        "list_questions",
        "list_expense_questions",
        "What the section does not know: transfers to people, unknown operations, new shops.",
    ),
    over(
        "answer_question",
        "answer_expense_question",
        "Answer one question by its `key`. The answer is remembered for the next ones unless "
        "`remember` is false. Ask the member about people and transfers, never guess them.",
    ),
    over("undo_answer", "undo_expense_answer", "Take an answer back: its question is open again."),
    over("list_rules", "list_expense_rules", "What the section has learned from answers."),
    over("update_rule", "update_expense_rule", "Change a remembered answer."),
    over(
        "list_categories",
        "list_expense_categories",
        "Categories with their monthly limits. `name` is null for a starting one: use `code`.",
    ),
    over("add_category", "create_expense_category", "Add a category."),
    over("update_category", "update_expense_category", "Rename a category or set its limit."),
    over("list_shops", "list_expense_sellers", "Shops: how much was spent at each in a period."),
    over(
        "get_shop",
        "get_expense_seller",
        "One shop for all time: by month, what was bought there, the purchases.",
    ),
    over("list_products", "list_expense_products", "Products of receipts: spent on each."),
    over("get_product", "get_expense_product", "One product: its prices and purchases over time."),
    over("update_product", "update_expense_product", "Name a product or give it a category."),
    over(
        "get_receipt_format",
        "get_expense_receipts_request",
        "The format in which `check_receipts` takes receipts, with the member's categories.",
    ),
    over(
        "check_receipts",
        "check_expense_receipts",
        "Step 1 of adding receipts you have read from photos: send them as JSON text, get them "
        "back understood, with categories and a mark `here` on ones added before. Stores "
        "nothing.",
    ),
    over(
        "add_receipts",
        "add_expense_receipts",
        "Step 2: add the receipts `check_receipts` has returned, without `known` and `here`. "
        "Each joins its purchase of a statement when there is one.",
    ),
    over(
        "add_receipt_by_link",
        "add_expense_receipt",
        "Add a fiscal receipt by the link in its QR code. Better than a photo when there is "
        "one: every product is exact.",
    ),
    over(
        "add_statement",
        "add_expense_statement",
        "Add a bank statement you have read yourself: every operation as data, never the "
        "file. The operations are checked against the totals the bank printed. With a mistake "
        "nothing is added and `details` says what to correct: correct it and send the whole "
        "statement again. Read `read_guide` before the first one.",
    ),
    over(
        "list_banks",
        "list_expense_banks",
        "Banks the member's website knows, with the ids that `add_statement` takes. The "
        "statement of any other bank is added by the bank's name.",
    ),
    over(
        "list_statements",
        "list_expense_statements",
        "Statements added before: the name and the last digits of every card, and the days "
        "they are for.",
    ),
    Tool(
        "merge_products",
        "Say that two products of receipts are one: the purchases of the other move to the "
        "first, and the other is gone for good. The first call changes nothing: it shows both "
        "and gives `confirm`. Call again with `confirm` only after the member says yes.",
        permissions=(AssistantPermission.EXPENSES_DELETE,),
        schema=takes(
            ("product_id", "other_id"),
            product_id=text("The product that stays."),
            other_id=text("The same product under another name; it goes."),
            confirm=CONFIRM,
        ),
        run=_merge,
    ),
)
