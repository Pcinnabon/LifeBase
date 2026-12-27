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
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.expenses import (
    MAX_FIX_LENGTH,
    ExpenseFixProblem,
    ExpenseFoundRow,
    ExpenseImportResponse,
    ExpenseImportStatus,
    ExpenseStatementCheck,
    ExpenseStatementPage,
    ExpenseStatementResponse,
    ExpenseUnreadLine,
)
from app.schemas.pagination import Pagination
from app.services.expenses import banks, corrections, learning
from app.services.expenses.importing import delete_statement, import_statement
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


async def read_data(db: Session, user: CurrentUser, data: bytes, bank: str) -> _Read:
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


async def add_read(
    db: Session, user: CurrentUser, read: _Read, *, answer: str | None, as_is: bool
) -> ExpenseImportResponse:
    """Add a statement, together with what an assistant has found; `partly` adds nothing."""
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
    added = repeated = to_review = 0
    is_added = as_is or all(card.is_whole for card in cards)
    if is_added:
        for card in cards:
            imported = import_statement(db, user, card)
            added += imported.added
            repeated += imported.repeated
            to_review += imported.to_review
        if read.own is not None and better is not None:
            banks.change_template(read.own, better)
        db.commit()
    lines, lines_total = shown_lines(cards)
    return ExpenseImportResponse(
        status=ExpenseImportStatus.ADDED if is_added else ExpenseImportStatus.PARTLY,
        account_name=cards[0].title,
        last_digits=[card.last_digits for card in cards if card.last_digits],
        first=min((card.period[0] for card in cards if card.period[0]), default=None),
        last=max((card.period[1] for card in cards if card.period[1]), default=None),
        count=sum(len(card.rows) for card in cards),
        added=added,
        repeated=repeated,
        to_review=to_review,
        questions=learning.count_questions(db, user),
        gap_minor=total_gap(cards),
        currency=cards[0].currency,
        lines=lines,
        lines_total=lines_total,
        request=None if is_added else corrections.fix_request(user, cards, better or template),
    )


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
    read = await read_data(db, user, await read_file(file), bank)
    return await add_read(db, user, read, answer=answer, as_is=as_is)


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


async def check_answer(
    db: Session, user: CurrentUser, data: bytes, bank: str, answer: str
) -> ExpenseStatementCheck:
    """What an assistant's answer adds to the statement; nothing is stored."""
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
    read = await read_data(db, user, data, bank)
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
    data = await read_file(file)
    return await check_answer(db, user, data, bank, answer)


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
