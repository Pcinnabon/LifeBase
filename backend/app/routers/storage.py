"""The section Storage: what a household has at home, what to buy and what to cook. Shared
by the members of the household; the open rows of a receipt only by who added it."""

import uuid
from collections.abc import Sequence
from datetime import date, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, Query, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.rate_limiting import RATE_LIMIT_RESPONSE, limit_per_user
from app.core.security import CurrentUser
from app.core.storage import FileStorage, get_storage
from app.models import (
    ExpenseReceipt,
    Household,
    Meal,
    MovementReason,
    ReceiptRowState,
    Recipe,
    Section,
    ShoppingRow,
    StockAlias,
    StockItem,
    StockLevel,
    StockMovement,
    StockSkip,
    StockUnit,
    StorageCategory,
    StorageOrder,
    StorageReceiptRow,
    User,
)
from app.models.common import utc_now
from app.schemas.errors import ErrorCode, ErrorResponse
from app.schemas.pagination import Pagination
from app.schemas.storage import (
    CartPutAway,
    HouseholdInvitePreview,
    HouseholdInviteResponse,
    HouseholdJoin,
    HouseholdMemberResponse,
    HouseholdResponse,
    IngredientData,
    IngredientResponse,
    MealAsked,
    MealCooked,
    MealCreate,
    MealList,
    MealResponse,
    MealTaken,
    MealUpdate,
    Portions,
    RecipeData,
    RecipePage,
    RecipeResponse,
    RecipesAdded,
    RecipesCheck,
    RecipesCreate,
    RecipesProblem,
    RecipesRequest,
    RecipesText,
    ShoppingAdd,
    ShoppingFinished,
    ShoppingLineResponse,
    ShoppingList,
    ShoppingMark,
    ShoppingState,
    StockBarcode,
    StockBarcodeFound,
    StockBarcodeLink,
    StockChange,
    StockChangeKind,
    StockCheck,
    StockCheckAnswer,
    StockHabit,
    StockItemCreate,
    StockItemDetails,
    StockItemPage,
    StockItemResponse,
    StockItemUpdate,
    StockLot,
    StockMinimum,
    StockMovementResponse,
    StockMovementUpdate,
    StockOnOrder,
    StockPackages,
    StockRecount,
    StockScanned,
    StockScans,
    StorageCategoryCreate,
    StorageCategoryList,
    StorageCategoryResponse,
    StorageCategoryUpdate,
    StorageIngredientHint,
    StorageOrderCreate,
    StorageOrderItem,
    StorageOrderPage,
    StorageOrderReceive,
    StorageOrderResponse,
    StorageOrderUpdate,
    StorageOverview,
    StorageReceiptAnswer,
    StorageReceiptAnswers,
    StorageReceiptOffer,
    StorageReceiptPage,
    StorageReceiptResponse,
    StorageReceiptRowResponse,
    StorageReceiptsImport,
    StorageReceiptsImported,
    StorageRulePage,
    StorageRuleResponse,
)
from app.services import household as households
from app.services.avatars import avatar_url
from app.services.json_answers import UnreadableError
from app.services.local_dates import local_date, user_today
from app.services.pictures import MAX_UPLOAD_BYTES, UnsupportedImageError
from app.services.profile import DefaultAvatar, open_section
from app.services.storage import (
    assistant_recipes,
    barcodes,
    categories,
    guess,
    meals,
    orders,
    photos,
    receipts,
    shopping,
    stock,
    units,
)
from app.services.storage.assistant_recipes import MAX_AMOUNT
from app.services.storage.orders import OrderState
from app.services.storage.stock import ItemState

router = APIRouter(prefix="/storage", tags=["storage"])

Db = Annotated[Session, Depends(get_db)]
Config = Annotated[Settings, Depends(get_settings)]
Files = Annotated[FileStorage, Depends(get_storage)]
Responses = dict[int | str, dict[str, Any]]

_limit_invites = limit_per_user("invites", lambda settings: settings.rate_limit_invites)
_limit_photos = limit_per_user("item_photos", lambda settings: settings.rate_limit_item_photos)

SOON = timedelta(days=3)
MAX_QUESTIONS = 3
MAX_CATEGORIES = 40
MAX_SHOPPING_ROWS = 300
MAX_OPEN_INVITES = 5
HISTORY_LENGTH = 50

NOT_FOUND: Responses = {
    404: {
        "model": ErrorResponse,
        "description": "No such record of the household's (code: storage_not_found) or no "
        "such category (code: storage_category_not_found)",
    }
}
TAKEN: Responses = {
    409: {
        "model": ErrorResponse,
        "description": "The name is taken (code: storage_name_exists), there are as many as "
        "allowed (code: storage_limit_reached), or an item with a history changes its unit "
        "without a recount (code: storage_unit_in_use)",
    }
}
WRONG_AMOUNT: Responses = {
    422: {
        "model": ErrorResponse,
        "description": "An amount for an item with a level, or the other way round (code: "
        "storage_amount_invalid)",
    }
}
WRONG_ITEM: Responses = {
    422: {
        "model": ErrorResponse,
        "description": "An amount for an item with a level, or the other way round (code: "
        "storage_amount_invalid), or a minimum that is not below enough (code: "
        "storage_minimum_invalid)",
    }
}


def _my_household(user: CurrentUser, db: Db) -> Household:
    """The member's household; whoever opens the section has one."""
    household = households.ensure_household(db, user)
    categories.ensure_categories(db, household)
    db.commit()
    return household


Mine = Annotated[Household, Depends(_my_household)]


def _missing() -> ApiError:
    return ApiError(404, ErrorCode.STORAGE_NOT_FOUND)


def _item(db: Session, household: Household, item_id: uuid.UUID) -> StockItem:
    item = stock.get_item(db, household, item_id)
    if item is None:
        raise _missing()
    return item


def _check_category(
    db: Session,
    household: Household,
    category_id: uuid.UUID | None,
) -> None:
    if category_id is not None:
        _category(db, household, category_id)


def _check_minimum(item: StockItem) -> None:
    if item.minimum and item.enough and item.minimum >= item.enough:
        raise ApiError(422, ErrorCode.STORAGE_MINIMUM_INVALID)


# ---- The overview ----


@router.get("/overview", response_model=StorageOverview, operation_id="get_storage_overview")
def get_my_storage(user: CurrentUser, household: Mine, db: Db) -> StorageOverview:
    """What needs a look: what spoils, what runs out, what a receipt has brought that the
    section does not know."""
    today = user_today(user)
    states = stock.list_states(db, household, today)
    soon = [one for one in states if one.expires_on is not None and one.expires_on <= today + SOON]
    receipts_open, rows_open = receipts.count_open(db, user)
    return StorageOverview(
        today=today,
        at_home=sum(1 for one in states if one.at_home),
        soon=[_shown(one, today) for one in sorted(soon, key=lambda one: one.expires_on or today)],
        low=[_shown(one, today) for one in states if one.low],
        doubtful=[_shown(one, today) for one in stock.to_check(states, today)[:MAX_QUESTIONS]],
        to_buy=sum(1 for one in shopping.list_shopping(db, household, today) if not one.checked),
        to_order=len(shopping.list_shopping(db, household, today, by_order=True))
        + orders.count_orders(db, household, OrderState.TO_ORDER),
        to_pick_up=orders.count_orders(db, household, OrderState.READY),
        receipts=receipts_open,
        receipt_rows=rows_open,
        members=len(households.members_of(db, household.id)),
        empty=not states and not rows_open,
    )


# ---- Items ----


