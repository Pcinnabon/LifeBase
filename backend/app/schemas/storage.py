"""The section Storage through the API. Amounts are whole numbers in the unit of the item:
pieces, grams or millilitres."""

import uuid
from datetime import date as Date
from datetime import datetime
from enum import StrEnum
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.models.storage import (
    CATEGORY_NAME_MAX_LENGTH,
    ORDER_NOTE_MAX_LENGTH,
    ORDER_URL_MAX_LENGTH,
    RECIPE_NAME_MAX_LENGTH,
    RECIPE_TEXT_MAX_LENGTH,
    STOCK_NAME_MAX_LENGTH,
    MovementReason,
    ReceiptRowState,
    StockLevel,
    StockUnit,
)
from app.schemas.pagination import PageInfo
from app.services.profile import DefaultAvatar
from app.services.storage.assistant_recipes import (
    MAX_AMOUNT,
    MAX_INGREDIENTS,
    MAX_PORTIONS,
    MAX_RECIPES,
)
from app.services.storage.orders import OrderState
from app.services.storage.shopping import ShoppingReason

ItemName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=STOCK_NAME_MAX_LENGTH)
]
CategoryName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=CATEGORY_NAME_MAX_LENGTH)
]
RecipeName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=RECIPE_NAME_MAX_LENGTH)
]
RecipeText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=RECIPE_TEXT_MAX_LENGTH)
]
OrderUrl = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, max_length=ORDER_URL_MAX_LENGTH, pattern=r"^https?://[^\s]+$"
    ),
]
Amount = Annotated[int, Field(ge=0, le=MAX_AMOUNT)]
PositiveAmount = Annotated[int, Field(gt=0, le=MAX_AMOUNT)]
Portions = Annotated[int, Field(ge=1, le=MAX_PORTIONS)]
Minutes = Annotated[int, Field(ge=1, le=1440)]
ShelfDays = Annotated[int, Field(ge=1, le=3650)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- Categories ----


class StorageCategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str | None = Field(description="Of the starting set: clients translate it.")
    name: str | None = Field(description="The household's own name; it goes before the code's.")


class StorageCategoryList(BaseModel):
    items: list[StorageCategoryResponse]


class StorageCategoryCreate(Strict):
    name: CategoryName


class StorageCategoryUpdate(Strict):
    name: CategoryName


# ---- What is at home ----


class StockLot(BaseModel):
    expires_on: Date
    amount: int | None


class StockPackages(BaseModel):
    count: int = Field(description="Whole ones; what is over is an open one.")
    size: int


class StockOnOrder(BaseModel):
    """An open order of an item."""

    id: uuid.UUID
    state: OrderState


class StockHabit(BaseModel):
    """So much is bought every so many days."""

    amount: int | None = Field(description="Null: the item has a level.")
    days: int
    last_on: Date = Field(description="When it was bought last.")


class StockItemResponse(BaseModel):
    id: uuid.UUID
    name: str
    category_id: uuid.UUID | None
    unit: StockUnit | None = Field(description="Null: it has a level instead of an amount.")
    amount: int | None
    level: StockLevel | None = Field(description="Null: nobody has said yet.")
    enough: int | None = Field(description="As much as the household wants to have at home.")
    minimum: int | None = Field(description="Set only by a member. Null: when nothing is left.")
    buy_at: int | None = Field(
        description="With so much left the item goes to the shopping list. Null: it is not "
        "offered, or has a level."
    )
    habit: StockHabit | None = Field(description="How it is usually bought, when that is alike.")
    ask: bool = Field(description="Ask whether there is some when it is not bought as usual.")
    pack: int | None = Field(description="The usual package.")
    shelf_days: int | None = Field(description="How long it stays good; null: does not spoil.")
    packages: StockPackages | None = Field(
        description="What is left, when it all came in packages of one size and there are several."
    )
    at_home: bool
    low: bool = Field(description="On the shopping list by itself.")
    expires_on: Date | None = Field(description="The first part of it is good until this day.")
    days_left: int | None = Field(description="How long it lasts if it is used as usual.")
    doubtful: bool = Field(
        description="It was not bought for longer than usual and nobody has said a word: worth "
        "asking whether there is still some."
    )
    photo_url: str | None = Field(description="Relative to the site; opens for the household only.")
    by_order: bool = Field(description="Ordered somewhere: it runs out into the orders.")
    order_url: str | None = Field(description="Where it is usually ordered.")
    order: StockOnOrder | None = Field(description="An order that has not come yet.")
    offered_minimum: int | None = Field(
        default=None, deprecated=True, description="Always null: see `suggest_stock_minimum`."
    )


class StockMinimum(BaseModel):
    """To start with. Zero: when nothing is left."""

    amount: int


class StockItemPage(PageInfo):
    items: list[StockItemResponse]


class StockMovementResponse(BaseModel):
    id: uuid.UUID
    date: Date
    delta: int | None
    level: StockLevel | None
    reason: MovementReason
    expires_on: Date | None
    member: str | None = Field(description="Who did it.")
    meal: str | None = Field(description="What was cooked.")


class StockBarcode(BaseModel):
    id: uuid.UUID
    code: str = Field(description="The digits under the bars.")
    pack: int = Field(description="How much of the item one package is.")


class StockItemDetails(StockItemResponse):
    lots: list[StockLot] = Field(description="What is left by the day it spoils.")
    history: list[StockMovementResponse] = Field(description="The latest 50, newest first.")
    names: list[str] = Field(description="What the shops call it.")
    barcodes: list[StockBarcode]
    recipes: list[str] = Field(
        description="The recipes that say how much of it they need; another unit empties that."
    )


class StockItemCreate(Strict):
    name: ItemName
    unit: StockUnit | None = StockUnit.PIECE
    category_id: uuid.UUID | None = None
    minimum: Amount | None = Field(
        default=None,
        description="Null: when nothing is left. Zero: the same; never, without enough.",
    )
    enough: Amount | None = None
    pack: PositiveAmount | None = None
    shelf_days: ShelfDays | None = None
    by_order: bool = False
    order_url: OrderUrl | None = None
    # What is there now.
    amount: Amount | None = None
    level: StockLevel | None = None
    expires_on: Date | None = None


class StockRecount(Strict):
    """How much there is now, in the new unit: an amount, or a level without a unit."""

    amount: Amount | None = None
    level: StockLevel | None = None


class StockItemUpdate(Strict):
    """Only the fields sent change; null empties a field, except the name."""

    name: ItemName | None = None
    unit: StockUnit | None = Field(
        default=None,
        description="Another unit empties the minimum, enough and the package, unless they are "
        "sent too, and the amounts in recipes and orders. With a history it needs `recount`.",
    )
    recount: StockRecount | None = Field(
        default=None,
        description="Only with another unit: the journal is deleted for good and starts anew "
        "with this.",
    )
    category_id: uuid.UUID | None = None
    minimum: Amount | None = Field(
        default=None,
        description="Null: when nothing is left. Zero: the same; never, without enough.",
    )
    enough: Amount | None = None
    pack: PositiveAmount | None = None
    shelf_days: ShelfDays | None = None
    by_order: bool | None = None
    order_url: OrderUrl | None = None
    ask: bool | None = None


class StockChangeKind(StrEnum):
    # More has come.
    ADD = "add"
    # Some is gone.
    TAKE = "take"
    # There is exactly this much, whatever the journal says.
    SET = "set"


class StockChange(Strict):
    kind: StockChangeKind
    amount: Amount | None = None
    level: StockLevel | None = None
    expires_on: Date | None = Field(default=None, description="Of what has come.")
    pack: PositiveAmount | None = Field(
        default=None, description="The size of one package of what has come; the item keeps it."
    )


class StockCheckAnswer(StrEnum):
    # Nobody knows how much: ask again later.
    THERE_IS = "there_is"
    # Nothing is left: it goes to the shopping list or to the orders.
    RUN_OUT = "run_out"
    # Do not ask about it any more.
    NOT_NEEDED = "not_needed"


class StockCheck(Strict):
    answer: StockCheckAnswer


class StockMovementUpdate(Strict):
    expires_on: Date | None


# ---- From receipts ----


class StorageReceiptOffer(BaseModel):
    """What the row probably is."""

    skip: bool = Field(description="Not for the storage: a bag, a delivery.")
    item_id: uuid.UUID | None = Field(description="An item the household has already.")
    item_name: str | None = Field(description="What the household calls that item.")
    name: str
    unit: StockUnit | None
    pack: int = Field(description="How much one unit of the receipt is.")
    category_id: uuid.UUID | None
    shelf_days: int | None


class StorageReceiptRowResponse(BaseModel):
    id: uuid.UUID
    printed_name: str | None = Field(description="Null: the receipt has only a code.")
    quantity: float = Field(description="Negative for a refund.")
    state: ReceiptRowState
    # Of an added row.
    item_name: str | None
    offer: StorageReceiptOffer | None = Field(description="For an open row.")


class StorageReceiptResponse(BaseModel):
    id: uuid.UUID
    date: Date
    seller: str
    open: int
    rows: list[StorageReceiptRowResponse]


class StorageReceiptPage(PageInfo):
    items: list[StorageReceiptResponse]


class StorageReceiptAnswer(Strict):
    """`skip`, an item of the household, or a new item."""

    row_id: uuid.UUID
    skip: bool = False
    item_id: uuid.UUID | None = None
    item: StockItemCreate | None = None
    pack: PositiveAmount = 1
    remember: bool = Field(default=True, description="Answer the next receipts the same way.")

    @model_validator(mode="after")
    def _one_answer(self) -> Self:
        if sum((self.skip, self.item_id is not None, self.item is not None)) != 1:
            raise ValueError("Give one of skip, item_id and item")
        return self


class StorageReceiptAnswers(Strict):
    rows: list[StorageReceiptAnswer] = Field(min_length=1, max_length=500)


class StorageReceiptsImport(Strict):
    days: int = Field(default=7, ge=1, le=60)


class StorageReceiptsImported(BaseModel):
    receipts: int
    open: int = Field(description="Rows that wait for an answer.")


# ---- Bar codes ----


class StockBarcodeFound(BaseModel):
    """What a scanned code is; without an item the household does not know it yet."""

    code: str
    item: StockItemResponse | None
    pack: int
    weight: int | None = Field(description="Grams, for what a shop has weighed itself.")
    name: str | None = Field(description="What the member's receipts call it.")
    received: int | None = Field(
        description="How much of the item receipts have brought in the last days: scanning it "
        "again would count it twice."
    )
    received_on: Date | None


class StockBarcodeLink(Strict):
    item_id: uuid.UUID
    pack: PositiveAmount = 1


class StockScanLine(Strict):
    item_id: uuid.UUID
    amount: PositiveAmount | None = Field(default=None, description="Null for a level.")
    pack: PositiveAmount | None = Field(default=None, description="The size of one package.")
    expires_on: Date | None = Field(default=None, description="Of what has come.")


class StockScans(Strict):
    lines: list[StockScanLine] = Field(min_length=1, max_length=200)


class StockScanned(BaseModel):
    items: int


# ---- What is remembered ----


class StorageRuleResponse(BaseModel):
    id: uuid.UUID
    name: str = Field(description="As a receipt prints it.")
    item_name: str | None = Field(description="Null: never goes to the storage.")


class StorageRulePage(PageInfo):
    items: list[StorageRuleResponse]


# ---- Shopping ----


class ShoppingLineResponse(BaseModel):
    row_id: uuid.UUID | None
    item_id: uuid.UUID | None = Field(description="Null: not kept in the storage.")
    name: str
    amount: int | None
    unit: StockUnit | None
    pack: int | None
    category_id: uuid.UUID | None
    reason: ShoppingReason
    meal: str | None = Field(description="The first dish that needs it.")
    need_by: Date | None
    checked: bool
    left: int | None = Field(description="What is there: null for a level and for plain words.")
    enough: int | None = Field(description="As much as the household wants to have.")
    photo_url: str | None
    order_url: str | None = Field(description="Where it is usually ordered.")


class ShoppingList(BaseModel):
    today: Date
    items: list[ShoppingLineResponse]


class ShoppingAdd(Strict):
    """An item of the household, or anything in words."""

    item_id: uuid.UUID | None = None
    text: ItemName | None = None
    amount: PositiveAmount | None = None

    @model_validator(mode="after")
    def _one_thing(self) -> Self:
        if (self.item_id is None) == (self.text is None):
            raise ValueError("Give either item_id or text")
        return self


class ShoppingState(StrEnum):
    OPEN = "open"
    # In the cart.
    CHECKED = "checked"
    # Not now: back when the item moves.
    REMOVED = "removed"


class ShoppingMark(Strict):
    item_id: uuid.UUID | None = None
    row_id: uuid.UUID | None = None
    state: ShoppingState | None = None
    amount: PositiveAmount | None = None

    @model_validator(mode="after")
    def _one_row(self) -> Self:
        if (self.item_id is None) == (self.row_id is None):
            raise ValueError("Give either item_id or row_id")
        return self


class CartLine(Strict):
    """What was bought: an item with how much of it, or a row in words. Words are only crossed
    out, unless they come with a new item to keep."""

    item_id: uuid.UUID | None = None
    row_id: uuid.UUID | None = None
    item: StockItemCreate | None = Field(default=None, description="Keep the words as this.")
    amount: PositiveAmount | None = Field(default=None, description="Null for a level.")
    pack: PositiveAmount | None = Field(default=None, description="The size of one package.")
    expires_on: Date | None = Field(default=None, description="Of what has come.")

    @model_validator(mode="after")
    def _one_row(self) -> Self:
        if (self.item_id is None) == (self.row_id is None):
            raise ValueError("Give either item_id or row_id")
        if self.item is not None and self.row_id is None:
            raise ValueError("Only words can become a new item")
        return self


class CartPutAway(Strict):
    lines: list[CartLine] = Field(min_length=1, max_length=500)


class ShoppingFinished(BaseModel):
    added: int = Field(description="What has come into the storage, without crossed out words.")


# ---- Orders ----

OrderNote = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=ORDER_NOTE_MAX_LENGTH)
]


