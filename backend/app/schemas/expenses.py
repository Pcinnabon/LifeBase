"""The section Expenses through the API. Money is in minor units with its currency."""

import uuid
from datetime import date as Date
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.models.expense import (
    EXPENSE_NAME_MAX_LENGTH,
    EXPENSE_NOTE_MAX_LENGTH,
    KEY_MAX_LENGTH,
    ExpenseKind,
    ExpenseReview,
    ExpenseSource,
)
from app.schemas.bank_template import BankTemplate
from app.schemas.pagination import PageInfo
from app.services.expenses.statements import LineProblem, Operation

# A limit no real purchase reaches; it keeps the sums far from the size of the column.
MAX_MINOR = 10**13
MAX_QUANTITY = 10**6
# An answer of an assistant: weeks of receipts at once, and the longest of them.
MAX_RECEIPTS = 100
MAX_RECEIPT_ITEMS = 500
MAX_ANSWER_LENGTH = 1_000_000
# It travels in a form together with the statement, where a field holds 1 MB.
MAX_FIX_LENGTH = 300_000
# Years of one card: a longer statement is sent in parts.
MAX_OPERATIONS = 2000

Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=EXPENSE_NAME_MAX_LENGTH),
]
# Empty: not said.
AnyName = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=EXPENSE_NAME_MAX_LENGTH)
]
CategoryName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=EXPENSE_NOTE_MAX_LENGTH)]
Key = Annotated[str, StringConstraints(min_length=1, max_length=KEY_MAX_LENGTH)]
Currency = Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")]
PositiveMinor = Annotated[int, Field(gt=0, le=MAX_MINOR, description="In minor units.")]
Month = Annotated[str, StringConstraints(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]


class ExpenseIcon(StrEnum):
    """Pictures of categories; clients draw them."""

    CART = "cart"
    COFFEE = "coffee"
    TAXI = "taxi"
    FUEL = "fuel"
    CAR = "car"
    HOME = "home"
    RECEIPT = "receipt"
    HEALTH = "health"
    BEAUTY = "beauty"
    CLOTHES = "clothes"
    TICKET = "ticket"
    REPEAT = "repeat"
    PLANE = "plane"
    GIFT = "gift"
    WINE = "wine"
    CHILD = "child"
    PET = "pet"
    STUDY = "study"
    SPORT = "sport"
    TOOLS = "tools"
    DOTS = "dots"


_GAP = (
    "How far the operations are from the bank's own total: 0 when they agree, above 0 when so "
    "much is missing, below when so much was read twice or wrong. Null: it printed none."
)


class ExpenseCategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str | None = Field(description="Of the starting set: clients translate it.")
    name: str | None = Field(description="The member's own name; it goes before the code's.")
    icon: ExpenseIcon
    limit_minor: int | None = Field(description="The most to spend here in a month.")


class ExpenseCategoryList(BaseModel):
    items: list[ExpenseCategoryResponse]


class ExpenseCategoryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: CategoryName
    icon: ExpenseIcon = ExpenseIcon.DOTS
    limit_minor: PositiveMinor | None = None


class ExpenseCategoryUpdate(BaseModel):
    """Only the fields sent change; `limit_minor: null` removes the limit."""

    model_config = ConfigDict(extra="forbid")

    name: CategoryName | None = None
    icon: ExpenseIcon | None = None
    limit_minor: PositiveMinor | None = None


class ExpenseTransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    date: Date
    amount_minor: int = Field(description="Negative: money that left; positive: that came.")
    currency: str
    kind: ExpenseKind
    source: ExpenseSource
    review: ExpenseReview | None = Field(description="What the member is asked about it.")
    name: str = Field(description="The shop or the person; the item when neither is known.")
    item: str | None = Field(
        default=None, description="What a manual one was spent on or came for."
    )
    details: str | None = Field(description="The words of the statement.")
    note: str | None
    category_id: uuid.UUID | None
    key: str | None = Field(description="What a rule recognizes it by.")
    pending: bool = Field(description="The bank has not confirmed it yet.")
    cash: bool
    items_count: int = Field(default=0, description="Products of its receipt.")
    found_product: str | None = Field(
        default=None,
        description="With `q`: the product of its receipt it was found by, when nothing else "
        "of it has the words.",
    )


class ExpenseTransactionPage(PageInfo):
    items: list[ExpenseTransactionResponse]


class ExpenseReceiptItemResponse(BaseModel):
    product_id: uuid.UUID
    name: str | None = Field(description="The product's name; null: the member has to give one.")
    printed_name: str | None = Field(description="As on the receipt.")
    category_id: uuid.UUID | None = Field(
        description="The product's own; null: the category of the purchase."
    )
    quantity: float
    total_minor: int


class ExpenseReceiptResponse(BaseModel):
    id: uuid.UUID
    transaction_id: uuid.UUID
    seller: str
    seller_bin: str | None
    address: str | None
    date: Date
    time: str | None
    total_minor: int
    currency: str
    items: list[ExpenseReceiptItemResponse]


class ExpenseTransactionDetails(ExpenseTransactionResponse):
    alike: int = Field(
        description="Other transactions of the same shop or person that hold the same answer: "
        "`past` changes them too."
    )
    account_name: str | None
    account_digits: str | None
    receipt: ExpenseReceiptResponse | None
    seller_id: str | None = Field(description="Whose purchases it is one of, when a shop's.")


class ExpenseTransactionCreate(BaseModel):
    """Something no statement has: cash, another bank."""

    model_config = ConfigDict(extra="forbid")

    date: Date
    amount_minor: PositiveMinor
    currency: Currency = "KZT"
    kind: ExpenseKind = ExpenseKind.EXPENSE
    name: AnyName = Field(default="", description="Where, or from whom. A new one is remembered.")
    item: AnyName = Field(
        default="", description="What for: a product of the member's, or a new one."
    )
    category_id: uuid.UUID | None = Field(
        default=None, description="Null: the one of the item, if it has any."
    )
    note: Note | None = None
    cash: bool = True

    @model_validator(mode="after")
    def _where_or_what_for(self) -> Self:
        if not self.name and not self.item:
            raise ValueError("a place or an item is needed")
        return self


class ExpenseSuggestion(BaseModel):
    name: str
    category_id: uuid.UUID | None


class ExpenseSuggestions(BaseModel):
    """What the member has already written or uploaded, the most used first, up to 500."""

    places: list[ExpenseSuggestion] = Field(description="Shops; for income, who sent it.")
    items: list[ExpenseSuggestion]


class ExpenseTransactionUpdate(BaseModel):
    """Only the fields sent change. The date, the sum and the item change only in a manual
    one, and only there the name can be emptied, when there is an item. With
    `remember` the kind, the category and the name also become the answer about the same shop
    or person, for open transactions and the ones to come; with `past` as well, also for those
    that hold the answer this one had."""

    model_config = ConfigDict(extra="forbid")

    kind: ExpenseKind | None = None
    category_id: uuid.UUID | None = None
    name: AnyName | None = None
    item: AnyName | None = None
    note: Note | None = None
    date: Date | None = None
    amount_minor: PositiveMinor | None = None
    remember: bool = False
    past: bool = Field(default=False, description="Only together with `remember`.")


class ExpenseStatementResponse(BaseModel):
    id: uuid.UUID
    created_at: datetime
    account_name: str
    last_digits: str
    period_first: Date | None
    period_last: Date | None
    added: int
    repeated: int = Field(description="Rows an earlier statement had already.")
    unread: int = Field(description="Rows that could not be read when it was added as it was.")
    gap_minor: int | None = Field(description=_GAP)
    currency: str


class ExpenseStatementPage(PageInfo):
    items: list[ExpenseStatementResponse]


class ExpenseImportStatus(StrEnum):
    ADDED = "added"
    # Not everything was read: nothing is stored until the member decides.
    PARTLY = "partly"


class ExpenseUnreadLine(BaseModel):
    """A line of the statement that is not among the operations. It is never stored."""

    text: str = Field(description="As printed, without long numbers.")
    problem: LineProblem


class ExpenseImportResponse(BaseModel):
    """What came of a file. One file can hold statements of several cards."""

    status: ExpenseImportStatus
    account_name: str
    last_digits: list[str]
    first: Date | None
    last: Date | None
    count: int = Field(description="Operations that were read.")
    added: int = Field(description="New ones; 0: everything was here already.")
    repeated: int
    to_review: int = Field(description="Added ones the member is asked about.")
    questions: int = Field(description="Questions that are open now.")
    gap_minor: int | None = Field(description=_GAP)
    currency: str
    lines: list[ExpenseUnreadLine] = Field(description="What could not be read, the first 100.")
    lines_total: int
    request: str | None = Field(
        description="A text for any assistant, in the member's language, that asks to find what "
        "is missing: `POST /expenses/statements/check` reads the answer. Null when everything "
        "was read, or when an assistant cannot help."
    )


# As a bank prints it: whole units with two digits after the point.
Printed = Annotated[Decimal, Field(max_digits=13, decimal_places=2)]


class ExpenseStatementOperation(BaseModel):
    """One line of a statement an assistant has read."""

    model_config = ConfigDict(extra="forbid")

    date: Date = Field(description="The day of the operation.")
    amount: Printed = Field(
        description="As printed, in whole units and not in hundredths: -3900.50. Money that "
        "left is negative."
    )
    name: Name = Field(
        description="The shop, the person or the purpose exactly as printed, without the date "
        "and the sum."
    )
    operation: Literal[
        Operation.PURCHASE,
        Operation.PENDING,
        Operation.REFUND,
        Operation.TRANSFER,
        Operation.INCOMING,
        Operation.OWN,
        Operation.CASH,
        Operation.REWARD,
    ] = Field(
        description="`purchase`: a purchase, a service, a fee; `pending`: a purchase the bank "
        "has not confirmed yet; `refund`: money back from a shop; `transfer`: to another "
        "person; `incoming`: a salary, a deposit, a transfer from another person; `own`: "
        "between the member's own accounts, savings, a payment of a loan; `cash`: from an "
        "ATM; `reward`: interest and cashback."
    )
    currency: Currency | None = Field(
        default=None, description="Only when it is not the currency of the statement."
    )


class ExpenseStatementOperations(BaseModel):
    """A statement of one card, read by an assistant. The file itself is never sent."""

    model_config = ConfigDict(extra="forbid")

    bank: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)] = (
        Field(
            description="An id from the list of banks, or the name of a bank that is not there. "
            "For a card that is here already use the same name as before."
        )
    )
    last_digits: Annotated[str, StringConstraints(pattern=r"^(\d{4})?$")] = Field(
        default="",
        description="The last four digits of the card or the account, the same as in earlier "
        "statements; empty when none are printed. Never the whole number.",
    )
    first: Date | None = Field(default=None, description="The first day of the period.")
    last: Date | None = Field(default=None, description="The last day of the period.")
    currency: Currency
    total_out: Annotated[Printed, Field(ge=0)] | None = Field(
        default=None,
        description="What the bank printed as spent in the period, without a sign. Printed "
        "totals and balances are what the operations are checked against: send every one the "
        "statement has, and never count them yourself.",
    )
    total_in: Annotated[Printed, Field(ge=0)] | None = Field(
        default=None, description="What the bank printed as received in the period."
    )
    balance_before: Printed | None = Field(
        default=None, description="The printed balance at the start of the period."
    )
    balance_after: Printed | None = Field(
        default=None, description="The printed balance at the end of the period."
    )
    operations: Annotated[
        list[ExpenseStatementOperation], Field(min_length=1, max_length=MAX_OPERATIONS)
    ] = Field(
        description="Every operation of the statement. A day is always sent whole: operations "
        "that are here already are recognized by the other ones of their day."
    )
    as_is: bool = Field(
        default=False,
        description="Add it though the totals do not agree. Only when the member has said so.",
    )