def _shown(state: ItemState, today: date) -> StockItemResponse:
    item, habit = state.item, state.rhythm
    return StockItemResponse(
        id=item.id,
        name=item.name,
        category_id=item.category_id,
        unit=item.unit,
        amount=state.amount,
        level=state.level,
        enough=item.enough,
        minimum=item.minimum,
        buy_at=state.buy_at,
        habit=habit and StockHabit(amount=habit.amount, days=habit.days, last_on=habit.last_on),
        ask=item.ask,
        photo_url=photos.photo_url(item.photo_token),
        by_order=item.by_order,
        order_url=item.order_url,
        order=state.order and StockOnOrder(id=state.order.id, state=orders.state_of(state.order)),
        pack=item.pack,
        shelf_days=item.shelf_days,
        at_home=state.at_home,
        low=state.low,
        packages=state.packages
        and StockPackages(count=state.packages.count, size=state.packages.size),
        expires_on=state.expires_on,
        days_left=state.days_left(today),
        doubtful=state.doubtful(today),
    )


def _details(db: Session, user: User, household: Household, item: StockItem) -> StockItemDetails:
    today = user_today(user)
    state = stock.get_state(db, household, today, item.id)
    assert state is not None
    rows = db.execute(
        select(StockMovement, User.display_name, Recipe.name)
        .outerjoin(User, User.id == StockMovement.member_id)
        .outerjoin(Meal, Meal.id == StockMovement.meal_id)
        .outerjoin(Recipe, Recipe.id == Meal.recipe_id)
        .where(StockMovement.item_id == item.id)
        .order_by(StockMovement.created_at.desc(), StockMovement.id)
        .limit(HISTORY_LENGTH)
    ).all()
    names = db.scalars(
        select(StockAlias.name)
        .where(StockAlias.item_id == item.id)
        .distinct()
        .order_by(StockAlias.name)
    ).all()
    return StockItemDetails(
        **_shown(state, today).model_dump(),
        lots=[StockLot(expires_on=lot.expires_on, amount=lot.amount) for lot in state.lots],
        history=[
            StockMovementResponse(
                id=row.id,
                date=row.date,
                delta=row.delta,
                level=row.level,
                reason=row.reason,
                expires_on=row.expires_on,
                member=member,
                meal=meal,
            )
            for row, member, meal in rows
        ],
        # A scanned code has no name of its own.
        names=[name for name in names if not name.isdigit()],
        barcodes=[
            StockBarcode(id=alias.id, code=barcodes.printed(alias.key), pack=alias.pack)
            for alias in barcodes.codes_of(db, item)
        ],
        recipes=units.recipes_of(db, item),
    )