class StorageOrderItem(BaseModel):
    """The item an order is about."""

    id: uuid.UUID
    name: str
    unit: StockUnit | None
    pack: int | None
    photo_url: str | None


class StorageOrderResponse(BaseModel):
    id: uuid.UUID
    name: str
    item: StorageOrderItem | None = Field(description="Null: not about anything in the storage.")
    amount: int | None = Field(description="How much is ordered, in `unit`.")
    unit: StockUnit | None
    pack: int | None = Field(description="How much is in one.")
    url: str | None = Field(description="Where to order it.")
    note: str | None
    state: OrderState
    received_on: Date | None = Field(description="By the member's calendar.")


class StorageOrderPage(PageInfo):
    today: Date
    items: list[StorageOrderResponse]


class StorageOrderCreate(Strict):
    """Without `item_id` the name of a known item finds it."""

    name: ItemName
    item_id: uuid.UUID | None = None
    amount: PositiveAmount | None = None
    unit: StockUnit | None = None
    pack: PositiveAmount | None = None
    url: OrderUrl | None = None
    note: OrderNote | None = None
    state: OrderState = OrderState.TO_ORDER


class StorageOrderUpdate(Strict):
    """Only what is sent changes."""

    name: ItemName | None = None
    item_id: uuid.UUID | None = None
    amount: PositiveAmount | None = None
    unit: StockUnit | None = None
    pack: PositiveAmount | None = None
    url: OrderUrl | None = None
    note: OrderNote | None = None
    state: OrderState | None = None