class ExpenseFixProblem(StrEnum):
    NO_JSON = "no_json"
    CUT = "cut"
    BROKEN = "broken"
    # JSON without operations or a template.
    FOREIGN = "foreign"
    # A template with `mistakes`.
    INVALID = "invalid"
    TOO_MANY = "too_many"
    # The answer has nothing that was not read already, or nothing the statement has.
    NOTHING_NEW = "nothing_new"


class ExpenseFoundRow(BaseModel):
    """An operation of an assistant's answer."""

    date: Date
    amount_minor: int
    currency: str
    name: str


class ExpenseStatementCheck(BaseModel):
    """What an assistant's answer adds to a statement. Nothing of it is stored."""

    problem: ExpenseFixProblem | None = None
    line: int | None = Field(default=None, description="The line of broken JSON, from 1.")
    mistakes: list[str] = Field(
        default=[], description="Where and what is wrong in the template, for the assistant."
    )
    whole: bool = Field(default=False, description="Nothing is missing any more.")
    found: list[ExpenseFoundRow] = Field(default=[], description="The first 100.")
    found_total: int = 0
    refused: list[ExpenseFoundRow] = Field(
        default=[],
        description="Operations the statement does not have, or that lead away from the "
        "bank's total. The first 100.",
    )
    gap_minor: int | None = Field(default=None, description=_GAP)
    currency: str = "KZT"
    lines: list[ExpenseUnreadLine] = Field(
        default=[], description="What still could not be read, the first 100."
    )
    lines_total: int = 0
    seen: str = Field(
        default="",
        description="For a bank of the member's own: the start of the file as the section sees "
        "it, without long numbers.",
    )


