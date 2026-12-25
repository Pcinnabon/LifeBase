"""The banks whose statements the section Expenses reads. A member adds a bank the section
does not know with a template made by an assistant: a form with the names of its columns
and its words, never a program."""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Form, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.models import ExpenseBank
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.expenses import (
    ExpenseBankCheck,
    ExpenseBankList,
    ExpenseBankProblem,
    ExpenseBankRequest,
    ExpenseBankResponse,
    ExpenseBankRow,
    ExpenseBankWrite,
)
from app.services.expenses import banks
from app.services.expenses.learning import meaning_of
from app.services.expenses.statements import (
    MAX_STATEMENT_BYTES,
    StatementError,
    StatementLockedError,
)
from app.services.json_answers import UnreadableError

router = APIRouter(prefix="/expenses/banks", tags=["expenses"])

Db = Annotated[Session, Depends(get_db)]
Responses = dict[int | str, dict[str, Any]]

# Far more than the longest template.
MAX_TEMPLATE_LENGTH = 50_000
_SHOWN = 100

# Reading a file costs the same as an upload, so both share one limit.
_limit_statements = limit_per_user("statements", lambda settings: settings.rate_limit_statements)

NOT_FOUND: Responses = {
    404: {
        "model": ErrorResponse,
        "description": "No such bank of the member's (code: expense_not_found)",
    }
}


def _own(db: Session, user: CurrentUser, bank_id: uuid.UUID) -> ExpenseBank:
    try:
        return banks.get_bank(db, user, bank_id)
    except banks.BankMissingError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None


def _bank(bank: ExpenseBank) -> ExpenseBankResponse:
    return ExpenseBankResponse(id=str(bank.id), name=bank.name, own=True)


@router.get("", response_model=ExpenseBankList, operation_id="list_expense_banks")
def list_my_banks(user: CurrentUser, db: Db) -> ExpenseBankList:
    """The banks to choose from when a statement is uploaded: the ones the section knows,
    then the member's own."""
    known = [
        ExpenseBankResponse(id=code, name=name, own=False) for code, name in banks.KNOWN.items()
    ]
    return ExpenseBankList(items=known + [_bank(bank) for bank in banks.list_banks(db, user)])


@router.get(
    "/assistant-request",
    response_model=ExpenseBankRequest,
    operation_id="get_expense_bank_request",
)
def get_my_bank_request(user: CurrentUser) -> ExpenseBankRequest:
    """A text, in the member's language, that asks any assistant to describe the layout of
    a bank's statement. The answer goes to `POST /expenses/banks/check`."""
    return ExpenseBankRequest(text=banks.bank_request(user))


@router.post(
    "/check",
    response_model=ExpenseBankCheck,
    operation_id="check_expense_bank",
    dependencies=[Depends(_limit_statements)],
    responses={
        400: {
            "model": ErrorResponse,
            "description": "Not a PDF (code: statement_unknown), or it asks for a password "
            "(code: statement_locked)",
        },
        413: {"model": ErrorResponse, "description": "Over 10 MB (code: file_too_large)"},
        **RATE_LIMIT_RESPONSE,
    },
)
async def check_my_bank(
    file: UploadFile,
    template: Annotated[str, Form(max_length=MAX_TEMPLATE_LENGTH)],
    user: CurrentUser,
) -> ExpenseBankCheck:
    """Try an assistant's template on a statement without storing either: what the section
    would read, whether it agrees with the bank's own totals, or what is wrong."""
    try:
        read = banks.read_template(template)
    except UnreadableError as error:
        return ExpenseBankCheck(problem=ExpenseBankProblem(error.problem), line=error.line)
    except banks.ForeignError:
        return ExpenseBankCheck(problem=ExpenseBankProblem.FOREIGN)
    except banks.InvalidError as error:
        return ExpenseBankCheck(problem=ExpenseBankProblem.INVALID, mistakes=error.mistakes)
    data = await file.read(MAX_STATEMENT_BYTES + 1)
    if len(data) > MAX_STATEMENT_BYTES:
        raise ApiError(413, ErrorCode.FILE_TOO_LARGE)
    try:
        tried = await run_in_threadpool(banks.try_template, read, data)
    except StatementLockedError:
        raise ApiError(400, ErrorCode.STATEMENT_LOCKED) from None
    except StatementError:
        raise ApiError(400, ErrorCode.STATEMENT_UNKNOWN) from None
    parsed = tried.parsed
    meanings = [(row, meaning_of(parsed.bank, row)) for row in parsed.rows[:_SHOWN]]
    return ExpenseBankCheck(
        problem=None if parsed.rows else ExpenseBankProblem.NOTHING_READ,
        template=tried.template,
        rows=[
            ExpenseBankRow(
                date=row.date,
                amount_minor=row.amount_minor,
                currency=row.currency,
                name=meaning.name,
                kind=meaning.kind,
            )
            for row, meaning in meanings
        ],
        count=len(parsed.rows),
        spent_minor=-sum(row.amount_minor for row in parsed.rows if row.amount_minor < 0),
        received_minor=sum(row.amount_minor for row in parsed.rows if row.amount_minor > 0),
        currency=tried.template.currency,
        first=parsed.first,
        last=parsed.last,
        unread=parsed.unread,
        totals_match=parsed.totals_match,
        seen=tried.seen,
    )


@router.post(
    "",
    response_model=ExpenseBankResponse,
    status_code=201,
    operation_id="add_expense_bank",
    responses={
        409: {
            "model": ErrorResponse,
            "description": "As many banks as allowed (code: expense_bank_limit_reached)",
        }
    },
)
def add_my_bank(body: ExpenseBankWrite, user: CurrentUser, db: Db) -> ExpenseBankResponse:
    """Keep a template. Only the member who added it can use it."""
    try:
        bank = banks.add_bank(db, user, body.template)
    except banks.BankLimitError:
        raise ApiError(409, ErrorCode.EXPENSE_BANK_LIMIT_REACHED) from None
    db.commit()
    return _bank(bank)


@router.put(
    "/{bank_id}",
    response_model=ExpenseBankResponse,
    operation_id="change_expense_bank",
    responses=NOT_FOUND,
)
def change_my_bank(
    bank_id: uuid.UUID, body: ExpenseBankWrite, user: CurrentUser, db: Db
) -> ExpenseBankResponse:
    """Put another template in place of the bank's: its statements look different now."""
    bank = _own(db, user, bank_id)
    banks.change_bank(db, user, bank, body.template)
    db.commit()
    return _bank(bank)


@router.delete(
    "/{bank_id}",
    status_code=204,
    operation_id="delete_expense_bank",
    responses=NOT_FOUND,
)
def delete_my_bank(bank_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Forget a template. What its statements have added stays."""
    db.delete(_own(db, user, bank_id))
    db.commit()
    return Response(status_code=204)
