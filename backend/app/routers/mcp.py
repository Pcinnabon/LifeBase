"""LifeBase as an MCP server, and the addresses by which an assistant connects to it.

MCP is how assistants use outside services: they ask for the list of tools and call them.
This is the small part of it LifeBase needs, without a library: one address, one JSON answer
to one request, no sessions and no streams, so any server instance can answer. Two eras of
the protocol are spoken: with a handshake (2025-03-26 to 2025-11-25) and without one
(2026-07-28).

These addresses belong to protocols and not to `/api/v1`, so they are outside the OpenAPI
schema. `/mcp` needs a token like any endpoint; the others are public, as OAuth needs them,
and give nothing without the member's yes on the website.
"""

import json
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db, get_session_factory
from app.core.errors import ApiError
from app.core.rate_limiting import limit_per_client
from app.core.security import assistant_caller, bearer_scheme, check_assistant
from app.core.version import app_version
from app.models import AssistantPermission
from app.schemas.errors import ErrorCode
from app.services.assistants import sign_in, tools
from app.services.assistants.connections import Caller, is_assistant_token
from app.services.assistants.guide import short_guide

router = APIRouter(include_in_schema=False)

NEWEST = "2026-07-28"
WITH_HANDSHAKE = ("2025-11-25", "2025-06-18", "2025-03-26")
VERSIONS = (NEWEST, *WITH_HANDSHAKE)
META = "io.modelcontextprotocol/"
TOOLS_TTL_MS = 3_600_000
MAX_BODY = 2 * 1024 * 1024

PARSE_ERROR, INVALID_REQUEST, NO_METHOD, INVALID_PARAMS = -32700, -32600, -32601, -32602
HEADER_MISMATCH, UNSUPPORTED_VERSION = -32020, -32022

CurrentSettings = Annotated[Settings, Depends(get_settings)]
_limit = Depends(
    limit_per_client("assistant_sign_in", lambda settings: settings.rate_limit_assistant_sign_in)
)


class _RpcError(Exception):
    def __init__(self, code: int, message: str, status: int = 200, data: Any = None) -> None:
        super().__init__(message)
        self.code, self.message, self.status, self.data = code, message, status, data


def _failed(request_id: Any, error: _RpcError) -> JSONResponse:
    body: dict[str, Any] = {"code": error.code, "message": error.message}
    if error.data is not None:
        body["data"] = error.data
    return JSONResponse({"jsonrpc": "2.0", "id": request_id, "error": body}, error.status)


def _who_are_you(settings: Settings, *, known: bool) -> JSONResponse:
    """The answer that makes an assistant start connecting."""
    said = f'resource_metadata="{settings.public_url}/.well-known/oauth-protected-resource"'
    scopes = " ".join(one.value for one in AssistantPermission)
    wrong = 'error="invalid_token", ' if known else ""
    return JSONResponse(
        {"error": {"code": ErrorCode.NOT_AUTHENTICATED}},
        401,
        {"WWW-Authenticate": f'Bearer {wrong}{said}, scope="{scopes}"'},
    )


def _caller(settings: Settings, token: str) -> Caller:
    # A session of its own, closed before the tool runs: the tool's request opens another.
    with get_session_factory()() as session:
        caller = assistant_caller(session, settings, token)
        check_assistant(caller, "call_assistant_tool")
        return caller


@router.post("/mcp")
async def mcp(request: Request, settings: CurrentSettings) -> Response:
    # A page of another site must not talk to it from the member's browser.
    if request.headers.get("origin", settings.public_url) != settings.public_url:
        return JSONResponse({"error": {"code": ErrorCode.FORBIDDEN}}, 403)
    given = await bearer_scheme(request)
    if given is None or not is_assistant_token(given.credentials):
        return _who_are_you(settings, known=given is not None)
    try:
        caller = await run_in_threadpool(_caller, settings, given.credentials)
    except ApiError as error:
        if error.status_code == 401:
            return _who_are_you(settings, known=True)
        raise
    request_id = None
    try:
        message = _message(await request.body())
        request_id = message.get("id")
        if request_id is None:
            # A notification, such as "initialized": nothing to answer.
            return Response(status_code=202)
        version = _version(request, message)
        call = tools.Call(request.app, settings, caller, given.credentials)
        result = await _answer(message["method"], message["params"], call)
    except _RpcError as error:
        return _failed(request_id, error)
    if version == NEWEST:
        result["resultType"] = "complete"
        result.setdefault("_meta", {})[f"{META}serverInfo"] = _server_info(settings)
    return JSONResponse({"jsonrpc": "2.0", "id": request_id, "result": result})


@router.get("/mcp")
@router.delete("/mcp")
async def no_streams() -> Response:
    """Sessions and streams of the older protocol, which this server does not have."""
    return Response(status_code=405, headers={"Allow": "POST"})


def _message(body: bytes) -> dict[str, Any]:
    if len(body) > MAX_BODY:
        raise _RpcError(INVALID_REQUEST, "The request is too large", 413)
    try:
        message = json.loads(body)
    except ValueError:
        raise _RpcError(PARSE_ERROR, "Not JSON", 400) from None
    if (
        not isinstance(message, dict)
        or message.get("jsonrpc") != "2.0"
        or not isinstance(message.get("method"), str)
        or not isinstance(message.setdefault("params", {}), dict)
    ):
        raise _RpcError(INVALID_REQUEST, "Not a JSON-RPC request", 400)
    return message