class ExpenseBankResponse(BaseModel):
    id: str = Field(description="What `POST /expenses/statements` takes as `bank`.")
    name: str
    own: bool = Field(description="Added by the member with a template.")


class ExpenseBankList(BaseModel):
    items: list[ExpenseBankResponse]


class ExpenseBankRequest(BaseModel):
    """A text for any assistant: it asks to describe the layout of a bank's statement.
    It holds rules only, nothing about the member."""

    text: str


class ExpenseBankWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    template: BankTemplate


class ExpenseBankProblem(StrEnum):
    NO_JSON = "no_json"
    CUT = "cut"
    BROKEN = "broken"
    # JSON, but not a template.
    FOREIGN = "foreign"
    # A template with `mistakes`.
    INVALID = "invalid"
    # A right template that finds nothing in this file.
    NOTHING_READ = "nothing_read"


class ExpenseBankRow(BaseModel):
    """An operation as the section would add it."""

    date: Date
    amount_minor: int
    currency: str
    name: str
    kind: ExpenseKind


class ExpenseBankCheck(BaseModel):
    """What a template finds in a statement. Nothing of it is stored."""

    problem: ExpenseBankProblem | None = None
    line: int | None = Field(default=None, description="The line of broken JSON, from 1.")
    mistakes: list[str] = Field(
        default=[], description="Where and what is wrong in the template, for the assistant."
    )
    template: BankTemplate | None = None
    rows: list[ExpenseBankRow] = Field(default=[], description="The first 100.")
    count: int = 0
    spent_minor: int = Field(default=0, description="All money that left, transfers too.")
    received_minor: int = 0
    currency: str = "KZT"
    first: Date | None = None
    last: Date | None = None
    whole: bool = Field(default=False, description="Everything was read and adds up.")
    lines: list[ExpenseUnreadLine] = Field(
        default=[], description="What could not be read, the first 100."
    )
    lines_total: int = 0
    gap_minor: int | None = Field(default=None, description=_GAP)
    seen: str = Field(
        default="",
        description="The start of the file as the section sees it, without long numbers: an "
        "assistant corrects its template by it.",
    )


class ExpenseReceiptCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: Annotated[str, StringConstraints(strip_whitespace=True, min_length=8, max_length=500)] = (
        Field(description="The link in the QR code of a fiscal receipt.")
    )


class ExpenseReceiptAdded(BaseModel):
    receipt: ExpenseReceiptResponse
    matched: bool = Field(description="It joined a purchase a statement already had.")


class ExpenseReceiptsRequest(BaseModel):
    """A text for any assistant: it asks to read the receipts sent with it and to answer
    with JSON (`POST /expenses/receipts/check` reads the answer). It holds rules and the
    names of the member's categories."""

    text: str


class ExpenseReceiptsText(BaseModel):
    """What the member pasted, or the content of one or several files, as it is."""

    model_config = ConfigDict(extra="forbid")

    text: Annotated[str, StringConstraints(max_length=MAX_ANSWER_LENGTH)]


class ExpenseReceiptsProblem(StrEnum):
    # The text has no JSON at all.
    NO_JSON = "no_json"
    # The JSON has no end: `near` names the last shop it holds.
    CUT = "cut"
    # The JSON cannot be read: `near` and `line` say where.
    BROKEN = "broken"
    # JSON without receipts.
    FOREIGN = "foreign"
    # The assistant found no receipts.
    EMPTY = "empty"
    TOO_MANY = "too_many"


class ExpenseReadItem(BaseModel):
    """A row of a receipt an assistant has read."""

    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    quantity: Annotated[float, Field(gt=0, le=MAX_QUANTITY)] = 1
    total_minor: Annotated[int, Field(ge=0, le=MAX_MINOR)]
    gtin: Annotated[str, StringConstraints(pattern=r"^\d{14}$")] | None = Field(
        default=None, description="The bar code."
    )
    category_id: uuid.UUID | None = Field(
        default=None, description="For a product seen for the first time."
    )


