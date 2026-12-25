"""What a bank's statement looks like, described by an assistant of the member's choice.

It is a form, not a program: names of columns and words of the bank in fixed fields. There
is nothing in it to run, no expression to search by, and every field has a limit.
"""

from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import BaseModel, Field, StringConstraints, model_validator

Printed = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class Holds(StrEnum):
    """What a column holds."""

    DATE = "date"
    # One sum with its sign, or two columns: money that left and money that came.
    AMOUNT = "amount"
    SPENT = "spent"
    RECEIVED = "received"
    CURRENCY = "currency"
    # The bank's word for the operation, such as "Purchase".
    OPERATION = "operation"
    # The shop, the person, the words about it.
    DETAILS = "details"
    OTHER = "other"


class BankColumn(BaseModel):
    title: Printed | None = Field(
        default=None, description="As printed; null in a table without titles."
    )
    holds: Holds


class BankTotals(BaseModel):
    """The words printed right before the bank's own totals."""

    spent: Printed | None = None
    received: Printed | None = None
    opening: Printed | None = None
    closing: Printed | None = None


class BankOperation(StrEnum):
    PURCHASE = "purchase"
    PENDING = "pending"
    REFUND = "refund"
    TRANSFER = "transfer"
    INCOMING = "incoming"
    OWN = "own"
    CASH = "cash"
    REWARD = "reward"


class BankTemplate(BaseModel):
    format: Literal["lifebase.bank"] = "lifebase.bank"
    version: Literal[1] = 1
    bank: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)] = (
        Field(description="The name of the bank, as the member calls it.")
    )
    columns: Annotated[list[BankColumn], Field(min_length=2, max_length=12)] = Field(
        description="Every column of the table of operations, from the left."
    )
    date_format: Annotated[
        str,
        StringConstraints(pattern=r"^(DD|D|MMM|MM|M|YYYY|YY)([ ./,-]+(DD|D|MMM|MM|M|YYYY|YY)){2}$"),
    ] = Field(default="DD.MM.YYYY", max_length=20)
    unsigned: Literal["spent", "received"] = Field(
        default="spent", description="What a sum without a plus or a minus means."
    )
    currency: Annotated[str, StringConstraints(pattern=r"^[A-Z]{3}$")] = "KZT"
    account_after: Printed | None = Field(
        default=None, description="The words before the number of the card or the account."
    )
    operations: Annotated[dict[Printed, BankOperation], Field(max_length=60)] = {}
    totals: BankTotals = BankTotals()

    @model_validator(mode="after")
    def _is_enough(self) -> Self:
        held = [column.holds for column in self.columns]
        if held.count(Holds.DATE) != 1:
            raise ValueError("exactly one column must hold the date")
        if (Holds.AMOUNT in held) == (Holds.SPENT in held or Holds.RECEIVED in held):
            raise ValueError("either one column holds the amount, or two hold spent and received")
        if any(held.count(one) > 1 for one in Holds if one is not Holds.OTHER):
            raise ValueError("only `other` can be held by several columns")
        if Holds.DETAILS not in held and Holds.OPERATION not in held:
            raise ValueError("a column must hold the details or the operation")
        parts = self.date_format.replace("MMM", "MM").upper()
        if not all(letter in parts for letter in "DMY"):
            raise ValueError("date_format needs a day, a month and a year")
        return self
