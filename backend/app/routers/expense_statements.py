"""Bank statements of the section Expenses: a PDF is read, compared with the bank's own total
and added. When something is missing, the member decides first, and an assistant of their
choice can look for it. The file, its password and the lines that could not be read are
never stored or logged."""

import uuid
from collections.abc import Sequence
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Form, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.models import ExpenseAccount, ExpenseBank, ExpenseStatement
from app.schemas.bank_template import BankTemplate
from app.schemas.errors import ErrorCode, ErrorDetail, ErrorResponse
from app.schemas.expenses import (
    MAX_FIX_LENGTH,
    ExpenseFixProblem,
    ExpenseFoundRow,
    ExpenseImportResponse,
    ExpenseImportStatus,
    ExpenseStatementCheck,
    ExpenseStatementOperations,
    ExpenseStatementPage,
    ExpenseStatementResponse,
    ExpenseUnreadLine,
)
from app.schemas.pagination import Pagination
from app.services.expenses import banks, corrections, learning, sent_statements
from app.services.expenses.importing import Imported, delete_statement, import_statement
from app.services.expenses.statements import (
    FORMATS,
    MAX_STATEMENT_BYTES,
    Page,
    ParsedStatement,
    StatementEmptyError,
    StatementError,
    StatementLockedError,
    StatementNoTextError,
    StatementRow,
    total_gap,
)
from app.services.json_answers import UnreadableError
from app.services.local_dates import user_today

router = APIRouter(prefix="/expenses/statements", tags=["expenses"])

Db = Annotated[Session, Depends(get_db)]
Responses = dict[int | str, dict[str, Any]]

# Rows and lines of one answer; the page shows a few and counts the rest.
MAX_SHOWN = 100

limit_statements = limit_per_user("statements", lambda settings: settings.rate_limit_statements)

FILE_RESPONSES: Responses = {
    400: {
        "model": ErrorResponse,
        "description": "Not a statement of this bank (code: statement_unknown), a password "
        "(statement_locked), a scan without text (statement_no_text) or no operations in it "
        "(statement_empty)",
    },
    413: {"model": ErrorResponse, "description": "Over 10 MB (code: file_too_large)"},
    **RATE_LIMIT_RESPONSE,
}
NOT_FOUND: Responses = {
    404: {
        "model": ErrorResponse,
        "description": "No such record of the member's (code: expense_not_found)",
    }
}

BankId = Annotated[str, Form(max_length=40, description="An id of `GET /expenses/banks`.")]


async def read_file(file: UploadFile) -> bytes:
    data = await file.read(MAX_STATEMENT_BYTES + 1)
    if len(data) > MAX_STATEMENT_BYTES:
        raise ApiError(413, ErrorCode.FILE_TOO_LARGE)
    return data


def file_error(error: StatementError) -> ApiError:
    """Why a file gave nothing, in a code the clients have words for."""
    code = ErrorCode.STATEMENT_UNKNOWN
    if isinstance(error, StatementLockedError):
        code = ErrorCode.STATEMENT_LOCKED
    elif isinstance(error, StatementNoTextError):
        code = ErrorCode.STATEMENT_NO_TEXT
    elif isinstance(error, StatementEmptyError):
        code = ErrorCode.STATEMENT_EMPTY
    return ApiError(400, code)


def shown_lines(cards: Sequence[ParsedStatement]) -> tuple[list[ExpenseUnreadLine], int]:
    lines = [line for card in cards for line in card.lines]
    shown = [ExpenseUnreadLine(text=one.text, problem=one.problem) for one in lines[:MAX_SHOWN]]
    return shown, len(lines)


class _Read:
    """A statement as it was read, before anything is stored."""

    def __init__(self, own: ExpenseBank | None, cards: list[ParsedStatement], pages: list[Page]):
        self.own = own
        self.cards = cards
        self.pages = pages

    @property
    def template(self) -> BankTemplate | None:
        return banks.saved_template(self.own) if self.own else None


async def _read(db: Session, user: CurrentUser, file: UploadFile, bank: str) -> _Read:
    data = await read_file(file)
    try:
        own, code = banks.bank_of(db, user, bank)
        template = banks.saved_template(own) if own else None
        # Reading a long PDF takes seconds: other requests go on meanwhile.
        cards, pages = await run_in_threadpool(banks.read_statement, template, code, data)
    except banks.BankMissingError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None
    except StatementError as error:
        raise file_error(error) from None
    return _Read(own, cards, pages)


