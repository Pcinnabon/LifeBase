"""The section Expenses: receipts, transactions, questions the section learns from, categories,
products and the overview of a month. Its statements and banks have routers of their own.
Personal: only the member sees them."""

import calendar
import uuid
from collections.abc import Sequence
from datetime import date, timedelta
from typing import Annotated, Any

import httpx2
from fastapi import APIRouter, Depends, Path, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.http import get_http_client
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.models import (
    ExpenseCategory,
    ExpenseKind,
    ExpenseProduct,
    ExpenseReceipt,
    ExpenseRule,
    ExpenseSource,
    ExpenseTransaction,
    Section,
    User,
)
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.expenses import (
    ExpenseAnswer,
    ExpenseAnswered,
    ExpenseCategoryCreate,
    ExpenseCategoryList,
    ExpenseCategoryResponse,
    ExpenseCategoryTotal,
    ExpenseCategoryUpdate,
    ExpenseMonthTotal,
    ExpenseOtherCurrency,
    ExpenseOverview,
    ExpenseProductDetails,
    ExpenseProductMerge,
    ExpenseProductPage,
    ExpenseProductPeriod,
    ExpenseProductPurchase,
    ExpenseProductResponse,
    ExpenseProductUpdate,
    ExpenseQuestionPage,
    ExpenseQuestionResponse,
    ExpenseReceiptAdded,
    ExpenseReceiptCreate,
    ExpenseReceiptItemResponse,
    ExpenseReceiptRead,
    ExpenseReceiptResponse,
    ExpenseReceiptsAdded,
    ExpenseReceiptsCheck,
    ExpenseReceiptsCreate,
    ExpenseReceiptsProblem,
    ExpenseReceiptsRequest,
    ExpenseReceiptsText,
    ExpenseRecurring,
    ExpenseRuleChanged,
    ExpenseRulePage,
    ExpenseRuleResponse,
    ExpenseRuleUpdate,
    ExpenseSellerDetails,
    ExpenseSellerMonth,
    ExpenseSellerPage,
    ExpenseSellerProduct,
    ExpenseSellerResponse,
    ExpenseSuggestion,
    ExpenseSuggestions,
    ExpenseTransactionCreate,
    ExpenseTransactionDetails,
    ExpenseTransactionPage,
    ExpenseTransactionResponse,
    ExpenseTransactionUpdate,
    Month,
)
from app.schemas.pagination import Pagination
from app.services.expenses import (
    assistant_receipts,
    learning,
    ofd,
    product_stats,
    products,
    receipts,
    sellers,
    suggestions,
    transactions,
)
from app.services.expenses import categories as categories_service
from app.services.expenses import overview as overview_service
from app.services.json_answers import UnreadableError
from app.services.local_dates import user_today
from app.services.profile import open_section

router = APIRouter(prefix="/expenses", tags=["expenses"])

Db = Annotated[Session, Depends(get_db)]
Responses = dict[int | str, dict[str, Any]]

_limit_receipts = limit_per_user("receipts", lambda settings: settings.rate_limit_receipts)

NOT_FOUND: Responses = {
    404: {
        "model": ErrorResponse,
        "description": "No such record of the member's (code: expense_not_found) or no such "
        "category (code: expense_category_not_found)",
    }
}


def _category(db: Session, user: User, category_id: uuid.UUID) -> ExpenseCategory:
    category = categories_service.get_category(db, user, category_id)
    if category is None:
        raise ApiError(404, ErrorCode.EXPENSE_CATEGORY_NOT_FOUND)
    return category


def _transaction(db: Session, user: User, transaction_id: uuid.UUID) -> ExpenseTransaction:
    transaction = transactions.get_transaction(db, user, transaction_id)
    if transaction is None:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    return transaction


def _month(value: str) -> date:
    return date.fromisoformat(f"{value}-01")


# --- The overview ---