class ExpenseReceiptRead(BaseModel):
    """A receipt as an assistant has read it. What it could not read is null."""

    seller: str | None
    seller_bin: str | None
    address: str | None
    date: Date | None
    time: str | None
    total_minor: int | None
    currency: str
    refund: bool
    cash: bool
    category_id: uuid.UUID | None
    items: list[ExpenseReadItem]
    known: bool = Field(description="The member has answered about this shop before.")
    here: bool = Field(
        description="Looks like a receipt added before, or like another one of this answer."
    )


class ExpenseReceiptsCheck(BaseModel):
    """The receipts to look through before they are added, or why there are none."""

    today: Date = Field(description="The member's today: a later receipt is not taken.")
    receipts: list[ExpenseReceiptRead] = []
    problem: ExpenseReceiptsProblem | None = None
    near: str | None = Field(default=None, description="The shop last read before the problem.")
    line: int | None = Field(default=None, description="The line of the problem, from 1.")


class ExpenseReadReceiptCreate(BaseModel):
    """A receipt the member has looked through."""

    model_config = ConfigDict(extra="forbid")

    seller: Name
    seller_bin: Annotated[str, StringConstraints(pattern=r"^\d{12}$")] | None = None
    address: Annotated[str, StringConstraints(max_length=300)] | None = None
    date: Date
    time: Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")] | None = None
    total_minor: PositiveMinor
    currency: Currency = "KZT"
    refund: bool = False
    cash: bool = False
    category_id: uuid.UUID | None = Field(
        default=None,
        description="What a new shop is, kept as a rule. Null: the section asks. A shop the "
        "member has answered about keeps that answer.",
    )
    items: Annotated[list[ExpenseReadItem], Field(max_length=MAX_RECEIPT_ITEMS)] = []
    again: bool = Field(
        default=False, description="Add it though it looks like one that is here (`here`)."
    )


class ExpenseReceiptsCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    receipts: Annotated[
        list[ExpenseReadReceiptCreate], Field(min_length=1, max_length=MAX_RECEIPTS)
    ]


class ExpenseReceiptsAdded(BaseModel):
    added: int
    matched: int = Field(description="Joined purchases a statement already had.")
    skipped: int = Field(description="Were here already.")
    to_review: int = Field(description="Questions of the section that are open now.")


class ExpenseAskedTransaction(BaseModel):
    id: uuid.UUID
    date: Date
    amount_minor: int
    details: str | None = Field(description="The words of the statement.")


class ExpenseQuestionResponse(BaseModel):
    about: ExpenseReview
    key: str
    name: str
    details: str | None
    count: int
    amount_minor: int
    currency: str
    last_date: Date
    suggested_category_id: uuid.UUID | None
    transactions: list[ExpenseAskedTransaction] = Field(
        description="The latest 50, the earliest of them first. Each can be answered alone."
    )


class ExpenseQuestionPage(PageInfo):
    items: list[ExpenseQuestionResponse]


class ExpenseAnswer(BaseModel):
    """What to do with every open transaction that has this key, and with the next ones."""

    model_config = ConfigDict(extra="forbid")

    key: Key
    kind: ExpenseKind
    category_id: uuid.UUID | None = Field(
        default=None, description="Needed for spending, but not for cash and not for a shop."
    )
    name: Name | None = Field(default=None, description="Instead of the bank's name.")
    note: Note | None = Field(
        default=None,
        description="What for: a note on these transactions. Empty text takes a note away.",
    )
    remember: bool = Field(default=True, description="False: ask again next time.")
    transaction_id: uuid.UUID | None = Field(
        default=None, description="Answer about this one only; the others stay open."
    )


class ExpenseAnswered(BaseModel):
    id: uuid.UUID = Field(description="`DELETE /expenses/answers/{answer_id}` takes it back.")
    updated: int = Field(description="Transactions that changed.")
    left: int = Field(description="Questions that remain.")