@router.get("/items", response_model=StockItemPage, operation_id="list_stock_items")
def list_my_items(
    user: CurrentUser,
    household: Mine,
    page: Pagination,
    db: Db,
    at_home: Annotated[bool | None, Query(description="Only what there is, or is not.")] = None,
    category_id: uuid.UUID | None = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> StockItemPage:
    """What the household keeps, by name."""
    words, today = (q or "").strip().lower(), user_today(user)
    found = [
        one
        for one in stock.list_states(db, household, today)
        if (at_home is None or one.at_home is at_home)
        and (category_id is None or one.item.category_id == category_id)
        and words in one.item.name.lower()
    ]
    return StockItemPage(
        items=[_shown(one, today) for one in found[page.offset : page.offset + page.limit]],
        total=len(found),
        limit=page.limit,
        offset=page.offset,
    )


def _create_item(
    db: Session, user: User, household: Household, body: StockItemCreate, settings: Settings
) -> StockItem:
    _check_category(
        db,
        household,
        body.category_id,
    )
    if (body.unit is None and body.amount is not None) or (body.unit and body.level):
        raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
    if stock.find_by_name(db, household, body.name) is not None:
        raise ApiError(409, ErrorCode.STORAGE_NAME_EXISTS)
    count = db.scalar(
        select(func.count()).select_from(StockItem).where(StockItem.household_id == household.id)
    )
    if (count or 0) >= settings.max_stock_items_per_household:
        raise ApiError(409, ErrorCode.STORAGE_LIMIT_REACHED)
    item = StockItem(
        household_id=household.id,
        **body.model_dump(exclude={"amount", "level", "expires_on"}),
    )
    _check_minimum(item)
    db.add(item)
    db.flush()
    return item


@router.post(
    "/items",
    response_model=StockItemDetails,
    status_code=201,
    operation_id="create_stock_item",
    responses={**NOT_FOUND, **TAKEN, **WRONG_ITEM},
)
def create_my_item(
    body: StockItemCreate, user: CurrentUser, household: Mine, db: Db, settings: Config
) -> StockItemDetails:
    """Keep count of one more thing. The section turns on by itself."""
    open_section(db, user, Section.STORAGE)
    item = _create_item(db, user, household, body, settings)
    if body.level in (StockLevel.LOW, StockLevel.NONE):
        stock.say(db, user, item, level=body.level)
    elif body.amount or body.level:
        stock.bring(
            db,
            user,
            item,
            body.amount,
            MovementReason.MANUAL,
            expires_on=body.expires_on,
            pack=body.pack,
        )
    db.commit()
    return _details(db, user, household, item)


@router.get("/minimum", response_model=StockMinimum, operation_id="suggest_stock_minimum")
def suggest_minimum(
    _: CurrentUser,
    enough: Annotated[int, Query(ge=0, le=MAX_AMOUNT)],
    unit: StockUnit,
    pack: Annotated[int | None, Query(gt=0, le=MAX_AMOUNT)] = None,
) -> StockMinimum:
    """A minimum to start with, for this much of enough: it fills in a form, and the member
    changes it as they like."""
    return StockMinimum(amount=stock.suggest_minimum(enough, unit, pack))


@router.get("/items/hint", response_model=StorageIngredientHint, operation_id="get_stock_hint")
def get_my_hint(
    household: Mine, db: Db, name: Annotated[str, Query(min_length=1, max_length=100)]
) -> StorageIngredientHint:
    """How a thing with this name is usually kept, to fill in a form."""
    kind = guess.kind_of(name)
    codes = categories.codes_of(categories.list_categories(db, household))
    return StorageIngredientHint(
        unit=kind.unit,
        category_id=codes.get(kind.category or ""),
        shelf_days=kind.shelf_days,
    )


@router.get(
    "/items/{item_id}",
    response_model=StockItemDetails,
    operation_id="get_stock_item",
    responses=NOT_FOUND,
)
def get_my_item(item_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db) -> StockItemDetails:
    """An item with its journal and what spoils when."""
    return _details(db, user, household, _item(db, household, item_id))


@router.patch(
    "/items/{item_id}",
    response_model=StockItemDetails,
    operation_id="update_stock_item",
    responses={**NOT_FOUND, **TAKEN, **WRONG_ITEM},
)
def update_my_item(
    item_id: uuid.UUID, body: StockItemUpdate, user: CurrentUser, household: Mine, db: Db
) -> StockItemDetails:
    """Change what is said about an item. Counted in another unit it starts anew: amounts in
    two units are never added up."""
    item = _item(db, household, item_id)
    values = body.model_dump(exclude_unset=True, exclude={"recount"})
    _check_category(
        db,
        household,
        values.get("category_id"),
    )
    name = values.pop("name", None)
    if name is not None:
        same = stock.find_by_name(db, household, name)
        if same is not None and same.id != item.id:
            raise ApiError(409, ErrorCode.STORAGE_NAME_EXISTS)
        item.name = name
    if "unit" in values and values["unit"] is not item.unit:
        _recount(db, user, item, values["unit"], values.get("pack"), body.recount)
    for field, value in values.items():
        # A switch cannot be emptied.
        if value is not None or field not in ("by_order", "ask"):
            setattr(item, field, value)
    _check_minimum(item)
    db.commit()
    return _details(db, user, household, item)


def _recount(
    db: Session,
    user: User,
    item: StockItem,
    unit: StockUnit | None,
    pack: int | None,
    now: StockRecount | None,
) -> None:
    if now is None and units.has_history(db, item):
        raise ApiError(409, ErrorCode.STORAGE_UNIT_IN_USE)
    if now is not None and (
        (now.amount is None) != (unit is None) or (now.level is None) != (unit is not None)
    ):
        raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
    units.change_unit(db, item, unit, pack)
    if now is not None:
        # Somebody looked. It is no purchase, so the habit of buying starts anew too.
        stock.say(db, user, item, amount=now.amount, level=now.level)


@router.delete(
    "/items/{item_id}", status_code=204, operation_id="delete_stock_item", responses=NOT_FOUND
)
def delete_my_item(item_id: uuid.UUID, household: Mine, db: Db, storage: Files) -> Response:
    """Stop keeping count of it: its journal, its names and its place in recipes go too."""
    item = _item(db, household, item_id)
    photos.remove_photo(storage, item)
    db.delete(item)
    db.commit()
    return Response(status_code=204)


@router.put(
    "/items/{item_id}/photo",
    response_model=StockItemDetails,
    operation_id="upload_stock_photo",
    dependencies=[Depends(_limit_photos)],
    responses={
        **NOT_FOUND,
        400: {"model": ErrorResponse, "description": "Not a picture (code: unsupported_image)"},
        413: {"model": ErrorResponse, "description": "Over 5 MB (code: file_too_large)"},
        **RATE_LIMIT_RESPONSE,
    },
)
async def upload_my_photo(
    item_id: uuid.UUID,
    file: UploadFile,
    user: CurrentUser,
    household: Mine,
    db: Db,
    storage: Files,
) -> StockItemDetails:
    """A photo of the item (JPEG, PNG or WebP, up to 5 MB), so that everybody knows which one
    to buy. It is made smaller and stored without its metadata; it replaces the last one."""
    item = _item(db, household, item_id)
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise ApiError(413, ErrorCode.FILE_TOO_LARGE)
    try:
        photos.set_photo(storage, item, data)
    except UnsupportedImageError:
        raise ApiError(400, ErrorCode.UNSUPPORTED_IMAGE) from None
    db.commit()
    return _details(db, user, household, item)


@router.delete(
    "/items/{item_id}/photo",
    response_model=StockItemDetails,
    operation_id="delete_stock_photo",
    responses=NOT_FOUND,
)
def delete_my_photo(
    item_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db, storage: Files
) -> StockItemDetails:
    """Remove the photo. Does nothing if there is none."""
    item = _item(db, household, item_id)
    photos.remove_photo(storage, item)
    db.commit()
    return _details(db, user, household, item)


@router.get(
    "/photos/{token}",
    operation_id="get_stock_photo",
    response_class=Response,
    responses={
        200: {"content": {"image/webp": {}}, "description": "The picture (WebP)"},
        **NOT_FOUND,
    },
)
def get_my_photo(
    token: Annotated[str, Path(max_length=64, pattern=r"^[A-Za-z0-9_-]+$")],
    household: Mine,
    db: Db,
    storage: Files,
) -> Response:
    """A photo of an item, for the household only. Its address changes with every upload, so
    the browser of a member keeps it."""
    picture = photos.load_photo(db, storage, household, token)
    if picture is None:
        raise _missing()
    return Response(
        picture,
        media_type="image/webp",
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/items/{item_id}/changes",
    response_model=StockItemDetails,
    operation_id="change_stock_item",
    responses={**NOT_FOUND, **WRONG_AMOUNT},
)
def change_my_item(
    item_id: uuid.UUID, body: StockChange, user: CurrentUser, household: Mine, db: Db
) -> StockItemDetails:
    """More has come, some is gone, or somebody looked and says how much there is. A level
    is always what somebody has seen."""
    item = _item(db, household, item_id)
    if item.unit is None:
        if body.level is None or body.amount is not None:
            raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
        if body.kind is StockChangeKind.ADD:
            stock.bring(db, user, item, None, MovementReason.MANUAL, expires_on=body.expires_on)
        else:
            stock.say(db, user, item, level=body.level)
    else:
        if body.amount is None or body.level is not None:
            raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
        if body.kind is StockChangeKind.ADD:
            stock.bring(
                db,
                user,
                item,
                body.amount,
                MovementReason.MANUAL,
                expires_on=body.expires_on,
                pack=body.pack,
            )
            # The next time the form starts with it.
            item.pack = body.pack or item.pack
        elif body.kind is StockChangeKind.TAKE:
            stock.take(db, user, item, body.amount, MovementReason.MANUAL)
        else:
            stock.say(db, user, item, amount=body.amount)
    db.commit()
    return _details(db, user, household, item)


@router.post(
    "/items/{item_id}/check",
    response_model=StockItemDetails,
    operation_id="check_stock_item",
    responses=NOT_FOUND,
)
def check_my_item(
    item_id: uuid.UUID, body: StockCheck, user: CurrentUser, household: Mine, db: Db
) -> StockItemDetails:
    """Answer the question whether there is still some, for the whole household. Only "run
    out" changes what is at home."""
    item = _item(db, household, item_id)
    if body.answer is StockCheckAnswer.THERE_IS:
        item.seen_on = user_today(user)
    elif body.answer is StockCheckAnswer.NOT_NEEDED:
        item.ask = False
    else:
        stock.say(db, user, item, level=StockLevel.NONE if item.unit is None else None)
    db.commit()
    return _details(db, user, household, item)


def _movement(db: Session, household: Household, movement_id: uuid.UUID) -> StockMovement:
    movement = db.scalars(
        select(StockMovement).where(
            StockMovement.household_id == household.id, StockMovement.id == movement_id
        )
    ).one_or_none()
    if movement is None:
        raise _missing()
    return movement


@router.patch(
    "/movements/{movement_id}",
    response_model=StockItemDetails,
    operation_id="update_stock_movement",
    responses=NOT_FOUND,
)
def update_my_movement(
    movement_id: uuid.UUID, body: StockMovementUpdate, user: CurrentUser, household: Mine, db: Db
) -> StockItemDetails:
    """Correct until when a purchase is good: a receipt does not say it."""
    movement = _movement(db, household, movement_id)
    movement.expires_on = body.expires_on
    db.commit()
    return _details(db, user, household, _item(db, household, movement.item_id))


@router.delete(
    "/movements/{movement_id}",
    response_model=StockItemDetails,
    operation_id="delete_stock_movement",
    responses=NOT_FOUND,
)
def delete_my_movement(
    movement_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db
) -> StockItemDetails:
    """Take one row of the journal back, whatever it came from."""
    movement = _movement(db, household, movement_id)
    item = _item(db, household, movement.item_id)
    db.delete(movement)
    db.commit()
    return _details(db, user, household, item)


# ---- Bar codes ----


WRONG_CODE: Responses = {
    422: {
        "model": ErrorResponse,
        "description": "Not a bar code of goods (code: storage_barcode_invalid)",
    }
}


def _code(text: str) -> barcodes.Code:
    try:
        return barcodes.read(text)
    except barcodes.BadCodeError:
        raise ApiError(422, ErrorCode.STORAGE_BARCODE_INVALID) from None


def _found(db: Session, user: User, household: Household, code: barcodes.Code) -> StockBarcodeFound:
    alias = barcodes.find(db, household, code)
    today = user_today(user)
    state = alias and stock.get_state(db, household, today, alias.item_id)
    received = receipts.recently(db, state.item, today) if state else None
    return StockBarcodeFound(
        code=code.digits,
        item=_shown(state, today) if state else None,
        pack=alias.pack if alias else 1,
        weight=code.weight,
        name=None if state else barcodes.name_of(db, user, code),
        received=received[0] if received else None,
        received_on=received[1] if received else None,
    )


@router.get(
    "/barcodes/{code}",
    response_model=StockBarcodeFound,
    operation_id="find_stock_barcode",
    responses=WRONG_CODE,
)
def find_my_barcode(code: str, user: CurrentUser, household: Mine, db: Db) -> StockBarcodeFound:
    """What was scanned: an item of the household, or nothing it knows yet."""
    return _found(db, user, household, _code(code))


@router.put(
    "/barcodes/{code}",
    response_model=StockBarcodeFound,
    operation_id="link_stock_barcode",
    responses={**NOT_FOUND, **WRONG_CODE},
)
def link_my_barcode(
    code: str, body: StockBarcodeLink, user: CurrentUser, household: Mine, db: Db
) -> StockBarcodeFound:
    """This code is that item, from now on and in receipts too."""
    read = _code(code)
    barcodes.link(db, household, user, read, _item(db, household, body.item_id), body.pack)
    db.commit()
    return _found(db, user, household, read)


@router.delete(
    "/barcodes/{barcode_id}",
    status_code=204,
    operation_id="unlink_stock_barcode",
    responses=NOT_FOUND,
)
def unlink_my_barcode(barcode_id: uuid.UUID, household: Mine, db: Db) -> Response:
    if not barcodes.unlink(db, household, barcode_id):
        raise _missing()
    db.commit()
    return Response(status_code=204)


@router.post(
    "/scans",
    response_model=StockScanned,
    operation_id="put_away_scanned",
    responses={**NOT_FOUND, **WRONG_AMOUNT},
)
def put_away_scanned(body: StockScans, user: CurrentUser, household: Mine, db: Db) -> StockScanned:
    """Everything that was scanned, at once. A receipt that comes later does not count it
    again."""
    open_section(db, user, Section.STORAGE)
    for line in body.lines:
        item = _item(db, household, line.item_id)
        if (item.unit is None) != (line.amount is None):
            raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
        barcodes.put_away(db, user, item, line.amount, line.expires_on, line.pack)
    db.commit()
    return StockScanned(items=len(body.lines))


# ---- Categories ----


@router.get(
    "/categories", response_model=StorageCategoryList, operation_id="list_storage_categories"
)
def list_my_categories(household: Mine, db: Db) -> StorageCategoryList:
    """Every category, in their order; at first the starting set."""
    rows = categories.list_categories(db, household)
    return StorageCategoryList(items=[StorageCategoryResponse.model_validate(row) for row in rows])


@router.post(
    "/categories",
    response_model=StorageCategoryResponse,
    status_code=201,
    operation_id="create_storage_category",
    responses=TAKEN,
)
def create_my_category(body: StorageCategoryCreate, household: Mine, db: Db) -> StorageCategory:
    try:
        category = categories.create_category(db, household, name=body.name, most=MAX_CATEGORIES)
    except categories.CategoryLimitError:
        raise ApiError(409, ErrorCode.STORAGE_LIMIT_REACHED) from None
    except categories.CategoryNameTakenError:
        raise ApiError(409, ErrorCode.STORAGE_NAME_EXISTS) from None
    db.commit()
    return category


def _category(db: Session, household: Household, category_id: uuid.UUID) -> StorageCategory:
    category = categories.get_category(db, household, category_id)
    if category is None:
        raise ApiError(404, ErrorCode.STORAGE_CATEGORY_NOT_FOUND)
    return category


@router.patch(
    "/categories/{category_id}",
    response_model=StorageCategoryResponse,
    operation_id="update_storage_category",
    responses={**NOT_FOUND, **TAKEN},
)
def update_my_category(
    category_id: uuid.UUID, body: StorageCategoryUpdate, household: Mine, db: Db
) -> StorageCategory:
    category = _category(db, household, category_id)
    try:
        categories.rename_category(db, household, category, body.name)
    except categories.CategoryNameTakenError:
        raise ApiError(409, ErrorCode.STORAGE_NAME_EXISTS) from None
    db.commit()
    return category


@router.delete(
    "/categories/{category_id}",
    status_code=204,
    operation_id="delete_storage_category",
    responses=NOT_FOUND,
)
def delete_my_category(category_id: uuid.UUID, household: Mine, db: Db) -> Response:
    """Its items stay without a category."""
    db.delete(_category(db, household, category_id))
    db.commit()
    return Response(status_code=204)


# ---- Receipts ----


def _receipts(
    db: Session, user: User, household: Household, ids: Sequence[uuid.UUID]
) -> list[StorageReceiptResponse]:
    lines = receipts.lines_of(db, user, receipt_ids=ids, state=None)
    found = {
        row.id: row
        for row in db.scalars(
            select(ExpenseReceipt).where(
                ExpenseReceipt.user_id == user.id, ExpenseReceipt.id.in_(ids)
            )
        )
    }
    items = list(db.scalars(select(StockItem).where(StockItem.household_id == household.id)))
    codes = categories.codes_of(categories.list_categories(db, household))
    added = {
        row_id: name
        for row_id, name in db.execute(
            select(StockMovement.receipt_row_id, StockItem.name)
            .join(StockItem, StockItem.id == StockMovement.item_id)
            .where(StockMovement.receipt_row_id.in_([line.row.id for line in lines]))
        )
    }

    def shown(line: receipts.Line) -> StorageReceiptRowResponse:
        offer = None
        if line.row.state is ReceiptRowState.OPEN:
            said = guess.guess(line.printed or "", line.row.quantity, items)
            offer = StorageReceiptOffer(
                skip=said.skip,
                item_id=said.item.id if said.item and line.printed else None,
                item_name=said.item.name if said.item and line.printed else None,
                name=said.name if line.printed else "",
                unit=said.item.unit if said.item and line.printed else said.kind.unit,
                pack=said.pack,
                category_id=codes.get(said.kind.category or ""),
                shelf_days=said.kind.shelf_days,
            )
        return StorageReceiptRowResponse(
            id=line.row.id,
            printed_name=line.printed,
            quantity=line.row.quantity,
            state=line.row.state,
            item_name=added.get(line.row.id),
            offer=offer,
        )

    return [
        StorageReceiptResponse(
            id=receipt_id,
            date=found[receipt_id].date,
            seller=found[receipt_id].seller,
            open=sum(
                1
                for line in lines
                if line.row.receipt_id == receipt_id and line.row.state is ReceiptRowState.OPEN
            ),
            rows=[shown(line) for line in lines if line.row.receipt_id == receipt_id],
        )
        for receipt_id in ids
    ]


@router.get("/receipts", response_model=StorageReceiptPage, operation_id="list_storage_receipts")
def list_my_storage_receipts(
    user: CurrentUser,
    household: Mine,
    page: Pagination,
    db: Db,
    only_open: Annotated[bool, Query(alias="open", description="With open rows only.")] = False,
) -> StorageReceiptPage:
    """The member's own receipts as they went to the storage, the latest first. Nobody else
    of the household sees them."""
    query = (
        select(ExpenseReceipt.id)
        .join(StorageReceiptRow, StorageReceiptRow.receipt_id == ExpenseReceipt.id)
        .where(StorageReceiptRow.user_id == user.id, ExpenseReceipt.user_id == user.id)
        .group_by(ExpenseReceipt.id)
    )
    if only_open:
        query = query.where(StorageReceiptRow.state == ReceiptRowState.OPEN)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    ids = db.scalars(
        query.order_by(
            ExpenseReceipt.date.desc(), ExpenseReceipt.created_at.desc(), ExpenseReceipt.id
        )
        .limit(page.limit)
        .offset(page.offset)
    ).all()
    return StorageReceiptPage(
        items=_receipts(db, user, household, ids),
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/receipts/import",
    response_model=StorageReceiptsImported,
    operation_id="import_storage_receipts",
)
def import_my_receipts(
    body: StorageReceiptsImport, user: CurrentUser, household: Mine, db: Db
) -> StorageReceiptsImported:
    """Take in the receipts of the last days that were added before this section."""
    open_section(db, user, Section.STORAGE)
    taken = receipts.take_recent(db, user, user_today(user), body.days)
    db.commit()
    return StorageReceiptsImported(receipts=taken, open=receipts.count_open(db, user)[1])


@router.post(
    "/receipts/answers",
    response_model=StorageReceiptsImported,
    operation_id="answer_storage_receipts",
    responses={**NOT_FOUND, **TAKEN},
)
def answer_my_receipts(
    body: StorageReceiptAnswers, user: CurrentUser, household: Mine, db: Db, settings: Config
) -> StorageReceiptsImported:
    """Say what open rows are, all at once: an item, a new one, or nothing to keep. What is
    remembered answers the next receipts of the whole household."""
    lines = {line.row.id: line for line in receipts.lines_of(db, user)}
    for answer in body.rows:
        line = lines.get(answer.row_id)
        if line is None:
            raise _missing()
        if line.row.state is not ReceiptRowState.OPEN:
            continue
        if answer.skip:
            receipts.skip(db, user, line, remember=answer.remember)
            continue
        item = _answered(db, user, household, answer, settings)
        receipts.put(db, user, line, item, answer.pack)
        if answer.remember:
            receipts.learn(db, household, user, line, item, answer.pack)
    receipts.settle_everybody(db, household, user)
    db.commit()
    return StorageReceiptsImported(receipts=0, open=receipts.count_open(db, user)[1])


def _answered(
    db: Session,
    user: User,
    household: Household,
    answer: StorageReceiptAnswer,
    settings: Settings,
) -> StockItem:
    if answer.item_id is not None:
        return _item(db, household, answer.item_id)
    assert answer.item is not None
    return _new_or_same(db, user, household, answer.item, answer.pack, settings)


def _new_or_same(
    db: Session,
    user: User,
    household: Household,
    body: StockItemCreate,
    pack: int | None,
    settings: Settings,
) -> StockItem:
    """Two rows of a purchase can name the same new thing."""
    same = stock.find_by_name(db, household, body.name)
    if same is not None and same.unit is body.unit:
        return same
    item = _create_item(db, user, household, body, settings)
    if item.pack is None and pack and pack > 1:
        item.pack = pack
    return item


@router.post(
    "/receipts/rows/{row_id}/reopen",
    status_code=204,
    operation_id="reopen_storage_receipt_row",
    responses=NOT_FOUND,
)
def reopen_my_row(row_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db) -> Response:
    """The answer was wrong: take back what the row has brought and ask again."""
    line = next(
        (one for one in receipts.lines_of(db, user, state=None) if one.row.id == row_id), None
    )
    if line is None:
        raise _missing()
    receipts.reopen(db, household, user, line)
    db.commit()
    return Response(status_code=204)


# ---- What is remembered ----


@router.get("/rules", response_model=StorageRulePage, operation_id="list_storage_rules")
def list_my_rules(user: CurrentUser, household: Mine, page: Pagination, db: Db) -> StorageRulePage:
    """How rows of receipts are recognized, by name: shared ones, and what the member never
    puts into the storage, which only they see."""
    aliases = db.execute(
        select(StockAlias, StockItem.name)
        .join(StockItem, StockItem.id == StockAlias.item_id)
        .where(StockAlias.household_id == household.id)
    ).all()
    skips = db.scalars(select(StockSkip).where(StockSkip.user_id == user.id)).all()
    rules = [
        StorageRuleResponse(id=row.id, name=row.name, item_name=name) for row, name in aliases
    ] + [StorageRuleResponse(id=row.id, name=row.name, item_name=None) for row in skips]
    rules.sort(key=lambda rule: (rule.name.lower(), str(rule.id)))
    return StorageRulePage(
        items=rules[page.offset : page.offset + page.limit],
        total=len(rules),
        limit=page.limit,
        offset=page.offset,
    )


@router.delete(
    "/rules/{rule_id}", status_code=204, operation_id="delete_storage_rule", responses=NOT_FOUND
)
def delete_my_rule(rule_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db) -> Response:
    """Forget it: the next receipt asks again. What is at home stays."""
    rule: StockAlias | StockSkip | None = db.scalars(
        select(StockAlias).where(StockAlias.household_id == household.id, StockAlias.id == rule_id)
    ).one_or_none()
    if rule is None:
        rule = db.scalars(
            select(StockSkip).where(StockSkip.user_id == user.id, StockSkip.id == rule_id)
        ).one_or_none()
    if rule is None:
        raise _missing()
    db.delete(rule)
    db.commit()
    return Response(status_code=204)


# ---- Shopping ----


def _shopping(
    db: Session, user: User, household: Household, *, by_order: bool = False
) -> ShoppingList:
    today = user_today(user)
    return ShoppingList(
        today=today,
        items=[
            ShoppingLineResponse(
                row_id=line.row_id,
                item_id=line.item.id if line.item else None,
                name=line.name,
                amount=line.amount,
                unit=line.item.unit if line.item else None,
                pack=line.item.pack if line.item else None,
                category_id=line.item.category_id if line.item else None,
                reason=line.reason,
                meal=line.meal,
                need_by=line.need_by,
                checked=line.checked,
                left=line.state.amount if line.state else None,
                enough=(line.item.enough or None) if line.item else None,
                photo_url=photos.photo_url(line.item.photo_token) if line.item else None,
                order_url=line.item.order_url if line.item else None,
            )
            for line in shopping.list_shopping(db, household, today, by_order=by_order)
        ],
    )


@router.get("/shopping", response_model=ShoppingList, operation_id="get_shopping_list")
def get_my_shopping(
    user: CurrentUser,
    household: Mine,
    db: Db,
    by_order: Annotated[
        bool, Query(description="Of the items that are ordered, those that run out.")
    ] = False,
) -> ShoppingList:
    """What to buy and why: for the menu of the week, its minimum is left, or added by hand."""
    return _shopping(db, user, household, by_order=by_order)


@router.post(
    "/shopping",
    response_model=ShoppingList,
    operation_id="add_to_shopping_list",
    responses={**NOT_FOUND, **TAKEN},
)
def add_to_my_shopping(
    body: ShoppingAdd, user: CurrentUser, household: Mine, db: Db
) -> ShoppingList:
    """Add a row by hand. The words of a known item find it."""
    open_section(db, user, Section.STORAGE)
    item = None
    if body.item_id is not None:
        item = _item(db, household, body.item_id)
    elif body.text is not None:
        item = stock.find_by_name(db, household, body.text)
    if shopping.count_rows(db, household) >= MAX_SHOPPING_ROWS:
        raise ApiError(409, ErrorCode.STORAGE_LIMIT_REACHED)
    if item is None:
        db.add(
            ShoppingRow(household_id=household.id, text=body.text, amount=body.amount, by_hand=True)
        )
    else:
        row = shopping.row_for(db, household, item)
        row.by_hand, row.amount = True, body.amount
        row.checked_at = row.hidden_at = None
    db.commit()
    return _shopping(db, user, household)


@router.post(
    "/shopping/marks",
    response_model=ShoppingList,
    operation_id="mark_shopping_row",
    responses=NOT_FOUND,
)
def mark_my_shopping(
    body: ShoppingMark, user: CurrentUser, household: Mine, db: Db
) -> ShoppingList:
    """Put a row in the cart, take it back, remove it or say how much. A removed item comes
    back when what is at home changes."""
    row: ShoppingRow | None
    if body.item_id is not None:
        row = shopping.row_for(db, household, _item(db, household, body.item_id))
    else:
        assert body.row_id is not None
        row = shopping.get_row(db, household, body.row_id)
        if row is None:
            raise _missing()
    if body.amount is not None:
        row.amount = body.amount
    if body.state is ShoppingState.REMOVED and row.item_id is None:
        db.delete(row)
    elif body.state is ShoppingState.REMOVED:
        row.by_hand, row.amount, row.checked_at, row.hidden_at = False, None, None, utc_now()
    elif body.state is not None:
        row.hidden_at = None
        row.checked_at = utc_now() if body.state is ShoppingState.CHECKED else None
    db.commit()
    return _shopping(db, user, household)


@router.post(
    "/shopping/finish",
    response_model=ShoppingFinished,
    operation_id="finish_shopping",
    responses={**NOT_FOUND, **TAKEN, **WRONG_AMOUNT},
)
def finish_my_shopping(
    user: CurrentUser,
    household: Mine,
    db: Db,
    settings: Config,
    body: CartPutAway | None = None,
) -> ShoppingFinished:
    """Put the cart into the storage: for a purchase without a receipt. With one, the
    receipt does it and clears the list. The rows say how much was really bought, and only
    they are put away; a row that is not in the cart any more is passed over, so nothing comes
    in twice. Without a body the whole cart goes in with the amounts of the list."""
    today = user_today(user)
    if body is None:
        added = shopping.finish(db, household, user, today)
        db.commit()
        return ShoppingFinished(added=added)
    cart = shopping.cart(db, household, today)
    added = 0
    for one in body.lines:
        key = one.item_id or one.row_id
        line = cart.get(key) if key else None
        # A row in words is named by its row, an item by itself.
        if key is None or line is None or (line.item is None) != (one.item_id is None):
            continue
        del cart[key]
        item = line.item
        if one.item is not None:
            item = _new_or_same(db, user, household, one.item, one.pack, settings)
        if item is not None:
            if (item.unit is None) != (one.amount is None):
                raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
            # The next time the form starts with it.
            item.pack = one.pack or item.pack
            added += 1
        shopping.put_away(
            db, household, user, line, item, one.amount, pack=one.pack, expires_on=one.expires_on
        )
    db.commit()
    return ShoppingFinished(added=added)


# ---- Orders ----


def _orders(db: Session, user: User, found: list[StorageOrder]) -> list[StorageOrderResponse]:
    # An order of a household has only its own items.
    ours = select(StockItem).where(
        StockItem.id.in_([one.item_id for one in found if one.item_id is not None]),
        StockItem.household_id.in_({one.household_id for one in found}),
    )
    items = {one.id: one for one in db.scalars(ours)}
    return [
        StorageOrderResponse(
            id=order.id,
            name=order.name,
            item=item
            and StorageOrderItem(
                id=item.id,
                name=item.name,
                unit=item.unit,
                pack=item.pack,
                photo_url=photos.photo_url(item.photo_token),
            ),
            amount=order.amount,
            unit=item.unit if item else order.unit,
            pack=order.pack or (item.pack if item else None),
            url=order.url,
            note=order.note,
            state=orders.state_of(order),
            received_on=local_date(user, order.received_at) if order.received_at else None,
        )
        for order in found
        for item in [items.get(order.item_id) if order.item_id else None]
    ]


def _my_order(order_id: uuid.UUID, household: Mine, db: Db) -> StorageOrder:
    order = orders.get_order(db, household, order_id)
    if order is None:
        raise _missing()
    return order


MyOrder = Annotated[StorageOrder, Depends(_my_order)]


@router.get("/orders", response_model=StorageOrderPage, operation_id="list_storage_orders")
def list_my_orders(
    user: CurrentUser,
    household: Mine,
    page: Pagination,
    db: Db,
    state: Annotated[OrderState, Query()] = OrderState.TO_ORDER,
) -> StorageOrderPage:
    """The orders of one stage: the oldest first, what has come the latest first."""
    items, total = orders.list_orders(db, household, state, page.limit, page.offset)
    return StorageOrderPage(
        today=user_today(user),
        items=_orders(db, user, items),
        total=total,
        limit=page.limit,
        offset=page.offset,
    )


@router.post(
    "/orders",
    status_code=201,
    response_model=StorageOrderResponse,
    operation_id="create_storage_order",
    responses={**NOT_FOUND, **TAKEN},
)
def create_my_order(
    body: StorageOrderCreate, user: CurrentUser, household: Mine, db: Db
) -> StorageOrderResponse:
    """Write down an order. With as many as allowed, the one received first is dropped."""
    open_section(db, user, Section.STORAGE)
    try:
        orders.make_room(db, household)
    except orders.OrderLimitError as error:
        raise ApiError(409, ErrorCode.STORAGE_LIMIT_REACHED) from error
    item = (
        _item(db, household, body.item_id)
        if body.item_id is not None
        else stock.find_by_name(db, household, body.name)
    )
    # Said in another unit than the item has, an amount means nothing.
    fits = item is None or body.unit in (None, item.unit)
    amount, pack = (body.amount, body.pack) if fits else (None, None)
    if item is not None and amount is None:
        # As much as the list of what runs out says.
        lines = shopping.list_shopping(db, household, user_today(user), by_order=item.by_order)
        amount = next((one.amount for one in lines if one.item is item), None)
    order = StorageOrder(
        household_id=household.id,
        item_id=item.id if item else None,
        name=body.name,
        amount=amount,
        unit=item.unit if item else body.unit,
        pack=pack,
        url=body.url or (item.order_url if item else None),
        note=body.note or None,
    )
    orders.set_state(db, order, body.state)
    db.add(order)
    db.commit()
    return _orders(db, user, [order])[0]


@router.patch(
    "/orders/{order_id}",
    response_model=StorageOrderResponse,
    operation_id="update_storage_order",
    responses=NOT_FOUND,
)
def update_my_order(
    body: StorageOrderUpdate, order: MyOrder, user: CurrentUser, household: Mine, db: Db
) -> StorageOrderResponse:
    """Change an order or move it on. What has come gets into the storage only by
    `/orders/{id}/receive`; taken back from "received", it leaves the storage again."""
    if body.name is not None:
        order.name = body.name
    if "item_id" in body.model_fields_set:
        order.item_id = _item(db, household, body.item_id).id if body.item_id else None
    if "amount" in body.model_fields_set:
        order.amount = body.amount
    if "unit" in body.model_fields_set:
        order.unit = body.unit
    if "pack" in body.model_fields_set:
        order.pack = body.pack
    if "url" in body.model_fields_set:
        order.url = body.url
    if "note" in body.model_fields_set:
        order.note = body.note or None
    if body.state is not None:
        orders.set_state(db, order, body.state)
    db.commit()
    return _orders(db, user, [order])[0]


@router.post(
    "/orders/{order_id}/receive",
    response_model=StorageOrderResponse,
    operation_id="receive_storage_order",
    responses={**NOT_FOUND, **WRONG_AMOUNT},
)
def receive_my_order(
    body: StorageOrderReceive, order: MyOrder, user: CurrentUser, household: Mine, db: Db
) -> StorageOrderResponse:
    """It has come. With an item it goes into the storage, and the item remembers where it
    was ordered; a receipt of the same purchase then counts nothing twice."""
    if order.received_at is None:
        if body.item_id is not None:
            item = _item(db, household, body.item_id)
            if item.unit is not None and body.amount is None:
                raise ApiError(422, ErrorCode.STORAGE_AMOUNT_INVALID)
            movement = stock.bring(
                db, user, item, body.amount, MovementReason.SHOPPING, pack=body.pack or item.pack
            )
            db.flush()
            order.movement_id = movement.id
            order.item_id, order.amount, order.unit = item.id, body.amount, item.unit
            order.pack = body.pack or order.pack
            item.order_url = item.order_url or order.url
        orders.set_state(db, order, OrderState.RECEIVED)
    db.commit()
    return _orders(db, user, [order])[0]


@router.delete(
    "/orders/{order_id}",
    status_code=204,
    operation_id="delete_storage_order",
    responses=NOT_FOUND,
)
def delete_my_order(order: MyOrder, db: Db) -> None:
    db.delete(order)
    db.commit()


# ---- Recipes ----


def _recipe(view: meals.RecipeView, portions: int | None = None) -> RecipeResponse:
    written = view.recipe.portions
    people = portions or written
    return RecipeResponse(
        id=view.recipe.id,
        name=view.recipe.name,
        portions=people,
        minutes=view.recipe.minutes,
        text=view.recipe.text,
        ingredients=[
            IngredientResponse(
                item_id=row.item_id,
                name=state.item.name,
                amount=row.amount and meals.scaled(row.amount, people, written),
                unit=state.item.unit,
                optional=row.optional,
                missing=row.item_id in view.missing,
                soon=row.item_id in view.soon,
            )
            for row, state in view.ingredients
        ],
        missing=len(view.missing),
        soon=len(view.soon),
    )


def _input(body: RecipeData) -> meals.RecipeInput:
    return meals.RecipeInput(
        name=body.name,
        portions=body.portions,
        minutes=body.minutes,
        text=body.text or None,
        ingredients=[meals.IngredientInput(**one.model_dump()) for one in body.ingredients],
    )


def _check_recipes(db: Session, household: Household, settings: Settings, more: int) -> None:
    count = db.scalar(
        select(func.count()).select_from(Recipe).where(Recipe.household_id == household.id)
    )
    if (count or 0) + more > settings.max_recipes_per_household:
        raise ApiError(409, ErrorCode.STORAGE_LIMIT_REACHED)


@router.get("/recipes", response_model=RecipePage, operation_id="list_recipes")
def list_my_recipes(
    user: CurrentUser,
    household: Mine,
    page: Pagination,
    db: Db,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> RecipePage:
    """First the dishes that use what spoils, then those that need the fewest purchases."""
    words = (q or "").strip().lower()
    views = [
        view
        for view in meals.list_recipes(db, household, user_today(user))
        if words in view.recipe.name.lower()
    ]
    return RecipePage(
        items=[_recipe(view) for view in views[page.offset : page.offset + page.limit]],
        total=len(views),
        limit=page.limit,
        offset=page.offset,
    )


@router.get(
    "/recipes/assistant-request",
    response_model=RecipesRequest,
    operation_id="get_recipes_request",
)
def get_my_recipes_request(
    user: CurrentUser,
    household: Mine,
    db: Db,
    portions: Annotated[Portions | None, Query(description="By default as last time.")] = None,
    wishes: Annotated[str, Query(max_length=300)] = "",
) -> RecipesRequest:
    """A text, in the member's language, that asks any assistant for dishes from what is at
    home. The member copies it there and brings the answer back."""
    return RecipesRequest(
        text=assistant_recipes.recipes_request(
            db,
            household,
            user,
            user_today(user),
            portions=portions or meals.usual_portions(db, household),
            wishes=wishes,
        )
    )


@router.post("/recipes/check", response_model=RecipesCheck, operation_id="check_recipes")
def check_my_recipes(body: RecipesText, household: Mine, db: Db) -> RecipesCheck:
    """Read an assistant's answer, with or without words around the JSON, and store nothing:
    the member looks it through first."""
    try:
        found = assistant_recipes.read_recipes(body.text)
    except UnreadableError as error:
        return RecipesCheck(problem=RecipesProblem(error.problem), near=error.near, line=error.line)
    except assistant_recipes.ForeignError:
        return RecipesCheck(problem=RecipesProblem.FOREIGN)
    except assistant_recipes.TooManyError:
        return RecipesCheck(problem=RecipesProblem.TOO_MANY)
    known = _recipes_by_name(db, household)
    return RecipesCheck(
        updates=[one.name for one in found if one.name.lower() in known],
        recipes=[
            RecipeData(
                name=one.name,
                portions=one.portions,
                minutes=one.minutes,
                text=one.text,
                ingredients=[IngredientData(**vars(row)) for row in one.ingredients],
            )
            for one in found
        ],
    )


@router.post(
    "/recipes/batch",
    response_model=RecipesAdded,
    status_code=201,
    operation_id="add_recipes",
    responses=TAKEN,
)
def add_my_recipes(
    body: RecipesCreate, user: CurrentUser, household: Mine, db: Db, settings: Config
) -> RecipesAdded:
    """Add the recipes the member has looked through. One with a known name is replaced."""
    open_section(db, user, Section.STORAGE)
    _check_recipes(db, household, settings, len(body.recipes))
    added = _add_all(db, household, [_input(one) for one in body.recipes])
    db.commit()
    return RecipesAdded(added=added)


def _recipes_by_name(db: Session, household: Household) -> dict[str, Recipe]:
    return {
        recipe.name.lower(): recipe
        for recipe in db.scalars(select(Recipe).where(Recipe.household_id == household.id))
    }


def _add_all(db: Session, household: Household, data: Sequence[meals.RecipeInput]) -> int:
    known = _recipes_by_name(db, household)
    for one in data:
        recipe = meals.save_recipe(db, household, one, known.get(one.name.lower()))
        known[recipe.name.lower()] = recipe
    return len(data)


def _my_recipe(db: Session, household: Household, recipe_id: uuid.UUID) -> Recipe:
    recipe = meals.get_recipe(db, household, recipe_id)
    if recipe is None:
        raise _missing()
    return recipe


@router.get(
    "/recipes/{recipe_id}",
    response_model=RecipeResponse,
    operation_id="get_recipe",
    responses=NOT_FOUND,
)
def get_my_recipe(
    recipe_id: uuid.UUID,
    user: CurrentUser,
    household: Mine,
    db: Db,
    portions: Annotated[Portions | None, Query(description="Counted for so many.")] = None,
) -> RecipeResponse:
    """A recipe, by default for as many as it was written for."""
    recipe = _my_recipe(db, household, recipe_id)
    today = user_today(user)
    [view] = meals.list_recipes(db, household, today, portions=portions, recipe_id=recipe.id)
    return _recipe(view, portions)


@router.delete(
    "/recipes/{recipe_id}", status_code=204, operation_id="delete_recipe", responses=NOT_FOUND
)
def delete_my_recipe(recipe_id: uuid.UUID, household: Mine, db: Db) -> Response:
    """Delete a recipe and its days in the menu. What was cooked stays taken out."""
    recipe = _my_recipe(db, household, recipe_id)
    for movement in db.scalars(
        select(StockMovement)
        .join(Meal, Meal.id == StockMovement.meal_id)
        .where(Meal.recipe_id == recipe.id)
    ):
        movement.meal_id = None
    db.flush()
    db.delete(recipe)
    db.commit()
    return Response(status_code=204)


# ---- The menu ----


def _meals(
    db: Session, household: Household, today: date, rows: Sequence[Meal]
) -> list[MealResponse]:
    views = {view.recipe.id: view for view in meals.list_recipes(db, household, today)}
    found = []
    for meal in rows:
        view = views[meal.recipe_id]
        found.append(
            MealResponse(
                id=meal.id,
                date=meal.date,
                recipe_id=meal.recipe_id,
                name=view.recipe.name,
                minutes=view.recipe.minutes,
                portions=meal.portions,
                cooked=meal.cooked_at is not None,
                missing=[]
                if meal.cooked_at is not None
                else [
                    state.item.name
                    for row, state in view.ingredients
                    if meals.lacks(row, state, meal.portions, view.recipe.portions)
                ],
            )
        )
    return found


def _meal(db: Session, household: Household, meal_id: uuid.UUID) -> Meal:
    meal = meals.get_meal(db, household, meal_id)
    if meal is None:
        raise _missing()
    return meal


@router.get("/meals", response_model=MealList, operation_id="list_meals")
def list_my_meals(
    user: CurrentUser,
    household: Mine,
    db: Db,
    first: Annotated[date | None, Query(description="By default the member's today.")] = None,
) -> MealList:
    """The menu of seven days."""
    today = user_today(user)
    start = first or today
    rows = meals.list_meals(db, household, start, start + timedelta(days=shopping.MENU_DAYS - 1))
    return MealList(
        today=today,
        portions=meals.usual_portions(db, household),
        items=_meals(db, household, today, rows),
    )


@router.post(
    "/meals",
    response_model=MealResponse,
    status_code=201,
    operation_id="create_meal",
    responses=NOT_FOUND,
)
def create_my_meal(body: MealCreate, user: CurrentUser, household: Mine, db: Db) -> MealResponse:
    """Put a dish on a day. What it needs and is not at home goes to the shopping list."""
    recipe = _my_recipe(db, household, body.recipe_id)
    meal = Meal(
        household_id=household.id,
        recipe_id=recipe.id,
        date=body.date,
        portions=body.portions or meals.usual_portions(db, household),
    )
    db.add(meal)
    db.commit()
    return _meals(db, household, user_today(user), [meal])[0]


@router.patch(
    "/meals/{meal_id}",
    response_model=MealResponse,
    operation_id="update_meal",
    responses=NOT_FOUND,
)
def update_my_meal(
    meal_id: uuid.UUID, body: MealUpdate, user: CurrentUser, household: Mine, db: Db
) -> MealResponse:
    meal = _meal(db, household, meal_id)
    if body.date is not None:
        meal.date = body.date
    # What a cooked dish has taken out stays as it was.
    if body.portions is not None and meal.cooked_at is None:
        meal.portions = body.portions
    db.commit()
    return _meals(db, household, user_today(user), [meal])[0]


@router.delete("/meals/{meal_id}", status_code=204, operation_id="delete_meal", responses=NOT_FOUND)
def delete_my_meal(meal_id: uuid.UUID, household: Mine, db: Db) -> Response:
    """Take a dish off the menu; a cooked one puts its food back."""
    db.delete(_meal(db, household, meal_id))
    db.commit()
    return Response(status_code=204)


@router.post(
    "/meals/{meal_id}/cooked",
    response_model=MealCooked,
    operation_id="cook_meal",
    responses=NOT_FOUND,
)
def cook_my_meal(meal_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db) -> MealCooked:
    """The dish is ready: its food goes out of the storage. Calling it twice changes
    nothing."""
    meal = _meal(db, household, meal_id)
    asked = meals.cook(db, household, user, meal) if meal.cooked_at is None else []
    db.commit()
    taken = db.execute(
        select(StockItem.name, StockItem.unit, StockMovement.delta)
        .join(StockItem, StockItem.id == StockMovement.item_id)
        .where(StockMovement.meal_id == meal.id, StockMovement.delta < 0)
        .order_by(StockItem.name)
    ).all()
    return MealCooked(
        meal=_meals(db, household, user_today(user), [meal])[0],
        taken=[
            MealTaken(name=name, amount=-(delta or 0), unit=unit)
            for name, unit, delta in taken
            if unit
        ],
        asked=[MealAsked(item_id=item.id, name=item.name) for item in asked],
    )


@router.delete(
    "/meals/{meal_id}/cooked",
    response_model=MealResponse,
    operation_id="uncook_meal",
    responses=NOT_FOUND,
)
def uncook_my_meal(meal_id: uuid.UUID, user: CurrentUser, household: Mine, db: Db) -> MealResponse:
    """Not cooked after all: the food is back."""
    meal = _meal(db, household, meal_id)
    meals.uncook(db, meal)
    db.commit()
    return _meals(db, household, user_today(user), [meal])[0]


# ---- The household ----


def _household(
    db: Session, user: User, household: Household, settings: Settings
) -> HouseholdResponse:
    members = households.members_of(db, household.id)
    return HouseholdResponse(
        full=len(members) >= settings.max_household_members,
        members=[
            HouseholdMemberResponse(
                display_name=one.display_name,
                username=one.username,
                default_avatar=DefaultAvatar(one.default_avatar) if one.default_avatar else None,
                avatar_url=avatar_url(one.avatar_token),
                me=one.id == user.id,
            )
            for one in members
        ],
    )


@router.get("/household", response_model=HouseholdResponse, operation_id="get_household")
def get_my_household(
    user: CurrentUser, household: Mine, db: Db, settings: Config
) -> HouseholdResponse:
    """Who shares this storage."""
    return _household(db, user, household, settings)


@router.post(
    "/household/invites",
    response_model=HouseholdInviteResponse,
    status_code=201,
    operation_id="create_household_invite",
    dependencies=[Depends(_limit_invites)],
    responses={
        409: {
            "model": ErrorResponse,
            "description": "As many people as allowed (code: household_full) or as many open "
            "invites (code: household_invite_limit_reached)",
        },
        **RATE_LIMIT_RESPONSE,
    },
)
def create_my_household_invite(
    user: CurrentUser, household: Mine, db: Db, settings: Config
) -> HouseholdInviteResponse:
    """A one-time link for one more person of the household."""
    try:
        created = households.create_invite(
            db,
            household,
            user,
            lifetime=timedelta(days=settings.invite_lifetime_days),
            max_open=MAX_OPEN_INVITES,
            max_members=settings.max_household_members,
        )
    except households.MemberLimitError:
        raise ApiError(409, ErrorCode.HOUSEHOLD_FULL) from None
    except households.InviteLimitError:
        raise ApiError(409, ErrorCode.HOUSEHOLD_INVITE_LIMIT_REACHED) from None
    db.commit()
    return HouseholdInviteResponse(
        url=f"{settings.public_url}{households.JOIN_PAGE_PATH}{created.token}",
        expires_at=created.invite.expires_at,
    )


INVITE_NOT_FOUND: Responses = {
    404: {
        "model": ErrorResponse,
        "description": "Unknown, used or expired (code: household_invite_not_found)",
    }
}


@router.get(
    "/household/invites/{token}",
    response_model=HouseholdInvitePreview,
    operation_id="get_household_invite",
    responses=INVITE_NOT_FOUND,
)
def get_a_household_invite(token: str, user: CurrentUser, db: Db) -> HouseholdInvitePreview:
    """Whose household the link opens."""
    try:
        invite = households.find_invite(db, token)
    except households.InviteUnknownError:
        raise ApiError(404, ErrorCode.HOUSEHOLD_INVITE_NOT_FOUND) from None
    current = households.household_of(db, user)
    mine = current is not None and current.id == invite.household_id
    return HouseholdInvitePreview(
        members=[one.display_name for one in households.members_of(db, invite.household_id)],
        mine=mine,
        in_use=current is not None and not mine and households.keeps_something(db, current.id),
    )


@router.post(
    "/household/join",
    response_model=HouseholdResponse,
    operation_id="join_household",
    responses={
        **INVITE_NOT_FOUND,
        409: {
            "model": ErrorResponse,
            "description": "As many people as allowed (code: household_full), or the person "
            "keeps things of their own and has not said to drop them (code: household_in_use)",
        },
    },
)
def join_a_household(
    body: HouseholdJoin, user: CurrentUser, db: Db, settings: Config, storage: Files
) -> HouseholdResponse:
    """Join by a one-time link. The section turns on by itself."""
    try:
        household = households.join(
            db,
            storage,
            user,
            body.token,
            max_members=settings.max_household_members,
            leave=body.leave,
        )
    except households.InviteUnknownError:
        raise ApiError(404, ErrorCode.HOUSEHOLD_INVITE_NOT_FOUND) from None
    except households.MemberLimitError:
        raise ApiError(409, ErrorCode.HOUSEHOLD_FULL) from None
    except households.HouseholdInUseError:
        raise ApiError(409, ErrorCode.HOUSEHOLD_IN_USE) from None
    open_section(db, user, Section.STORAGE)
    db.commit()
    return _household(db, user, household, settings)


@router.delete("/household/me", status_code=204, operation_id="leave_household")
def leave_my_household(user: CurrentUser, household: Mine, db: Db, storage: Files) -> Response:
    """Leave. The others keep everything; whoever is alone loses it."""
    households.leave_household(db, storage, user)
    db.commit()
    return Response(status_code=204)
