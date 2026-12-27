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
from app.core.security import CurrentUser
from app.models import ExpenseBank
from app.routers.expense_statements import (
    FILE_RESPONSES,
    MAX_SHOWN,
    file_error,
    limit_statements,
    read_file,
    shown_lines,
)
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
from app.services.expenses.statements import StatementError
from app.services.json_answers import UnreadableError

router = APIRouter(prefix="/expenses/banks", tags=["expenses"])

Db = Annotated[Session, Depends(get_db)]
Responses = dict[int | str, dict[str, Any]]

# Far more than the longest template.
MAX_TEMPLATE_LENGTH = 50_000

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


async def check_template(template: str, data: bytes) -> ExpenseBankCheck:
    """What the template finds in the statement; nothing is stored."""
    try:
        read = banks.read_template(template)
    except UnreadableError as error:
        return ExpenseBankCheck(problem=ExpenseBankProblem(error.problem), line=error.line)
    except banks.ForeignError:
        return ExpenseBankCheck(problem=ExpenseBankProblem.FOREIGN)
    except banks.InvalidError as error:
        return ExpenseBankCheck(problem=ExpenseBankProblem.INVALID, mistakes=error.mistakes)
    try:
        tried = await run_in_threadpool(banks.try_template, read, data)
    except StatementError as error:
        raise file_error(error) from None
    parsed = tried.parsed
    lines, lines_total = shown_lines([parsed])
    meanings = [(row, meaning_of(parsed.bank, row)) for row in parsed.rows[:MAX_SHOWN]]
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
        whole=bool(parsed.rows) and parsed.is_whole,
        lines=lines,
        lines_total=lines_total,
        gap_minor=parsed.gap_minor,
        seen=tried.seen,
    )


@router.post(
    "/check",
    response_model=ExpenseBankCheck,
    operation_id="check_expense_bank",
    dependencies=[Depends(limit_statements)],
    responses=FILE_RESPONSES,
)
async def check_my_bank(
    file: UploadFile,
    template: Annotated[str, Form(max_length=MAX_TEMPLATE_LENGTH)],
    user: CurrentUser,
) -> ExpenseBankCheck:
    """Try an assistant's template on a statement without storing either: what the section
    would read, whether it agrees with the bank's own totals, or what is wrong."""
    return await check_template(template, await read_file(file))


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