class StorageOrderReceive(Strict):
    """What has come: so much of an item, or nothing for the storage."""

    item_id: uuid.UUID | None = None
    amount: PositiveAmount | None = Field(
        default=None, description="Needed for an item that has a unit."
    )
    pack: PositiveAmount | None = None


# ---- Recipes and the menu ----


class IngredientData(Strict):
    name: ItemName
    amount: PositiveAmount | None = Field(default=None, description="For all the portions.")
    unit: StockUnit | None = None
    optional: bool = False


class RecipeData(Strict):
    name: RecipeName
    portions: Portions
    minutes: Minutes | None = None
    text: RecipeText | None = None
    ingredients: list[IngredientData] = Field(max_length=MAX_INGREDIENTS)


class IngredientResponse(BaseModel):
    item_id: uuid.UUID
    name: str
    amount: int | None
    unit: StockUnit | None
    optional: bool
    missing: bool = Field(description="Too little at home for these portions.")
    soon: bool = Field(description="Spoils soon.")


class RecipeResponse(BaseModel):
    id: uuid.UUID
    name: str
    portions: int
    minutes: int | None
    text: str | None
    ingredients: list[IngredientResponse]
    missing: int
    soon: int


class RecipePage(PageInfo):
    items: list[RecipeResponse]


class RecipesRequest(BaseModel):
    text: str


