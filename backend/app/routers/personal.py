"""The section Personal: errands and chores. Only the member sees them; one given to a
friend is seen by the two of them."""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import CurrentUser
from app.models import (
    Errand,
    ErrandImportance,
    ErrandLabel,
    ErrandLabelIcon,
    ErrandOrigin,
    ErrandStatus,
    User,
)
from app.schemas.errands import (
    ErrandClosed,
    ErrandCreate,
    ErrandDetails,
    ErrandFilter,
    ErrandHome,
    ErrandLabelCreate,
    ErrandLabelPage,
    ErrandLabelResponse,
    ErrandLabelUpdate,
    ErrandMove,
    ErrandPage,
    ErrandResponse,
    ErrandsAdded,
    ErrandsCheck,
    ErrandsCreate,
    ErrandsRequest,
    ErrandStepDone,
    ErrandsText,
    ErrandTemplatePage,
    ErrandTemplateResponse,
    ErrandTemplateSave,
    ErrandUpdate,
    ErrandView,
    ErrandWhen,
)
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.services.errands import (
    assistant,
    errands,
    labels,
    listing,
    repeats,
    templates,
)
from app.services.errands.errors import ErrandError

router = APIRouter(prefix="/personal", tags=["personal"])
Responses = dict[int | str, dict[str, Any]]


Db = Annotated[Session, Depends(get_db)]
CurrentSettings = Annotated[Settings, Depends(get_settings)]


# The plan of the day answers with these too.
ERRAND_STATUS = {
    ErrorCode.ERRAND_NOT_FOUND: 404,
    ErrorCode.ERRAND_LABEL_NOT_FOUND: 404,
    ErrorCode.ERRAND_TEMPLATE_NOT_FOUND: 404,
    ErrorCode.ERRAND_NOT_ALLOWED: 403,
    ErrorCode.ERRAND_PERSON_INVALID: 400,
    ErrorCode.ERRAND_REPEAT_INVALID: 400,
    ErrorCode.ERRAND_HOURS_INVALID: 400,
}


@contextmanager
def _saving(db: Session) -> Iterator[None]:
    """Commit what the block did, or answer with the code of what went wrong."""
    try:
        yield
    except ErrandError as error:
        db.rollback()
        raise ApiError(ERRAND_STATUS.get(error.code, 409), error.code) from None
    db.commit()


def _up_to_date(me: CurrentUser, db: Db) -> User:
    """The member's series brought up to today before anything is shown."""
    if repeats.roll(db, me):
        db.commit()
    return me


Today = Annotated[User, Depends(_up_to_date)]


def _error(status: int, text: str) -> Responses:
    return {status: {"model": ErrorResponse, "description": text}}


NOT_FOUND = _error(404, "No such errand that the member sees (code: errand_not_found)")
NOT_ALLOWED = _error(403, "It is somebody else's to change or to close (code: errand_not_allowed)")
CLOSED = _error(409, "It is closed already (code: errand_closed)")
INVALID = _error(
    400,
    "Not a friend (code: errand_person_invalid), the rule never comes "
    "(code: errand_repeat_invalid), or it ends before it starts (code: errand_hours_invalid)",
)
SAVE_CONFLICT = _error(
    409,
    "Too many open errands (code: errand_limit_reached), or it is closed already "
    "(code: errand_closed)",
)
LABEL_NOT_FOUND = _error(404, "No such label (code: errand_label_not_found)")
TEMPLATE_NOT_FOUND = _error(
    404,
    "No such template (code: errand_template_not_found) or no such label "
    "(code: errand_label_not_found)",
)


def _one(db: Session, me: User, errand: Errand) -> ErrandResponse:
    return listing.describe(db, me, [errand])[0]


# --- Lists ---


@router.get("/home", response_model=ErrandHome, operation_id="get_errand_home")
def get_home(me: Today, db: Db) -> ErrandHome:
    """How many errands stand in every list; the labels bring their own numbers."""
    return listing.home(db, me)