class ExpenseRuleResponse(BaseModel):
    """An answer the section remembers."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    about: ExpenseReview
    key: str
    name: str
    kind: ExpenseKind
    category_id: uuid.UUID | None
    answered_at: datetime
    settled: int = Field(default=0, description="Transactions that hold this answer.")


class ExpenseRuleUpdate(BaseModel):
    """Another answer about the same shop or person."""

    model_config = ConfigDict(extra="forbid")

    kind: ExpenseKind
    category_id: uuid.UUID | None = None
    past: bool = Field(
        default=False, description="Also change the transactions that hold the old answer."
    )


class ExpenseRuleChanged(BaseModel):
    rule: ExpenseRuleResponse
    updated: int = Field(description="Past transactions that changed.")


class ExpenseRulePage(PageInfo):
    items: list[ExpenseRuleResponse]


class ExpenseCategoryTotal(BaseModel):
    category_id: uuid.UUID | None = Field(description="Null: without a category yet.")
    spent_minor: int
    limit_minor: int | None


class ExpenseMonthTotal(BaseModel):
    month: Month
    spent_minor: int
    income_minor: int


class ExpenseRecurring(BaseModel):
    key: str
    name: str
    category_id: uuid.UUID | None
    amount_minor: int
    last_date: Date
    next_date: Date


class ExpenseOtherCurrency(BaseModel):
    currency: str
    spent_minor: int


class ExpenseOverview(BaseModel):
    month: Month
    today: Date
    currency: str
    spent_minor: int = Field(description="Spending less refunds; transfers never count.")
    income_minor: int
    before_minor: int | None = Field(
        description="The month before, up to the same day while this one goes on; null when "
        "there is nothing earlier."
    )
    categories: list[ExpenseCategoryTotal] = Field(description="The biggest first.")
    days: list[int] = Field(description="Spending of every day of the month.")
    months: list[ExpenseMonthTotal] = Field(description="Up to 12, this one last.")
    recurring: list[ExpenseRecurring]
    other_currencies: list[ExpenseOtherCurrency]
    questions: int = Field(description="How many things the member is asked about.")
    transactions: int = Field(
        description="How many the month has, with transfers and open questions."
    )
    empty: bool = Field(description="The member has nothing in the section yet.")
    last_month: Month | None = Field(description="The last one with transactions.")
    statement_month: Month | None = Field(description="The last one a statement is for.")


class ExpenseProductPeriod(StrEnum):
    MONTH = "month"
    QUARTER = "quarter"
    YEAR = "year"
    ALL = "all"


class ExpenseProductResponse(BaseModel):
    id: uuid.UUID
    name: str | None
    category_id: uuid.UUID | None = Field(description="Its own, when the member gave it one.")
    purchase_category_id: uuid.UUID | None = Field(
        description="Of its latest purchase: a product without its own one counts there."
    )
    spent_minor: int
    quantity: float
    purchases: int
    last_date: Date
    last_seller: str = Field(description="Empty after a manual entry without a place.")
    last_price_minor: int = Field(description="Of one, the last time it was bought.")
    currency: str


class ExpenseProductPage(PageInfo):
    items: list[ExpenseProductResponse]


class ExpenseProductPurchase(BaseModel):
    transaction_id: uuid.UUID
    date: Date
    seller: str = Field(description="Empty in a manual entry without a place.")
    printed_name: str | None
    quantity: float
    total_minor: int
    currency: str


class ExpenseProductDetails(ExpenseProductResponse):
    first_date: Date
    history: list[ExpenseProductPurchase] = Field(description="The latest first, up to 100.")


class ExpenseProductUpdate(BaseModel):
    """Only the fields sent change; `category_id: null` returns the product to the category
    of its purchases."""

    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    category_id: uuid.UUID | None = None


class ExpenseProductMerge(BaseModel):
    model_config = ConfigDict(extra="forbid")

    other_id: uuid.UUID = Field(description="The same product under another name; it goes.")


class ExpenseSellerResponse(BaseModel):
    """A shop of statements, receipts and manual entries. The same name is one seller."""

    id: str = Field(description="Follows the name: a renamed seller gets another one.")
    name: str
    category_id: uuid.UUID | None = Field(description="Of its latest purchase that has one.")
    currency: str
    spent_minor: int = Field(description="Purchases less refunds.")
    purchases: int
    average_minor: int = Field(description="Of a purchase.")
    last_date: Date


class ExpenseSellerPage(PageInfo):
    items: list[ExpenseSellerResponse]


class ExpenseSellerMonth(BaseModel):
    month: Month
    spent_minor: int


class ExpenseSellerProduct(BaseModel):
    id: uuid.UUID
    name: str | None
    spent_minor: int
    quantity: float
    purchases: int


class ExpenseSellerDetails(ExpenseSellerResponse):
    first_date: Date
    today: Date
    addresses: list[str] = Field(description="On its receipts, the most visited first, up to 5.")
    months: list[ExpenseSellerMonth] = Field(description="Up to 12, this one last.")
    products: list[ExpenseSellerProduct] = Field(
        description="Of its receipts, the most expensive in all first, up to 50."
    )
    history: list[ExpenseTransactionResponse] = Field(description="The latest first, up to 100.")