class RecipesText(Strict):
    text: str = Field(min_length=1, max_length=1_000_000)


class RecipesProblem(StrEnum):
    NO_JSON = "no_json"
    CUT = "cut"
    BROKEN = "broken"
    # JSON without recipes.
    FOREIGN = "foreign"
    TOO_MANY = "too_many"


class RecipesCheck(BaseModel):
    problem: RecipesProblem | None = None
    near: str | None = None
    line: int | None = None
    recipes: list[RecipeData] = []
    updates: list[str] = Field(
        default=[], description="The names among them that the household has already."
    )


class RecipesCreate(Strict):
    recipes: list[RecipeData] = Field(min_length=1, max_length=MAX_RECIPES)


class RecipesAdded(BaseModel):
    added: int


class MealResponse(BaseModel):
    id: uuid.UUID
    date: Date
    recipe_id: uuid.UUID
    name: str
    minutes: int | None
    portions: int
    cooked: bool
    missing: list[str] = Field(description="What there is too little of for this dish.")


class MealList(BaseModel):
    today: Date
    portions: int = Field(description="As many as the last time, to start with.")
    items: list[MealResponse]


class MealCreate(Strict):
    recipe_id: uuid.UUID
    date: Date
    portions: Portions | None = Field(
        default=None, description="By default as many as the last time."
    )


