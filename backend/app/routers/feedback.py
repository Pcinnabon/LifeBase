"""Feedback: a member reports a problem or an idea. There is nothing to read here."""

import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from pydantic import BeforeValidator, Field, StringConstraints
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db, get_session_factory
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.core.storage import FileStorage, get_storage
from app.models import FeedbackKind, FeedbackMessage
from app.models.feedback import APP_VERSION_MAX_LENGTH, DEVICE_MAX_LENGTH
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.feedback import FeedbackReceipt
from app.services.feedback import MAX_PHOTOS, NewFeedback, send_letter, submit
from app.services.pictures import MAX_UPLOAD_BYTES, UnsupportedImageError

router = APIRouter(prefix="/feedback", tags=["feedback"])
_limit_feedback = limit_per_user("feedback", lambda settings: settings.rate_limit_feedback)

TEXT_MAX_LENGTH = 4000


def _plain_line_breaks(value: object) -> object:
    """A browser sends every line break of a form as two characters."""
    return value.replace("\r\n", "\n") if isinstance(value, str) else value


def _one_line(value: object) -> object:
    """Without line breaks: a fact about the client cannot look like several."""
    return " ".join(value.split()) if isinstance(value, str) else value


def _send(message_id: uuid.UUID, settings: Settings, storage: FileStorage) -> None:
    """After the answer: the member does not wait for the mail server."""
    with get_session_factory()() as session:
        message = session.get(FeedbackMessage, message_id)
        if message is not None:
            send_letter(session, storage, settings, message)


@router.post(
    "",
    response_model=FeedbackReceipt,
    status_code=201,
    operation_id="send_feedback",
    dependencies=[Depends(_limit_feedback)],
    responses={
        400: {"model": ErrorResponse, "description": "Not a picture (code: unsupported_image)"},
        413: {
            "model": ErrorResponse,
            "description": "A photo over 5 MB (code: file_too_large)",
        },
        **RATE_LIMIT_RESPONSE,
    },
)
def send(
    kind: Annotated[FeedbackKind, Form()],
    text: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=TEXT_MAX_LENGTH),
        # The last one runs first.
        BeforeValidator(_plain_line_breaks),
        Form(),
    ],
    user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    storage: Annotated[FileStorage, Depends(get_storage)],
    settings: Annotated[Settings, Depends(get_settings)],
    later: BackgroundTasks,
    app_version: Annotated[
        str | None,
        StringConstraints(max_length=APP_VERSION_MAX_LENGTH),
        BeforeValidator(_one_line),
        Form(),
    ] = None,
    device: Annotated[
        str | None,
        StringConstraints(max_length=DEVICE_MAX_LENGTH),
        BeforeValidator(_one_line),
        Form(),
    ] = None,
    photos: Annotated[list[UploadFile] | None, Field(max_length=MAX_PHOTOS), File()] = None,
) -> FeedbackReceipt:
    """Tell the people who run this server about a problem or an idea.

    Up to three photos (JPEG, PNG or WebP, up to 5 MB each); they are made smaller and lose
    their metadata. `app_version` and `device` describe the client. The message goes out as
    a letter with the member's display name and nickname, and a copy stays on the server.
    """
    files = []
    for photo in photos or []:
        data = photo.file.read(MAX_UPLOAD_BYTES + 1)
        if len(data) > MAX_UPLOAD_BYTES:
            raise ApiError(413, ErrorCode.FILE_TOO_LARGE)
        files.append(data)
    new = NewFeedback(kind=kind, text=text, app_version=app_version or None, device=device or None)
    try:
        message = submit(db, storage, user, new, files, max_kept=settings.max_feedback_per_user)
    except UnsupportedImageError:
        raise ApiError(400, ErrorCode.UNSUPPORTED_IMAGE) from None
    if settings.sends_mail:
        later.add_task(_send, message.id, settings, storage)
    return FeedbackReceipt.model_validate(message)