@router.get("/overview", response_model=ExpenseOverview, operation_id="get_expense_overview")
def get_my_overview(
    user: CurrentUser,
    db: Db,
    month: Annotated[
        Month | None, Query(description="For example 2026-12; by default the member's month.")
    ] = None,
) -> ExpenseOverview:
    """A month: what was spent and earned, by category and by day, against the month before,
    the last 12 months, the payments that come every month and the open questions."""
    today = user_today(user)
    first = _month(month) if month else overview_service.month_of(today)
    result = overview_service.overview(db, user, first, today)
    limits = {row.id: row.limit_minor for row in categories_service.list_categories(db, user)}
    # A category with a limit is worth a look before anything is spent there.
    totals = dict(result.categories)
    for category_id, limit in limits.items():
        if limit is not None:
            totals.setdefault(category_id, 0)
    last_month, statement_month = overview_service.last_months(db, user)
    return ExpenseOverview(
        month=f"{first:%Y-%m}",
        today=today,
        currency=result.currency,
        spent_minor=result.spent_minor,
        income_minor=result.income_minor,
        before_minor=result.before_minor,
        categories=[
            ExpenseCategoryTotal(
                category_id=category_id,
                spent_minor=total,
                limit_minor=limits.get(category_id) if category_id else None,
            )
            for category_id, total in sorted(
                totals.items(), key=lambda pair: (-pair[1], str(pair[0]))
            )
        ],
        days=result.days,
        months=[
            ExpenseMonthTotal(
                month=f"{one.month:%Y-%m}",
                spent_minor=one.spent_minor,
                income_minor=one.income_minor,
            )
            for one in result.months
        ],
        recurring=[
            ExpenseRecurring.model_validate(one, from_attributes=True) for one in result.recurring
        ],
        other_currencies=[
            ExpenseOtherCurrency(currency=code, spent_minor=total)
            for code, total in result.other_currencies.items()
        ],
        questions=learning.count_questions(db, user),
        transactions=overview_service.count_transactions(db, user, first),
        empty=last_month is None,
        last_month=last_month and f"{last_month:%Y-%m}",
        statement_month=statement_month and f"{statement_month:%Y-%m}",
    )


# --- Receipts ---


def _receipt(db: Session, user: User, receipt: ExpenseReceipt) -> ExpenseReceiptResponse:
    return ExpenseReceiptResponse(
        id=receipt.id,
        transaction_id=receipt.transaction_id,
        seller=receipt.seller,
        seller_bin=receipt.seller_bin,
        address=receipt.address,
        date=receipt.date,
        time=receipt.time,
        total_minor=receipt.total_minor,
        currency=receipt.currency,
        items=[
            ExpenseReceiptItemResponse(
                product_id=product.id,
                name=product.name,
                printed_name=item.name,
                category_id=product.category_id,
                quantity=item.quantity,
                total_minor=item.total_minor,
            )
            for item, product in transactions.items_of(db, user, receipt)
        ],
    )


@router.post(
    "/receipts",
    response_model=ExpenseReceiptAdded,
    status_code=201,
    operation_id="add_expense_receipt",
    dependencies=[Depends(_limit_receipts)],
    responses={
        400: {
            "model": ErrorResponse,
            "description": "Not a link of a known fiscal operator (code: receipt_link_unknown)",
        },
        404: {
            "model": ErrorResponse,
            "description": "The operator has no such receipt (code: receipt_missing)",
        },
        409: {"model": ErrorResponse, "description": "Added before (code: receipt_exists)"},
        503: {
            "model": ErrorResponse,
            "description": "The operator did not answer (code: receipt_unavailable)",
        },
        **RATE_LIMIT_RESPONSE,
    },
)
def add_my_receipt(
    body: ExpenseReceiptCreate,
    user: CurrentUser,
    db: Db,
    http: Annotated[httpx2.Client, Depends(get_http_client)],
) -> ExpenseReceiptAdded:
    """Add a fiscal receipt by the link in its QR code. It joins the purchase of a statement
    with the same sum near its date; without one, or paid in cash, it becomes a purchase of
    its own, which a later statement takes over."""
    try:
        link = ofd.parse_link(body.url)
        if receipts.find_receipt(db, user, link) is not None:
            raise receipts.ReceiptExistsError
        parsed = ofd.fetch_receipt(http, link)
        receipt = receipts.add_receipt(db, user, link, parsed)
    except ofd.ReceiptLinkError:
        raise ApiError(400, ErrorCode.RECEIPT_LINK_UNKNOWN) from None
    except receipts.ReceiptExistsError:
        raise ApiError(409, ErrorCode.RECEIPT_EXISTS) from None
    except ofd.ReceiptMissingError:
        raise ApiError(404, ErrorCode.RECEIPT_MISSING) from None
    except ofd.ReceiptUnavailableError:
        raise ApiError(503, ErrorCode.RECEIPT_UNAVAILABLE) from None
    db.commit()
    transaction = _transaction(db, user, receipt.transaction_id)
    return ExpenseReceiptAdded(
        receipt=_receipt(db, user, receipt),
        matched=transaction.source is not ExpenseSource.RECEIPT,
    )