class MealUpdate(Strict):
    date: Date | None = None
    portions: Portions | None = None


class MealTaken(BaseModel):
    name: str
    amount: int
    unit: StockUnit


class MealAsked(BaseModel):
    item_id: uuid.UUID
    name: str


class MealCooked(BaseModel):
    meal: MealResponse
    taken: list[MealTaken] = Field(description="What went out of the storage.")
    asked: list[MealAsked] = Field(description="Has a level: is there still enough?")


# ---- The household ----


class HouseholdMemberResponse(BaseModel):
    """Never the email."""

    display_name: str
    username: str
    default_avatar: DefaultAvatar | None
    avatar_url: str | None
    me: bool


class HouseholdResponse(BaseModel):
    members: list[HouseholdMemberResponse]
    full: bool = Field(description="No more people fit, so there is nobody to invite.")


class HouseholdInviteResponse(BaseModel):
    url: str = Field(description="Works once; shown only now.")
    expires_at: datetime


class HouseholdInvitePreview(BaseModel):
    members: list[str] = Field(description="Who is in the household.")
    mine: bool = Field(description="The person is in it already.")
    in_use: bool = Field(description="Joining drops what the person keeps now.")


class HouseholdJoin(Strict):
    token: str = Field(min_length=20, max_length=100)
    leave: bool = Field(default=False, description="Drop what I keep now.")


# ---- The overview ----


class StorageOverview(BaseModel):
    today: Date
    at_home: int = Field(description="How many things there are.")
    soon: list[StockItemResponse] = Field(description="Spoils within three days, or has.")
    low: list[StockItemResponse]
    doubtful: list[StockItemResponse] = Field(description="At most three questions at a time.")
    offers: list[StockItemResponse] = Field(
        default=[], deprecated=True, description="Always empty: a minimum is set by a member."
    )
    to_buy: int
    to_order: int = Field(description="What runs out and is ordered, and the orders to make.")
    to_pick_up: int = Field(description="Orders that wait to be picked up.")
    receipts: int = Field(description="The member's receipts with open rows.")
    receipt_rows: int
    members: int
    empty: bool = Field(description="Nothing has been kept here yet.")


class StorageIngredientHint(BaseModel):
    """What is usual for a thing with this name."""

    unit: StockUnit | None
    category_id: uuid.UUID | None
    shelf_days: int | None