@router.post(
    "",
    response_model=ExpenseImportResponse,
    operation_id="upload_expense_statement",
    dependencies=[Depends(limit_statements)],
    responses={**FILE_RESPONSES, **NOT_FOUND},
)
async def upload_my_statement(
    file: UploadFile,
    user: CurrentUser,
    db: Db,
    bank: BankId = FORMATS[0],
    answer: Annotated[
        str | None,
        Form(
            max_length=MAX_FIX_LENGTH,
            description="An assistant's answer that `POST /expenses/statements/check` has "
            "taken: what it has found is added too.",
        ),
    ] = None,
    as_is: Annotated[
        bool, Form(description="Add what was read though something is missing.")
    ] = False,
) -> ExpenseImportResponse:
    """Read a PDF statement (up to 10 MB) of the chosen bank and add its transactions. Rows
    that are here already are not added again. When a line could not be read or the sum is
    not the bank's total, nothing is stored and the status is `partly`: the member fixes it
    with an assistant, adds it as it is, or leaves it. The file is not kept. The section
    turns on by itself."""
    read = await _read(db, user, file, bank)
    cards, template = read.cards, read.template
    better = None
    if answer is not None:
        try:
            found = corrections.read_answer(answer)
        except (
            UnreadableError,
            banks.ForeignError,
            banks.InvalidError,
            corrections.TooManyFoundError,
        ):
            raise ApiError(422, ErrorCode.VALIDATION_ERROR) from None
        corrected = await run_in_threadpool(corrections.correct, cards, found, template, read.pages)
        cards, better = corrected.cards, corrected.template
    if not as_is and not all(card.is_whole for card in cards):
        request = corrections.fix_request(user, cards, better or template)
        return _import_response(db, user, cards, None, request)
    imported = [import_statement(db, user, card) for card in cards]
    if read.own is not None and better is not None:
        banks.change_template(read.own, better)
    db.commit()
    return _import_response(db, user, cards, imported)


def _import_response(
    db: Session,
    user: CurrentUser,
    cards: list[ParsedStatement],
    imported: list[Imported] | None,
    request: str | None = None,
) -> ExpenseImportResponse:
    """`imported` is null when nothing was stored."""
    lines, lines_total = shown_lines(cards)
    return ExpenseImportResponse(
        status=ExpenseImportStatus.PARTLY if imported is None else ExpenseImportStatus.ADDED,
        account_name=cards[0].title,
        last_digits=[card.last_digits for card in cards if card.last_digits],
        first=min((card.period[0] for card in cards if card.period[0]), default=None),
        last=max((card.period[1] for card in cards if card.period[1]), default=None),
        count=sum(len(card.rows) for card in cards),
        added=sum(one.added for one in imported or ()),
        repeated=sum(one.repeated for one in imported or ()),
        to_review=sum(one.to_review for one in imported or ()),
        questions=learning.count_questions(db, user),
        gap_minor=total_gap(cards),
        currency=cards[0].currency,
        lines=lines,
        lines_total=lines_total,
        request=request,
    )


@router.post(
    "/operations",
    response_model=ExpenseImportResponse,
    operation_id="add_expense_statement",
    dependencies=[Depends(limit_statements)],
    responses={
        422: {
            "model": ErrorResponse,
            "description": "Nothing was added (code: expense_statement_wrong). `details` has "
            "every mistake: where it is, `expected` and `actual`. `sum_mismatch`: the "
            "operations do not add up to the total the bank printed, so one of them is "
            "missing, read twice or read wrong. `wrong_sign`: money that left has a minus. "
            "`outside_period` and `future`: a wrong date. `same_card`: these operations are "
            "here as those of the card in `expected`, so send its name and digits. Correct "
            "it and send the whole statement again",
        },
        **NOT_FOUND,
        **RATE_LIMIT_RESPONSE,
    },
)
def add_my_statement(
    body: ExpenseStatementOperations, user: CurrentUser, db: Db
) -> ExpenseImportResponse:
    """Add a statement of one card that an assistant has read itself: the operations as data,
    without the file. They are checked against the totals the bank printed, and with a
    mistake nothing is stored. Operations that are here already are not added again."""
    try:
        card = sent_statements.read_sent(db, user, body, user_today(user))
    except banks.BankMissingError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None
    except sent_statements.WrongError as error:
        details = [
            ErrorDetail(
                loc=["body", *one.where], type=one.kind, expected=one.expected, actual=one.actual
            )
            for one in error.mistakes[:MAX_SHOWN]
        ]
        raise ApiError(422, ErrorCode.EXPENSE_STATEMENT_WRONG, details) from None
    imported = import_statement(db, user, card)
    db.commit()
    return _import_response(db, user, [card], [imported])


