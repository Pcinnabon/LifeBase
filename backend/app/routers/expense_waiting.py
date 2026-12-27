"""Statements handed to a connected assistant: the file waits for a day at most, and the
assistant reads it, corrects what the section could not read and adds it."""

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Form, Query, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import ExpenseWaitingStatement
from app.routers.expense_banks import check_template
from app.routers.expense_statements import (
    FILE_RESPONSES,
    NOT_FOUND,
    add_read,
    check_answer,
    file_error,
    limit_statements,
    read_data,
    read_file,
)
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.expenses import (
    ExpenseBankCheck,
    ExpenseImportResponse,
    ExpenseImportStatus,
    ExpenseStatementCheck,
    ExpenseWaitingAdd,
    ExpenseWaitingAnswer,
    ExpenseWaitingPage,
    ExpenseWaitingResponse,
    ExpenseWaitingTemplate,
    ExpenseWaitingText,
)
from app.schemas.pagination import Pagination
from app.services.expenses import banks, waiting
from app.services.expenses.statements import FORMATS, StatementError

router = APIRouter(prefix="/expenses/waiting-statements", tags=["expenses"])

Db = Annotated[Session, Depends(get_db)]
Responses = dict[int | str, dict[str, Any]]
Limited = [Depends(limit_statements)]


def _row(db: Session, user: CurrentUser, waiting_id: uuid.UUID) -> ExpenseWaitingStatement:
    try:
        return waiting.get_waiting(db, user, waiting_id)
    except waiting.WaitingMissingError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None


def _bank_of(row: ExpenseWaitingStatement, bank: str | None) -> str:
    return bank or row.bank or FORMATS[0]


@router.post(
    "",
    response_model=ExpenseWaitingResponse,
    status_code=201,
    operation_id="keep_expense_waiting_statement",
    dependencies=Limited,
    responses={
        **FILE_RESPONSES,
        **NOT_FOUND,
        409: {
            "model": ErrorResponse,
            "description": "Ten files wait already (code: expense_waiting_limit_reached)",
        },
    },
)
async def keep_statement(
    file: UploadFile,
    user: CurrentUser,
    db: Db,
    bank: Annotated[
        str | None,
        Form(max_length=40, description="An id of `GET /expenses/banks`, when it is known."),
    ] = None,
) -> ExpenseWaitingResponse:
    """Hand a PDF statement (up to 10 MB) to a connected assistant. Nothing of it is added
    yet. The file is deleted when the assistant adds it, when the member takes it back, or
    after a day."""
    data = await read_file(file)
    try:
        if bank is not None:
            banks.bank_of(db, user, bank)
        row = waiting.keep(db, user, name=file.filename or "", bank=bank, data=data)
    except banks.BankMissingError:
        raise ApiError(404, ErrorCode.EXPENSE_NOT_FOUND) from None
    except StatementError as error:
        raise file_error(error) from None
    except waiting.WaitingLimitError:
        raise ApiError(409, ErrorCode.EXPENSE_WAITING_LIMIT_REACHED) from None
    db.commit()
    return ExpenseWaitingResponse.model_validate(row)


@router.get("", response_model=ExpenseWaitingPage, operation_id="list_expense_waiting_statements")
def list_waiting_statements(user: CurrentUser, page: Pagination, db: Db) -> ExpenseWaitingPage:
    """The statements that wait for an assistant, the latest first."""
    rows, total = waiting.list_waiting(db, user, limit=page.limit, offset=page.offset)
    return ExpenseWaitingPage(
        items=[ExpenseWaitingResponse.model_validate(row) for row in rows],
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.get(
    "/{waiting_id}/text",
    response_model=ExpenseWaitingText,
    operation_id="read_expense_waiting_statement",
    dependencies=Limited,
    responses={**FILE_RESPONSES, **NOT_FOUND},
)
async def read_waiting_text(
    waiting_id: uuid.UUID,
    user: CurrentUser,
    db: Db,
    start: Annotated[int, Query(ge=0, description="`next` of the answer before.")] = 0,
) -> ExpenseWaitingText:
    """The words of the file as the section reads them, in parts, without the numbers of
    accounts and cards."""
    row = _row(db, user, waiting_id)
    try:
        text = await run_in_threadpool(waiting.text_of, row.data)
    except StatementError as error:
        raise file_error(error) from None
    end = start + waiting.MAX_TEXT
    return ExpenseWaitingText(text=text[start:end], next=end if end < len(text) else None)


@router.post(
    "/{waiting_id}/check",
    response_model=ExpenseStatementCheck,
    operation_id="check_expense_waiting_statement",
    dependencies=Limited,
    responses={**FILE_RESPONSES, **NOT_FOUND},
)
async def check_waiting(
    waiting_id: uuid.UUID, body: ExpenseWaitingAnswer, user: CurrentUser, db: Db
) -> ExpenseStatementCheck:
    """Compare the operations an assistant has found with the file, without storing them. An
    operation counts only when the file has its day and its sum."""
    row = _row(db, user, waiting_id)
    return await check_answer(db, user, row.data, _bank_of(row, body.bank), body.answer)


@router.post(
    "/{waiting_id}/check-bank",
    response_model=ExpenseBankCheck,
    operation_id="check_expense_waiting_bank",
    dependencies=Limited,
    responses={**FILE_RESPONSES, **NOT_FOUND},
)
async def check_waiting_bank(
    waiting_id: uuid.UUID, body: ExpenseWaitingTemplate, user: CurrentUser, db: Db
) -> ExpenseBankCheck:
    """Try a template of an unknown bank on the file, without storing the template."""
    return await check_template(body.template, _row(db, user, waiting_id).data)


@router.post(
    "/{waiting_id}/add",
    response_model=ExpenseImportResponse,
    operation_id="add_expense_waiting_statement",
    dependencies=Limited,
    responses={**FILE_RESPONSES, **NOT_FOUND},
)
async def add_waiting(
    waiting_id: uuid.UUID, body: ExpenseWaitingAdd, user: CurrentUser, db: Db
) -> ExpenseImportResponse:
    """Add the statement like `POST /expenses/statements`: whole, with the operations an
    assistant has found, or as it is. With `partly` nothing is added and the file waits on;
    after `added` the file is gone."""
    row = _row(db, user, waiting_id)
    read = await read_data(db, user, row.data, _bank_of(row, body.bank))
    result = await add_read(db, user, read, answer=body.answer, as_is=body.as_is)
    if result.status is ExpenseImportStatus.ADDED:
        db.delete(row)
        db.commit()
    return result


@router.delete(
    "/{waiting_id}",
    status_code=204,
    operation_id="drop_expense_waiting_statement",
    responses=NOT_FOUND,
)
def drop_waiting(waiting_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    """Take a file back: it is deleted, and nothing is added."""
    db.delete(_row(db, user, waiting_id))
    db.commit()
    return Response(status_code=204)
