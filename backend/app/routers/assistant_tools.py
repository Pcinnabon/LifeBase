"""The tools of a connected assistant as plain requests, for one that has a key but no MCP."""

from typing import Annotated, Any

from fastapi import APIRouter, Body, Depends, Request
from fastapi.responses import JSONResponse

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.core.security import CurrentAssistant
from app.models import AssistantPermission
from app.schemas.assistants import AssistantTool, AssistantToolList
from app.schemas.errors import ErrorCode, ErrorResponse
from app.services.assistants import tools
from app.services.assistants.guide import short_guide

router = APIRouter(prefix="/assistant/tools", tags=["assistants"])


@router.get("", response_model=AssistantToolList, operation_id="list_assistant_tools")
def list_tools(request: Request, caller: CurrentAssistant) -> AssistantToolList:
    """The rules, and the tools this connection may use."""
    return AssistantToolList(
        rules=short_guide(),
        items=[
            AssistantTool(
                name=tool.name,
                description=tool.description,
                changes=tool.permission is not AssistantPermission.EXPENSES_READ,
                input_schema=tools.schema_of(request.app, tool),
            )
            for tool in tools.tools_of(caller)
        ],
    )


@router.post(
    "/{name}",
    operation_id="call_assistant_tool",
    responses={
        404: {
            "model": ErrorResponse,
            "description": "No such tool, or it is not allowed (code: not_found)",
        }
    },
)
async def call_tool(
    name: str,
    request: Request,
    caller: CurrentAssistant,
    settings: Annotated[Settings, Depends(get_settings)],
    arguments: Annotated[dict[str, Any] | None, Body()] = None,
) -> JSONResponse:
    """Use a tool. The answer and its status are the ones of the operation behind it."""
    tool = tools.find_tool(caller, name)
    if tool is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    token = request.headers["authorization"].partition(" ")[2].strip()
    result = await tools.Call(request.app, settings, caller, token).run(tool, arguments or {})
    return JSONResponse(result.data, status_code=result.status)
