"""The log of what connected assistants change, for the member to look through.

Every request of an assistant that changes data leaves the operation (or what a tool has done
with it) and how it ended, refused ones too. Only a request with a mistake in it leaves
nothing: it changed nothing, and the assistant sends it again corrected. What was in the
request is never kept: the member sees it in the section.
"""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.exc import IntegrityError

from app.core.db import get_session_factory
from app.models import AssistantAction
from app.services.assistants.connections import CONFIRMED, LOGGED_AS, Caller, is_change


def _write(caller: Caller, operation: str, status_code: int, confirm: str | None) -> None:
    with get_session_factory()() as session:
        session.add(
            AssistantAction(
                user_id=caller.user_id,
                connection_id=caller.connection_id,
                operation=operation,
                status_code=status_code,
                confirm=confirm,
            )
        )
        try:
            session.commit()
        except IntegrityError:
            # Disconnected in the meantime, and its log has gone with it.
            session.rollback()


def register_assistant_log(app: FastAPI) -> None:
    @app.middleware("http")
    async def log_assistant_changes(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        response = await call_next(request)
        caller = getattr(request.state, "assistant", None)
        operation = getattr(request.scope.get("route"), "operation_id", None)
        if (
            isinstance(caller, Caller)
            and operation
            and is_change(operation)
            and response.status_code != 422
        ):
            said = LOGGED_AS.get() or operation
            await run_in_threadpool(_write, caller, said, response.status_code, CONFIRMED.get())
        return response
