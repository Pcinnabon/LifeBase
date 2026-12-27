"""The log of what connected assistants change, for the member to look through.

Every request of an assistant that changes data leaves the operation and how it ended,
refused ones too. What was in the request is never kept: the member sees it in the section.
"""

from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.concurrency import run_in_threadpool

from app.core.db import get_session_factory
from app.models import AssistantAction
from app.services.assistants.connections import Caller, is_change


def _write(caller: Caller, operation: str, status_code: int) -> None:
    with get_session_factory()() as session:
        session.add(
            AssistantAction(
                user_id=caller.user.id,
                connection_id=caller.connection.id,
                operation=operation,
                status_code=status_code,
            )
        )
        session.commit()


def register_assistant_log(app: FastAPI) -> None:
    @app.middleware("http")
    async def log_assistant_changes(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        response = await call_next(request)
        caller = getattr(request.state, "assistant", None)
        operation = getattr(request.scope.get("route"), "operation_id", None)
        if isinstance(caller, Caller) and operation and is_change(operation):
            await run_in_threadpool(_write, caller, operation, response.status_code)
        return response