@router.get(
    "/receipts/assistant-request",
    response_model=ExpenseReceiptsRequest,
    operation_id="get_expense_receipts_request",
)
def get_my_receipts_request(user: CurrentUser, db: Db) -> ExpenseReceiptsRequest:
    """A text, in the member's language, that asks any assistant to read receipts: the
    member copies it there, sends the receipts with it and brings the answer back to
    `POST /expenses/receipts/check`."""
    text = assistant_receipts.receipts_request(db, user)
    db.commit()
    return ExpenseReceiptsRequest(text=text)


@router.post(
    "/receipts/check",
    response_model=ExpenseReceiptsCheck,
    operation_id="check_expense_receipts",
)
def check_my_receipts(body: ExpenseReceiptsText, user: CurrentUser, db: Db) -> ExpenseReceiptsCheck:
    """Read an assistant's answer with one or many receipts, with or without words around
    the JSON, without storing any of it: the member looks it through first."""
    today = user_today(user)
    problem: ExpenseReceiptsProblem
    try:
        found = assistant_receipts.read_receipts(db, user, body.text)
    except UnreadableError as error:
        return ExpenseReceiptsCheck(
            today=today,
            problem=ExpenseReceiptsProblem(error.problem),
            near=error.near,
            line=error.line,
        )
    except assistant_receipts.ForeignError:
        problem = ExpenseReceiptsProblem.FOREIGN
    except assistant_receipts.NoReceiptsError:
        problem = ExpenseReceiptsProblem.EMPTY
    except assistant_receipts.TooManyError:
        problem = ExpenseReceiptsProblem.TOO_MANY
    else:
        db.commit()
        return ExpenseReceiptsCheck(
            today=today,
            receipts=[
                ExpenseReceiptRead.model_validate(one, from_attributes=True) for one in found
            ],
        )
    return ExpenseReceiptsCheck(today=today, problem=problem)


@router.post(
    "/receipts/batch",
    response_model=ExpenseReceiptsAdded,
    status_code=201,
    operation_id="add_expense_receipts",
    responses={
        **NOT_FOUND,
        422: {
            "model": ErrorResponse,
            "description": "A day that has not come yet (code: expense_future_date)",
        },
    },
)
def add_my_receipts(body: ExpenseReceiptsCreate, user: CurrentUser, db: Db) -> ExpenseReceiptsAdded:
    """Add the receipts an assistant has read and the member has looked through, all or
    none. Each joins the purchase of a statement like a receipt added by its link."""
    today = user_today(user)
    mine = {row.id for row in categories_service.ensure_categories(db, user)}
    for one in body.receipts:
        if one.date > today:
            raise ApiError(422, ErrorCode.EXPENSE_FUTURE_DATE)
        used = {one.category_id, *(item.category_id for item in one.items)} - {None}
        if not used <= mine:
            raise ApiError(404, ErrorCode.EXPENSE_CATEGORY_NOT_FOUND)
    added = matched = skipped = 0
    for one in body.receipts:
        parsed = ofd.ParsedReceipt(
            **one.model_dump(exclude={"items", "category_id", "again"}),
            items=[ofd.ParsedItem(**item.model_dump()) for item in one.items],
        )
        try:
            receipt = receipts.add_receipt(
                db, user, None, parsed, category_id=one.category_id, again=one.again
            )
        except receipts.ReceiptExistsError:
            skipped += 1
            continue
        added += 1
        source = _transaction(db, user, receipt.transaction_id).source
        matched += source is not ExpenseSource.RECEIPT
    to_review = learning.count_questions(db, user)
    db.commit()
    return ExpenseReceiptsAdded(added=added, matched=matched, skipped=skipped, to_review=to_review)