@router.get("/errands", response_model=ErrandPage, operation_id="list_errands")
def list_my_errands(
    me: Today,
    page: Pagination,
    db: Db,
    view: Annotated[ErrandView, Query(description="Closed and done ones come newest first.")] = (
        ErrandView.OPEN
    ),
    whose: Annotated[
        ErrandFilter | None,
        Query(description="Null: every one but those a friend still waits for an answer about."),
    ] = None,
    when: Annotated[ErrandWhen | None, Query(description="Null: also those without a day.")] = None,
    label_id: Annotated[uuid.UUID | None, Query(description="Only with this label.")] = None,
    unlabelled: Annotated[bool, Query(description="Only without a label.")] = False,
    importance: Annotated[ErrandImportance | None, Query()] = None,
    repeating: Annotated[bool, Query(description="Only what repeats.")] = False,
    q: Annotated[str | None, Query(max_length=100, description="In the title.")] = None,
) -> ErrandPage:
    items, total = listing.list_errands(
        db,
        me,
        limit=page.limit,
        offset=page.offset,
        view=view,
        whose=whose,
        when=when,
        label_id=label_id,
        unlabelled=unlabelled,
        importance=importance,
        repeating=repeating,
        search=q,
    )
    return ErrandPage(items=items, total=total, limit=page.limit, offset=page.offset)


# --- An assistant ---


@router.get(
    "/errands/assistant-request",
    response_model=ErrandsRequest,
    operation_id="get_errands_request",
)
def get_errands_request(me: CurrentUser, db: Db) -> ErrandsRequest:
    """A text for any assistant: it turns the member's own words into JSON for LifeBase. It
    holds today's date and the names of the member's labels and friends, no errands."""
    return ErrandsRequest(text=assistant.errands_request(db, me))


@router.post("/errands/check", response_model=ErrandsCheck, operation_id="check_errands")
def check_errands(body: ErrandsText, me: CurrentUser, db: Db) -> ErrandsCheck:
    """Read an assistant's answer as it is. Stores nothing: the member looks it through."""
    return assistant.read_errands(db, me, body.text)


@router.post(
    "/errands/batch",
    response_model=ErrandsAdded,
    status_code=201,
    operation_id="create_errands",
    responses={**INVALID, **LABEL_NOT_FOUND, **SAVE_CONFLICT},
)
def create_errands(
    body: ErrandsCreate, me: CurrentUser, db: Db, settings: CurrentSettings
) -> ErrandsAdded:
    """Add the errands of an assistant the member has looked through: all or none."""
    with _saving(db):
        for one in body.errands:
            errands.create(
                db,
                me,
                one,
                max_open=settings.max_open_errands,
                origin=ErrandOrigin.ASSISTANT,
            )
    return ErrandsAdded(added=len(body.errands))


# --- One errand ---


@router.post(
    "/errands",
    response_model=ErrandDetails,
    status_code=201,
    operation_id="create_errand",
    responses={
        200: {"model": ErrandDetails, "description": "`dry_run`: nothing was stored"},
        **INVALID,
        **_error(404, "No such errand or label (code: errand_not_found, errand_label_not_found)"),
        **SAVE_CONFLICT,
    },
)
def create_my_errand(
    body: ErrandCreate,
    me: CurrentUser,
    db: Db,
    settings: CurrentSettings,
    response: Response,
    dry_run: Annotated[
        bool, Query(description="Show how it would be stored, and store nothing.")
    ] = False,
) -> ErrandDetails:
    """Add an errand; with `repeat` also its series. The same `id` again adds nothing. The
    section turns on by itself."""
    if dry_run:
        try:
            errand = errands.create(db, me, body, max_open=settings.max_open_errands)
            shown = listing.details(db, me, errand.id)
        except ErrandError as error:
            raise ApiError(ERRAND_STATUS.get(error.code, 409), error.code) from None
        finally:
            db.rollback()
        response.status_code = 200
        return shown
    with _saving(db):
        errand = errands.create(db, me, body, max_open=settings.max_open_errands)
    return listing.details(db, me, errand.id)


@router.get(
    "/errands/{errand_id}",
    response_model=ErrandDetails,
    operation_id="get_errand",
    responses=NOT_FOUND,
)
def get_my_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> ErrandDetails:
    """An errand with its steps and the next days of its series."""
    with _saving(db):
        found = listing.details(db, me, errand_id)
    return found


@router.patch(
    "/errands/{errand_id}",
    response_model=ErrandDetails,
    operation_id="update_errand",
    responses={**INVALID, **NOT_FOUND, **NOT_ALLOWED, **SAVE_CONFLICT},
)
def update_my_errand(
    errand_id: uuid.UUID, body: ErrandUpdate, me: CurrentUser, db: Db
) -> ErrandDetails:
    """Change an errand, with `for_series` also those to come; `repeat` changes the rule."""
    with _saving(db):
        errands.update(db, me, errand_id, body)
    return listing.details(db, me, errand_id)


