"""LifeBase backend entry point.

Run locally (from the repository root):
    .\\.venv\\Scripts\\python.exe -m uvicorn app.main:app --app-dir backend --reload
"""

from fastapi import APIRouter, Depends, FastAPI

from app.core.assistant_log import register_assistant_log
from app.core.csrf import register_csrf_protection
from app.core.errors import AUTH_ERROR_RESPONSES, COMMON_ERROR_RESPONSES, register_error_handlers
from app.core.log_setup import configure_logging
from app.core.security import require_auth
from app.routers import (
    app_invites,
    assistant_tools,
    assistants,
    auth,
    auth_google,
    auth_tokens,
    avatars,
    body_weights,
    expense_banks,
    expense_statements,
    expenses,
    feedback,
    friends,
    health,
    invitations,
    invite_senders,
    invites,
    labels,
    mcp,
    media,
    personal,
    planner,
    program_samples,
    programs,
    reminders,
    storage,
    titles,
    watchlists,
    workouts,
)

API_V1_PREFIX = "/api/v1"
# The API contract's name and version in the OpenAPI schema. Constant, not from settings:
# the committed schema (docs/api/openapi.json) must not depend on a deployment's .env.
API_TITLE = "LifeBase API"
API_VERSION = "0.1.0"

# Secure by default: endpoints require a signed-in user unless their router is listed here.
# Adding a router to this list is a security decision; tests list the public paths too.
PUBLIC_ROUTERS: list[APIRouter] = [
    health.router,
    auth_google.router,
    auth_tokens.router,
    # Uploaded avatars by unguessable address (agreed in stage 4, step 8).
    avatars.router,
    # Whose invite link it is, before sign-in (agreed after stage 11).
    invite_senders.router,
]
PROTECTED_ROUTERS: list[APIRouter] = [
    auth.router,
    watchlists.router,
    invites.router,
    app_invites.router,
    invitations.router,
    titles.router,
    labels.router,
    media.router,
    programs.router,
    program_samples.router,
    body_weights.router,
    expense_banks.router,
    expense_statements.router,
    expenses.router,
    friends.router,
    personal.router,
    storage.router,
    workouts.router,
    feedback.router,
    reminders.router,
    assistants.router,
    assistant_tools.router,
    planner.router,
]


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(title=API_TITLE, version=API_VERSION)
    register_error_handlers(app)
    register_csrf_protection(app)
    register_assistant_log(app)
    # MCP and OAuth: their addresses are set by the protocols, outside /api/v1. `/mcp` checks
    # its token itself, because it has to answer 401 in a way of its own.
    app.include_router(mcp.router)
    for router in PUBLIC_ROUTERS:
        app.include_router(router, prefix=API_V1_PREFIX, responses=COMMON_ERROR_RESPONSES)
    for router in PROTECTED_ROUTERS:
        app.include_router(
            router,
            prefix=API_V1_PREFIX,
            dependencies=[Depends(require_auth)],
            responses={**COMMON_ERROR_RESPONSES, **AUTH_ERROR_RESPONSES},
        )
    return app


app = create_app()