def _version(request: Request, message: dict[str, Any]) -> str:
    """The version of this request. The newest one repeats itself in the headers, and the two
    have to agree."""
    meta = message["params"].get("_meta")
    said = meta.get(f"{META}protocolVersion") if isinstance(meta, dict) else None
    header = request.headers.get("mcp-protocol-version")
    version = said or header or WITH_HANDSHAKE[-1]
    if message["method"] == "initialize":
        # Here the versions are only being agreed on.
        return WITH_HANDSHAKE[0]
    if version not in VERSIONS:
        raise _RpcError(
            UNSUPPORTED_VERSION,
            "Unsupported protocol version",
            400,
            {"supported": list(VERSIONS), "requested": str(version)},
        )
    if version == NEWEST:
        name = message["params"].get("name") if message["method"] == "tools/call" else None
        if (
            header != said
            or request.headers.get("mcp-method") != message["method"]
            or (name is not None and request.headers.get("mcp-name") != name)
        ):
            raise _RpcError(HEADER_MISMATCH, "The headers do not match the body", 400)
    return str(version)


def _server_info(settings: Settings) -> dict[str, str]:
    return {"name": "lifebase", "title": settings.app_name, "version": app_version()}


async def _answer(method: str, params: dict[str, Any], call: tools.Call) -> dict[str, Any]:
    match method:
        case "initialize":
            asked = params.get("protocolVersion")
            return {
                "protocolVersion": asked if asked in WITH_HANDSHAKE else WITH_HANDSHAKE[0],
                "capabilities": {"tools": {}},
                "serverInfo": _server_info(call.settings),
                "instructions": short_guide(),
            }
        case "server/discover":
            return {
                "supportedVersions": list(VERSIONS),
                "capabilities": {"tools": {}},
                "instructions": short_guide(),
                "ttlMs": TOOLS_TTL_MS,
                "cacheScope": "private",
            }
        case "ping":
            return {}
        case "tools/list":
            return {
                "tools": [_described(tool, call) for tool in tools.tools_of(call.caller)],
                "ttlMs": TOOLS_TTL_MS,
                "cacheScope": "private",
            }
        case "tools/call":
            arguments = params.get("arguments") or {}
            tool = tools.find_tool(call.caller, str(params.get("name")))
            if tool is None or not isinstance(arguments, dict):
                raise _RpcError(INVALID_PARAMS, "No such tool, or the member did not allow it")
            result = await call.run(tool, arguments)
            text = json.dumps(result.data, ensure_ascii=False, separators=(",", ":"))
            return {"content": [{"type": "text", "text": text}], "isError": result.is_error}
    raise _RpcError(NO_METHOD, "Method not found", 404)


def _described(tool: tools.Tool, call: tools.Call) -> dict[str, Any]:
    is_reading = tool.permission is AssistantPermission.EXPENSES_READ
    return {
        "name": tool.name,
        "description": tool.description,
        "inputSchema": tools.schema_of(call.app, tool),
        # Programs ask the member before a tool that is not only reading.
        "annotations": {
            "readOnlyHint": is_reading,
            "destructiveHint": tool.permission is AssistantPermission.EXPENSES_DELETE,
            "openWorldHint": False,
        },
    }


# ---- Connecting by a link ----


@router.get("/.well-known/oauth-protected-resource")
@router.get("/.well-known/oauth-protected-resource/mcp")
def resource_document(settings: CurrentSettings) -> dict[str, Any]:
    return sign_in.resource_document(settings)


@router.get("/.well-known/oauth-authorization-server")
def server_document(settings: CurrentSettings) -> dict[str, Any]:
    return sign_in.server_document(settings)


def _refused(error: str) -> JSONResponse:
    """The errors of OAuth have a format of their own (RFC 6749)."""
    status = 401 if error == "invalid_client" else 400
    return JSONResponse({"error": error}, status, {"Cache-Control": "no-store"})


@router.post("/oauth/register", dependencies=[_limit])
async def register(request: Request, settings: CurrentSettings) -> JSONResponse:
    try:
        body = json.loads(await request.body())
    except ValueError:
        body = None
    if not isinstance(body, dict) or settings.secret_key is None:
        return _refused("invalid_client_metadata")
    addresses, name = body.get("redirect_uris"), body.get("client_name")
    try:
        client_id, taken = sign_in.register(
            settings,
            settings.secret_key,
            name if isinstance(name, str) else None,
            addresses if isinstance(addresses, list) else [],
        )
    except sign_in.RequestError as error:
        return _refused(error.error)
    return JSONResponse(
        {
            "client_id": client_id,
            "client_name": name,
            "redirect_uris": taken,
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": "none",
        },
        201,
        {"Cache-Control": "no-store"},
    )


@router.post("/oauth/token", dependencies=[_limit])
async def token(
    request: Request, settings: CurrentSettings, db: Annotated[Session, Depends(get_db)]
) -> JSONResponse:
    form = {key: value for key, value in (await request.form()).items() if isinstance(value, str)}
    if form.get("resource", sign_in.mcp_address(settings)).rstrip("/") != sign_in.mcp_address(
        settings
    ):
        return _refused("invalid_target")
    ways = {"authorization_code": sign_in.exchange, "refresh_token": sign_in.refresh}
    way = ways.get(form.get("grant_type", ""))
    if way is None or settings.secret_key is None:
        return _refused("unsupported_grant_type")
    try:
        tokens = await run_in_threadpool(way, db, form, settings.secret_key)
    except sign_in.RequestError as error:
        # Keeps the end of a connection whose old token somebody has used again.
        db.commit()
        return _refused(error.error)
    db.commit()
    return JSONResponse(
        {
            "access_token": tokens.access,
            "token_type": "Bearer",
            "expires_in": int(sign_in.ACCESS_TTL.total_seconds()),
            "refresh_token": tokens.refresh,
            "scope": tokens.scope,
        },
        headers={"Cache-Control": "no-store"},
    )