@router.delete(
    "/errands/{errand_id}",
    status_code=204,
    operation_id="delete_errand",
    responses={**NOT_FOUND, **NOT_ALLOWED},
)
def delete_my_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> Response:
    """Delete an errand, and its series when it is the open one. To
    leave out one time only, skip it."""
    with _saving(db):
        errands.remove(db, me, errand_id)
    return Response(status_code=204)


def _close(db: Session, me: User, errand_id: uuid.UUID, status: ErrandStatus) -> ErrandClosed:
    with _saving(db):
        errand, following = errands.close(db, me, errand_id, status)
    return ErrandClosed(
        errand=_one(db, me, errand),
        next=None if following is None else _one(db, me, following),
    )


CLOSE_RESPONSES: Responses = {**NOT_FOUND, **NOT_ALLOWED, **CLOSED}


@router.post(
    "/errands/{errand_id}/done",
    response_model=ErrandClosed,
    operation_id="finish_errand",
    responses=CLOSE_RESPONSES,
)
def finish_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> ErrandClosed:
    """Done. A series goes on with its next errand."""
    return _close(db, me, errand_id, ErrandStatus.DONE)


@router.post(
    "/errands/{errand_id}/skip",
    response_model=ErrandClosed,
    operation_id="skip_errand",
    responses=CLOSE_RESPONSES,
)
def skip_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> ErrandClosed:
    """Not this time. A series goes on with its next errand."""
    return _close(db, me, errand_id, ErrandStatus.SKIPPED)


@router.post(
    "/errands/{errand_id}/reopen",
    response_model=ErrandResponse,
    operation_id="reopen_errand",
    responses={
        **NOT_FOUND,
        **NOT_ALLOWED,
        **_error(
            409,
            "It is open, was missed, a newer one of its series is closed, or it is no longer "
            "the friend's to do (code: errand_not_reopenable)",
        ),
    },
)
def reopen_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> ErrandResponse:
    """Take "done" or "skipped" back, with the next errand it has brought."""
    with _saving(db):
        errand = errands.reopen(db, me, errand_id)
    return _one(db, me, errand)


@router.post(
    "/errands/{errand_id}/move",
    response_model=ErrandResponse,
    operation_id="move_errand",
    responses={**INVALID, **CLOSE_RESPONSES},
)
def move_errand(errand_id: uuid.UUID, body: ErrandMove, me: CurrentUser, db: Db) -> ErrandResponse:
    """Another day for this errand alone; its series keeps the rule."""
    with _saving(db):
        errand = errands.move(db, me, errand_id, body.date, body.time)
    return _one(db, me, errand)


@router.post(
    "/errands/{errand_id}/accept",
    response_model=ErrandResponse,
    operation_id="accept_errand",
    responses=CLOSE_RESPONSES,
)
def accept_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> ErrandResponse:
    """ "I will do it", says the friend it was given to."""
    with _saving(db):
        errand = errands.accept(db, me, errand_id)
    return _one(db, me, errand)


@router.post(
    "/errands/{errand_id}/decline",
    status_code=204,
    operation_id="decline_errand",
    responses=CLOSE_RESPONSES,
)
def decline_errand(errand_id: uuid.UUID, me: CurrentUser, db: Db) -> Response:
    """ "I cannot": the errand goes back to its owner."""
    with _saving(db):
        errands.decline(db, me, errand_id)
    return Response(status_code=204)


@router.put(
    "/errands/{errand_id}/steps/{step_id}",
    response_model=ErrandDetails,
    operation_id="tick_errand_step",
    responses={**NOT_FOUND, **CLOSED},
)
def tick_step(
    errand_id: uuid.UUID, step_id: uuid.UUID, body: ErrandStepDone, me: CurrentUser, db: Db
) -> ErrandDetails:
    with _saving(db):
        errands.tick_step(db, me, errand_id, step_id, done=body.done)
    return listing.details(db, me, errand_id)


# --- Labels ---


def _label(label: ErrandLabel, open_count: int) -> ErrandLabelResponse:
    return ErrandLabelResponse(
        id=label.id,
        name=label.name,
        icon=ErrandLabelIcon(label.icon),
        open_count=open_count,
    )