def _found(rows: Sequence[StatementRow]) -> list[ExpenseFoundRow]:
    return [
        ExpenseFoundRow(
            date=row.date,
            amount_minor=row.amount_minor,
            currency=row.currency,
            name=row.details,
        )
        for row in rows[:MAX_SHOWN]
    ]


@router.post(
    "/check",
    response_model=ExpenseStatementCheck,
    operation_id="check_expense_statement",
    dependencies=[Depends(limit_statements)],
    responses={**FILE_RESPONSES, **NOT_FOUND},
)
async def check_my_statement(
    file: UploadFile,
    answer: Annotated[str, Form(max_length=MAX_FIX_LENGTH)],
    user: CurrentUser,
    db: Db,
    bank: BankId = FORMATS[0],
) -> ExpenseStatementCheck:
    """Compare an assistant's answer with the statement it was asked about, without storing
    either. An operation counts only when the statement has its day and its sum; for a bank
    of the member's own the answer can also correct its template."""
    try:
        read_answer = corrections.read_answer(answer)
    except UnreadableError as error:
        return ExpenseStatementCheck(problem=ExpenseFixProblem(error.problem), line=error.line)
    except banks.ForeignError:
        return ExpenseStatementCheck(problem=ExpenseFixProblem.FOREIGN)
    except banks.InvalidError as error:
        return ExpenseStatementCheck(problem=ExpenseFixProblem.INVALID, mistakes=error.mistakes)
    except corrections.TooManyFoundError:
        return ExpenseStatementCheck(problem=ExpenseFixProblem.TOO_MANY)
    read = await _read(db, user, file, bank)
    result = await run_in_threadpool(
        corrections.correct, read.cards, read_answer, read.template, read.pages
    )
    is_new = bool(result.found or result.template or result.is_whole)
    lines, lines_total = shown_lines(result.cards)
    return ExpenseStatementCheck(
        problem=None if is_new else ExpenseFixProblem.NOTHING_NEW,
        whole=result.is_whole,
        found=_found(result.found),
        found_total=len(result.found),
        refused=_found(result.refused),
        gap_minor=total_gap(result.cards),
        currency=result.cards[0].currency,
        lines=lines,
        lines_total=lines_total,
        seen=result.seen,
    )


@router.get("", response_model=ExpenseStatementPage, operation_id="list_expense_statements")
def list_my_statements(user: CurrentUser, page: Pagination, db: Db) -> ExpenseStatementPage:
    """The statements the member has added, the latest period first."""
    mine = ExpenseStatement.user_id == user.id
    total = db.scalar(select(func.count()).select_from(ExpenseStatement).where(mine)) or 0
    rows = db.execute(
        select(ExpenseStatement, ExpenseAccount)
        .join(ExpenseAccount, ExpenseAccount.id == ExpenseStatement.account_id)
        .where(mine)
        .order_by(
            ExpenseStatement.period_last.desc(),
            ExpenseStatement.created_at.desc(),
            ExpenseStatement.id,
        )
        .limit(page.limit)
        .offset(page.offset)
    ).all()
    return ExpenseStatementPage(
        items=[_statement(row, account) for row, account in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


def _statement(row: ExpenseStatement, account: ExpenseAccount) -> ExpenseStatementResponse:
    return ExpenseStatementResponse(
        id=row.id,
        created_at=row.created_at,
        account_name=account.name,
        last_digits=account.last_digits,
        period_first=row.period_first,
        period_last=row.period_last,
        added=row.added,
        repeated=row.repeated,
        unread=row.unread,
        gap_minor=row.gap_minor,
        currency=row.currency,
    )


@router.delete(
    "/{statement_id}",
    status_code=204,
    operation_id="delete_expense_statement",
    responses=NOT_FOUND,
)
def delete_my_statement(statement_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Take an upload back with the transactions it added. Those with a receipt stay."""
    statement = db.scalars(
        select(ExpenseStatement).where(
            ExpenseStatement.user_id == user.id, ExpenseStatement.id == statement_id
        )
    ).one_or_none()
    if statement is None:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND)
    delete_statement(db, user, statement)
    db.commit()
    return Response(status_code=204)