@router.delete(
    "/receipts/{receipt_id}",
    status_code=204,
    operation_id="delete_expense_receipt",
    responses=NOT_FOUND,
)
def delete_my_receipt(receipt_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Remove a receipt. Its purchase stays when a statement has it."""
    receipt = db.scalars(
        select(ExpenseReceipt).where(
            ExpenseReceipt.user_id == user.id, ExpenseReceipt.id == receipt_id
        )
    ).one_or_none()
    if receipt is None:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    receipts.delete_receipt(db, user, receipt)
    db.commit()
    return Response(status_code=204)


# --- Transactions ---


@router.get(
    "/transactions",
    response_model=ExpenseTransactionPage,
    operation_id="list_expense_transactions",
)
def list_my_transactions(
    user: CurrentUser,
    page: Pagination,
    db: Db,
    month: Annotated[Month | None, Query(description="For example 2026-12.")] = None,
    kind: ExpenseKind | None = None,
    category_id: Annotated[
        uuid.UUID | None,
        Query(description="Its purchases, and those with products of this category."),
    ] = None,
    without_category: Annotated[bool, Query(description="Spending without a category.")] = False,
    key: Annotated[
        str | None, Query(max_length=250, description="One shop, person or operation.")
    ] = None,
    q: Annotated[
        str | None,
        Query(max_length=100, description="Words of a name, a statement, a note or a product."),
    ] = None,
) -> ExpenseTransactionPage:
    """The member's transactions, newest first."""
    first = _month(month) if month else None
    search = (q or "").strip() or None
    rows, total = transactions.list_transactions(
        db,
        user,
        transactions.Filters(
            first=first,
            last=first.replace(day=calendar.monthrange(first.year, first.month)[1])
            if first
            else None,
            kind=kind,
            category_id=category_id,
            without_category=without_category,
            key=key,
            search=search,
        ),
        limit=page.limit,
        offset=page.offset,
    )
    counts = transactions.items_counts(db, user, [row.id for row in rows])
    found = transactions.found_products(db, user, rows, search) if search else {}
    items = _shown(db, user, rows)
    for item in items:
        item.items_count = counts.get(item.id, 0)
        item.found_product = found.get(item.id)
    return ExpenseTransactionPage(items=items, total=total, limit=page.limit, offset=page.offset)


def _shown(
    db: Session, user: User, rows: Sequence[ExpenseTransaction]
) -> list[ExpenseTransactionResponse]:
    names = transactions.item_names(db, user, rows)
    shown = []
    for row in rows:
        one = ExpenseTransactionResponse.model_validate(row)
        one.item = names.get(row.product_id) if row.product_id else None
        one.name = row.name or one.item or ""
        shown.append(one)
    return shown


def _details(db: Session, user: User, row: ExpenseTransaction) -> ExpenseTransactionDetails:
    account = transactions.account_of(db, user, row)
    receipt = transactions.receipt_of(db, user, row.id)
    shown = _receipt(db, user, receipt) if receipt else None
    base = _shown(db, user, [row])[0].model_dump(exclude={"items_count"})
    return ExpenseTransactionDetails(
        **base,
        items_count=len(shown.items) if shown else 0,
        alike=learning.count_alike(db, user, row),
        account_name=account.name if account else None,
        account_digits=account.last_digits if account else None,
        receipt=shown,
        seller_id=sellers.seller_id_of(db, user, row),
    )


def _item(db: Session, user: User, name: str, kind: ExpenseKind) -> ExpenseProduct | None:
    """What a manual one is for. Only spending has categories to guess."""
    if not name:
        return None
    categories = categories_service.ensure_categories(db, user)
    codes = products.codes_of(categories) if kind is ExpenseKind.EXPENSE else {}
    return products.named_product(db, user, name, codes)


@router.get(
    "/suggestions", response_model=ExpenseSuggestions, operation_id="get_expense_suggestions"
)
def get_my_suggestions(
    user: CurrentUser,
    db: Db,
    kind: Annotated[ExpenseKind, Query(description="Of income, or of spending.")] = (
        ExpenseKind.EXPENSE
    ),
) -> ExpenseSuggestions:
    """Places and items to choose from while a transaction is written down by hand. One that
    is not here is simply sent as typed, and is here the next time."""
    return ExpenseSuggestions(
        places=[
            ExpenseSuggestion(**vars(one))
            for one in suggestions.places(db, user, kind)[: suggestions.MOST]
        ],
        items=[
            ExpenseSuggestion(**vars(one))
            for one in suggestions.items(db, user, kind)[: suggestions.MOST]
        ],
    )


@router.post(
    "/transactions",
    response_model=ExpenseTransactionDetails,
    status_code=201,
    operation_id="create_expense_transaction",
    responses={
        **NOT_FOUND,
        422: {
            "model": ErrorResponse,
            "description": "The day has not come yet (code: expense_future_date)",
        },
    },
)
def create_my_transaction(
    body: ExpenseTransactionCreate, user: CurrentUser, db: Db
) -> ExpenseTransactionDetails:
    """Add a transaction no statement has, such as a purchase in cash. The section turns on
    by itself."""
    if body.date > user_today(user):
        raise ApiError(422, ErrorCode.EXPENSE_FUTURE_DATE)
    if body.category_id is not None:
        _category(db, user, body.category_id)
    open_section(db, user, Section.EXPENSES)
    item = _item(db, user, body.item, body.kind)
    category_id = body.category_id
    if category_id is None and item is not None and body.kind is ExpenseKind.EXPENSE:
        category_id = item.category_id
    row = ExpenseTransaction(
        user_id=user.id,
        date=body.date,
        amount_minor=transactions.signed(body.kind, body.amount_minor),
        currency=body.currency,
        kind=body.kind,
        source=ExpenseSource.MANUAL,
        name=suggestions.known_place(db, user, body.kind, body.name),
        product_id=item.id if item else None,
        note=body.note or None,
        category_id=category_id,
        cash=body.cash,
        pending=False,
    )
    db.add(row)
    db.commit()
    return _details(db, user, row)


@router.get(
    "/transactions/{transaction_id}",
    response_model=ExpenseTransactionDetails,
    operation_id="get_expense_transaction",
    responses=NOT_FOUND,
)
def get_my_transaction(
    transaction_id: uuid.UUID, user: CurrentUser, db: Db
) -> ExpenseTransactionDetails:
    """One transaction with its card and its receipt."""
    return _details(db, user, _transaction(db, user, transaction_id))


@router.patch(
    "/transactions/{transaction_id}",
    response_model=ExpenseTransactionDetails,
    operation_id="update_expense_transaction",
    responses={
        **NOT_FOUND,
        422: {
            "model": ErrorResponse,
            "description": "The day has not come yet (code: expense_future_date), or the "
            "date, the sum and the shop come from a statement or a receipt (code: "
            "expense_field_not_editable)",
        },
    },
)
def update_my_transaction(
    transaction_id: uuid.UUID, body: ExpenseTransactionUpdate, user: CurrentUser, db: Db
) -> ExpenseTransactionDetails:
    """Correct a transaction. With `remember` the section learns it for the same shop or
    person; what it has settled already changes only with `past`."""
    row = _transaction(db, user, transaction_id)
    before = (row.kind, row.category_id)
    values = body.model_dump(exclude_unset=True, exclude={"remember", "past"})
    if values.get("category_id") is not None:
        _category(db, user, values["category_id"])
    item = values.pop("item", None)
    if row.source is not ExpenseSource.MANUAL and (
        values.get("date")
        or values.get("amount_minor")
        or item is not None
        or values.get("name") == ""
    ):
        raise ApiError(422, ErrorCode.EXPENSE_FIELD_NOT_EDITABLE)
    if values.get("date") and values["date"] > user_today(user):
        raise ApiError(422, ErrorCode.EXPENSE_FUTURE_DATE)
    amount = values.pop("amount_minor", None)
    for name, value in values.items():
        # Only the category and the note can be emptied, and the name with an item left.
        if name == "name":
            if value is None:
                continue
            # In a manual one a place is spelled like the others; its own can be respelled.
            if row.source is ExpenseSource.MANUAL and value.casefold() != row.name.casefold():
                value = suggestions.known_place(db, user, row.kind, value)
            row.name = value
        elif value is not None or name in {"category_id", "note"}:
            setattr(row, name, value or None)
    if item is not None:
        product = _item(db, user, item, row.kind)
        row.product_id = product.id if product else None
    if not row.name and row.product_id is None:
        raise ApiError(422, ErrorCode.VALIDATION_ERROR)
    if row.source is ExpenseSource.MANUAL and (amount or "kind" in values):
        row.amount_minor = transactions.signed(row.kind, amount or abs(row.amount_minor))
    if row.kind not in overview_service.SPENDING:
        row.category_id = None
    if "kind" in values or "category_id" in values:
        row.review = None
    # It is corrected by hand now: taking an answer back leaves it alone.
    row.answer_id = None
    db.flush()
    if body.remember and row.key is not None:
        try:
            learning.learn_from(db, user, row, before=before, past=body.past)
        except learning.NoCategoryError:
            raise ApiError(422, ErrorCode.VALIDATION_ERROR) from None
    db.commit()
    return _details(db, user, row)


@router.delete(
    "/transactions/{transaction_id}",
    status_code=204,
    operation_id="delete_expense_transaction",
    responses=NOT_FOUND,
)
def delete_my_transaction(transaction_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Delete a transaction and its receipt."""
    db.delete(_transaction(db, user, transaction_id))
    db.commit()
    return Response(status_code=204)


# --- What the section asks and has learned ---


@router.get("/questions", response_model=ExpenseQuestionPage, operation_id="list_expense_questions")
def list_my_questions(user: CurrentUser, page: Pagination, db: Db) -> ExpenseQuestionPage:
    """What the section does not know, each thing once however many transactions it has.
    People, senders, cash and unknown operations go first: they count only when the member
    says so. New shops follow. The biggest sums lead in both."""
    categories = categories_service.ensure_categories(db, user)
    db.commit()
    questions, total = learning.list_questions(
        db, user, categories, limit=page.limit, offset=page.offset
    )
    return ExpenseQuestionPage(
        items=[
            ExpenseQuestionResponse.model_validate(question, from_attributes=True)
            for question in questions
        ],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/answers",
    response_model=ExpenseAnswered,
    operation_id="answer_expense_question",
    responses=NOT_FOUND,
)
def answer_my_question(body: ExpenseAnswer, user: CurrentUser, db: Db) -> ExpenseAnswered:
    """Say what a shop, a person or an operation is. Every open transaction with the key
    changes, or only the named one, and the ones to come are settled the same way without
    asking."""
    if body.category_id is not None:
        _category(db, user, body.category_id)
    try:
        answered = learning.answer(db, user, **body.model_dump())
    except learning.NothingAskedError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None
    except learning.NoCategoryError:
        raise ApiError(422, ErrorCode.VALIDATION_ERROR) from None
    db.commit()
    return ExpenseAnswered(
        id=answered.id, updated=answered.updated, left=learning.count_questions(db, user)
    )


@router.delete(
    "/answers/{answer_id}",
    status_code=204,
    operation_id="undo_expense_answer",
    responses=NOT_FOUND,
)
def undo_my_answer(answer_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Take an answer back: its transactions are open questions again, and what it taught the
    section is forgotten."""
    try:
        learning.take_back(db, user, answer_id)
    except learning.NothingAskedError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None
    db.commit()
    return Response(status_code=204)


@router.get("/rules", response_model=ExpenseRulePage, operation_id="list_expense_rules")
def list_my_rules(
    user: CurrentUser,
    page: Pagination,
    db: Db,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> ExpenseRulePage:
    """What the section has learned, the latest first."""
    where = [ExpenseRule.user_id == user.id]
    if q and q.strip():
        where.append(func.lower(ExpenseRule.name).contains(q.strip().lower(), autoescape=True))
    total = db.scalar(select(func.count()).select_from(ExpenseRule).where(*where)) or 0
    rows = db.scalars(
        select(ExpenseRule)
        .where(*where)
        .order_by(ExpenseRule.answered_at.desc(), ExpenseRule.id)
        .limit(page.limit)
        .offset(page.offset)
    ).all()
    settled = learning.settled_by(db, user, rows)
    return ExpenseRulePage(
        items=[_rule(row, settled) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


def _rule(rule: ExpenseRule, settled: dict[uuid.UUID, int]) -> ExpenseRuleResponse:
    shown = ExpenseRuleResponse.model_validate(rule)
    shown.settled = settled[rule.id]
    return shown


def _own_rule(db: Session, user: User, rule_id: uuid.UUID) -> ExpenseRule:
    rule = db.scalars(
        select(ExpenseRule).where(ExpenseRule.user_id == user.id, ExpenseRule.id == rule_id)
    ).one_or_none()
    if rule is None:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    return rule


@router.patch(
    "/rules/{rule_id}",
    response_model=ExpenseRuleChanged,
    operation_id="update_expense_rule",
    responses=NOT_FOUND,
)
def update_my_rule(
    rule_id: uuid.UUID, body: ExpenseRuleUpdate, user: CurrentUser, db: Db
) -> ExpenseRuleChanged:
    """Change an answer for the transactions to come, and with `past` also for those that
    hold the old one. A transaction the member has corrected by hand keeps its own."""
    rule = _own_rule(db, user, rule_id)
    if body.category_id is not None:
        _category(db, user, body.category_id)
    try:
        updated = learning.change_rule(db, user, rule, **body.model_dump())
    except learning.NoCategoryError:
        raise ApiError(422, ErrorCode.VALIDATION_ERROR) from None
    db.commit()
    shown = _rule(rule, learning.settled_by(db, user, [rule]))
    return ExpenseRuleChanged(rule=shown, updated=updated)


@router.delete(
    "/rules/{rule_id}", status_code=204, operation_id="delete_expense_rule", responses=NOT_FOUND
)
def delete_my_rule(rule_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Forget an answer: the section asks again next time. Settled transactions stay."""
    learning.forget(db, user, _own_rule(db, user, rule_id))
    db.commit()
    return Response(status_code=204)


# --- Categories ---

CATEGORY_CONFLICT: Responses = {
    409: {
        "model": ErrorResponse,
        "description": "The name is taken (code: expense_category_exists) or there are as "
        "many categories as allowed (code: expense_category_limit_reached)",
    }
}


@router.get(
    "/categories", response_model=ExpenseCategoryList, operation_id="list_expense_categories"
)
def list_my_categories(user: CurrentUser, db: Db) -> ExpenseCategoryList:
    """Every category of the member's, in their order; at first the starting set."""
    rows = categories_service.ensure_categories(db, user)
    db.commit()
    return ExpenseCategoryList(items=[ExpenseCategoryResponse.model_validate(row) for row in rows])


@router.post(
    "/categories",
    response_model=ExpenseCategoryResponse,
    status_code=201,
    operation_id="create_expense_category",
    responses=CATEGORY_CONFLICT,
)
def create_my_category(
    body: ExpenseCategoryCreate,
    user: CurrentUser,
    db: Db,
    settings: Annotated[Settings, Depends(get_settings)],
) -> ExpenseCategory:
    try:
        category = categories_service.create_category(
            db,
            user,
            name=body.name,
            icon=body.icon,
            limit_minor=body.limit_minor,
            most=settings.max_expense_categories,
        )
    except categories_service.CategoryLimitError:
        raise ApiError(409, ErrorCode.EXPENSE_CATEGORY_LIMIT_REACHED) from None
    except categories_service.CategoryNameTakenError:
        raise ApiError(409, ErrorCode.EXPENSE_CATEGORY_EXISTS) from None
    db.commit()
    return category


@router.patch(
    "/categories/{category_id}",
    response_model=ExpenseCategoryResponse,
    operation_id="update_expense_category",
    responses={**NOT_FOUND, **CATEGORY_CONFLICT},
)
def update_my_category(
    category_id: uuid.UUID, body: ExpenseCategoryUpdate, user: CurrentUser, db: Db
) -> ExpenseCategory:
    category = _category(db, user, category_id)
    if body.name is not None:
        try:
            categories_service.rename_category(db, user, category, body.name)
        except categories_service.CategoryNameTakenError:
            raise ApiError(409, ErrorCode.EXPENSE_CATEGORY_EXISTS) from None
    if body.icon is not None:
        category.icon = body.icon
    if "limit_minor" in body.model_fields_set:
        category.limit_minor = body.limit_minor
    db.commit()
    return category


@router.delete(
    "/categories/{category_id}",
    status_code=204,
    operation_id="delete_expense_category",
    responses=NOT_FOUND,
)
def delete_my_category(category_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Delete a category. Its transactions stay without one, and the section asks about its
    shops again."""
    category = _category(db, user, category_id)
    learning.reopen_category(db, user, category_id)
    db.delete(category)
    db.commit()
    return Response(status_code=204)


# --- Products ---

PERIOD_DAYS = {
    ExpenseProductPeriod.MONTH: 30,
    ExpenseProductPeriod.QUARTER: 91,
    ExpenseProductPeriod.YEAR: 365,
}


@router.get("/products", response_model=ExpenseProductPage, operation_id="list_expense_products")
def list_my_products(
    user: CurrentUser,
    page: Pagination,
    db: Db,
    period: Annotated[
        ExpenseProductPeriod, Query(description="Ending on the member's today.")
    ] = ExpenseProductPeriod.MONTH,
    category_id: uuid.UUID | None = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> ExpenseProductPage:
    """Products of the member's receipts and manual entries: how much was spent on each in a
    period."""
    days = PERIOD_DAYS.get(period)
    rows, total = product_stats.list_products(
        db,
        user,
        first=user_today(user) - timedelta(days=days - 1) if days else None,
        search=(q or "").strip() or None,
        category_id=category_id,
        limit=page.limit,
        offset=page.offset,
    )
    return ExpenseProductPage(
        items=[ExpenseProductResponse.model_validate(row, from_attributes=True) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


def _product(db: Session, user: User, product_id: uuid.UUID) -> ExpenseProductDetails:
    found, _ = product_stats.list_products(
        db,
        user,
        first=None,
        search=None,
        category_id=None,
        product_id=product_id,
        limit=1,
        offset=0,
    )
    if not found:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    base = ExpenseProductResponse.model_validate(found[0], from_attributes=True).model_dump()
    return ExpenseProductDetails(
        **base,
        first_date=found[0].first_date,
        history=[
            ExpenseProductPurchase(
                transaction_id=one.transaction_id,
                date=one.date,
                seller=one.seller,
                printed_name=one.printed_name,
                quantity=one.quantity,
                total_minor=one.total_minor,
                currency=one.currency,
            )
            for one in product_stats.purchases_of(db, user, product_id, limit=100)
        ],
    )


@router.get(
    "/products/{product_id}",
    response_model=ExpenseProductDetails,
    operation_id="get_expense_product",
    responses=NOT_FOUND,
)
def get_my_product(product_id: uuid.UUID, user: CurrentUser, db: Db) -> ExpenseProductDetails:
    """A product for all time, with its purchases."""
    return _product(db, user, product_id)


@router.patch(
    "/products/{product_id}",
    response_model=ExpenseProductDetails,
    operation_id="update_expense_product",
    responses=NOT_FOUND,
)
def update_my_product(
    product_id: uuid.UUID, body: ExpenseProductUpdate, user: CurrentUser, db: Db
) -> ExpenseProductDetails:
    """Name a product or give it a category of its own. The next receipt with its bar code
    or its printed name finds it."""
    product = products.get_product(db, user, product_id)
    if product is None:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    if body.category_id is not None:
        _category(db, user, body.category_id)
    if body.name is not None:
        product.name = body.name
    if "category_id" in body.model_fields_set:
        product.category_id = body.category_id
    db.commit()
    return _product(db, user, product_id)


@router.post(
    "/products/{product_id}/merge",
    response_model=ExpenseProductDetails,
    operation_id="merge_expense_products",
    responses=NOT_FOUND,
)
def merge_my_products(
    product_id: uuid.UUID, body: ExpenseProductMerge, user: CurrentUser, db: Db
) -> ExpenseProductDetails:
    """Say that two products are one: the purchases of the other move here, and its names
    are recognized as this product from now on."""
    product = products.get_product(db, user, product_id)
    other = products.get_product(db, user, body.other_id)
    if product is None or other is None or product is other:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    products.merge_products(db, user, product, other)
    db.commit()
    return _product(db, user, product_id)


# --- Sellers ---


def _seller(seller: sellers.Seller) -> ExpenseSellerResponse:
    return ExpenseSellerResponse(
        id=seller.id,
        name=seller.name,
        category_id=seller.category_id,
        currency=seller.currency,
        spent_minor=seller.spent_minor,
        purchases=seller.count,
        average_minor=seller.average_minor,
        last_date=seller.purchases[0].date,
    )


@router.get("/sellers", response_model=ExpenseSellerPage, operation_id="list_expense_sellers")
def list_my_sellers(
    user: CurrentUser,
    page: Pagination,
    db: Db,
    period: Annotated[
        ExpenseProductPeriod, Query(description="Ending on the member's today.")
    ] = ExpenseProductPeriod.MONTH,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> ExpenseSellerPage:
    """Shops: how much was spent at each in a period, the most first."""
    days = PERIOD_DAYS.get(period)
    found = sellers.list_sellers(
        db,
        user,
        first=user_today(user) - timedelta(days=days - 1) if days else None,
        search=(q or "").strip() or None,
    )
    return ExpenseSellerPage(
        items=[_seller(one) for one in found[page.offset : page.offset + page.limit]],
        total=len(found),
        limit=page.limit,
        offset=page.offset,
    )


@router.get(
    "/sellers/{seller_id}",
    response_model=ExpenseSellerDetails,
    operation_id="get_expense_seller",
    responses=NOT_FOUND,
)
def get_my_seller(
    seller_id: Annotated[str, Path(max_length=16)], user: CurrentUser, db: Db
) -> ExpenseSellerDetails:
    """A seller for all time: by month, what was bought there and the purchases."""
    seller = sellers.get_seller(db, user, seller_id)
    if seller is None:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    today = user_today(user)
    sold, addresses = sellers.products_of(db, user, seller, limit=50)
    latest = [one.id for one in seller.purchases[:100]]
    counts = transactions.items_counts(db, user, latest)
    rows = {
        row.id: row
        for row in db.scalars(
            select(ExpenseTransaction).where(
                ExpenseTransaction.user_id == user.id, ExpenseTransaction.id.in_(latest)
            )
        )
    }
    history = _shown(db, user, [rows[transaction_id] for transaction_id in latest])
    for item in history:
        item.items_count = counts.get(item.id, 0)
    return ExpenseSellerDetails(
        **_seller(seller).model_dump(),
        first_date=seller.purchases[-1].date,
        today=today,
        addresses=addresses,
        months=[
            ExpenseSellerMonth(month=f"{month:%Y-%m}", spent_minor=spent)
            for month, spent in sellers.months_of(seller, today)
        ],
        products=[ExpenseSellerProduct(**vars(one)) for one in sold],
        history=history,
    )