@router.get("/labels", response_model=ErrandLabelPage, operation_id="list_errand_labels")
def list_my_labels(me: CurrentUser, page: Pagination, db: Db) -> ErrandLabelPage:
    """The member's labels by name."""
    rows = labels.all_labels(db, me)
    counts = labels.open_counts(db, me)
    shown = rows[page.offset : page.offset + page.limit]
    return ErrandLabelPage(
        items=[_label(row, counts.get(row.id, 0)) for row in shown],
        total=len(rows),
        limit=page.limit,
        offset=page.offset,
    )


LABEL_CONFLICT = _error(
    409,
    "There is one with this name (code: errand_label_exists) or too many labels "
    "(code: errand_label_limit_reached)",
)


@router.post(
    "/labels",
    response_model=ErrandLabelResponse,
    status_code=201,
    operation_id="create_errand_label",
    responses=LABEL_CONFLICT,
)
def create_my_label(
    body: ErrandLabelCreate, me: CurrentUser, db: Db, settings: CurrentSettings
) -> ErrandLabelResponse:
    with _saving(db):
        label = labels.create_label(
            db,
            me,
            body.name,
            body.icon,
            max_labels=settings.max_errand_labels,
        )
    return _label(label, 0)


@router.patch(
    "/labels/{label_id}",
    response_model=ErrandLabelResponse,
    operation_id="update_errand_label",
    responses={**LABEL_NOT_FOUND, **LABEL_CONFLICT},
)
def update_my_label(
    label_id: uuid.UUID, body: ErrandLabelUpdate, me: CurrentUser, db: Db
) -> ErrandLabelResponse:
    with _saving(db):
        label = labels.get_label(db, me, label_id)
        labels.update_label(db, me, label, name=body.name, icon=body.icon)
    return _label(label, labels.open_counts(db, me).get(label.id, 0))


@router.delete(
    "/labels/{label_id}",
    status_code=204,
    operation_id="delete_errand_label",
    responses=LABEL_NOT_FOUND,
)
def delete_my_label(label_id: uuid.UUID, me: CurrentUser, db: Db) -> Response:
    """Delete a label; the errands stay."""
    with _saving(db):
        db.delete(labels.get_label(db, me, label_id))
    return Response(status_code=204)


# --- Templates ---


@router.get("/templates", response_model=ErrandTemplatePage, operation_id="list_errand_templates")
def list_my_templates(me: CurrentUser, page: Pagination, db: Db) -> ErrandTemplatePage:
    items, total = templates.list_templates(db, me, limit=page.limit, offset=page.offset)
    return ErrandTemplatePage(items=items, total=total, limit=page.limit, offset=page.offset)


TEMPLATE_CONFLICT = _error(
    409,
    "Too many templates (code: errand_template_limit_reached)",
)


@router.post(
    "/templates",
    response_model=ErrandTemplateResponse,
    status_code=201,
    operation_id="create_errand_template",
    responses={**LABEL_NOT_FOUND, **TEMPLATE_CONFLICT},
)
def create_my_template(
    body: ErrandTemplateSave, me: CurrentUser, db: Db, settings: CurrentSettings
) -> ErrandTemplateResponse:
    with _saving(db):
        template = templates.create_template(
            db, me, body, max_templates=settings.max_errand_templates
        )
    return templates.response_of(db, me, template)


@router.put(
    "/templates/{template_id}",
    response_model=ErrandTemplateResponse,
    operation_id="update_errand_template",
    responses={**TEMPLATE_NOT_FOUND, **TEMPLATE_CONFLICT},
)
def update_my_template(
    template_id: uuid.UUID, body: ErrandTemplateSave, me: CurrentUser, db: Db
) -> ErrandTemplateResponse:
    with _saving(db):
        template = templates.update_template(db, me, template_id, body)
    return templates.response_of(db, me, template)


@router.delete(
    "/templates/{template_id}",
    status_code=204,
    operation_id="delete_errand_template",
    responses=TEMPLATE_NOT_FOUND,
)
def delete_my_template(template_id: uuid.UUID, me: CurrentUser, db: Db) -> Response:
    with _saving(db):
        db.delete(templates.get_template(db, me, template_id))
    return Response(status_code=204)
