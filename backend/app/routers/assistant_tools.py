"""The tools of a connected assistant as plain requests, for one that has a key but no MCP."""

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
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

# Read by hand to say what is wrong with it: a command line of Windows spoils every letter
# that is not Latin, and from a bare 400 an assistant cannot guess that.
ARGUMENTS = {
    "requestBody": {
        "description": "The arguments of the tool",
        "content": {"application/json": {"schema": {"type": "object"}}},
    }
}
NOT_JSON = (
    "The body is not a JSON object in UTF-8. The command line of Windows spoils letters that "
    "are not Latin: write the body into a file in UTF-8 and send it with --data-binary @file."
)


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
    openapi_extra=ARGUMENTS,
    responses={
        400: {
            "model": ErrorResponse,
            "description": "The body is not a JSON object in UTF-8 (code: bad_request)",
        },
        404: {
            "model": ErrorResponse,
            "description": "No such tool, or it is not allowed (code: not_found)",
        },
    },
)
async def call_tool(
    name: str,
    request: Request,
    caller: CurrentAssistant,
    settings: Annotated[Settings, Depends(get_settings)],
) -> JSONResponse:
    """Use a tool. The answer and its status are the ones of the operation behind it."""
    tool = tools.find_tool(caller, name)
    if tool is None:
        raise ApiError(404, ErrorCode.NOT_FOUND)
    try:
        arguments: Any = json.loads(await request.body() or b"{}")
    except ValueError:
        arguments = None
    if not isinstance(arguments, dict):
        wrong = {"error": {"code": ErrorCode.BAD_REQUEST}, "meaning": NOT_JSON}
        return JSONResponse(wrong, status_code=400)
    token = request.headers["authorization"].partition(" ")[2].strip()
    result = await tools.Call(request.app, settings, caller, token).run(tool, arguments)
    return JSONResponse(result.data, status_code=result.status)
