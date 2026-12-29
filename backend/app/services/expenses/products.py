"""Products of receipts and manual entries. Shops name one product differently, so a product
has several aliases: its bar code, its catalogue code and every name printed for it. What
the member says about a product (its name, its category, "these two are the same") is kept
with it and recognizes the next purchase."""

import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import (
    ExpenseCategory,
    ExpenseProduct,
    ExpenseProductAlias,
    ExpenseReceiptItem,
    ExpenseTransaction,
    User,
)
from app.models.common import utc_now
from app.services.expenses.formats import hint_product, squeeze
from app.services.expenses.ofd import ParsedItem


def alias_keys(item: ParsedItem) -> list[str]:
    """The surest first."""
    keys = []
    if item.gtin:
        keys.append(f"gtin:{item.gtin}")
    if item.ntin:
        keys.append(f"ntin:{item.ntin}")
    if item.name:
        # Numbers matter here: "1 l" and "2 l" are different products.
        keys.append(f"name:{squeeze(item.name).lower()}"[:250])
    return keys


def product_of(
    session: Session, user: User, item: ParsedItem, categories: dict[str, uuid.UUID]
) -> ExpenseProduct:
    """The product of a printed row: known by any alias, or a new one. New aliases of the
    row join it."""
    keys = alias_keys(item)
    aliases = {
        alias.key: alias
        for alias in session.scalars(
            select(ExpenseProductAlias).where(
                ExpenseProductAlias.user_id == user.id, ExpenseProductAlias.key.in_(keys)
            )
        )
    }
    known = next((aliases[key] for key in keys if key in aliases), None)
    product = session.get(ExpenseProduct, known.product_id) if known else None
    if product is None:
        hint = hint_product(item.name) if item.name else None
        product = ExpenseProduct(
            user_id=user.id,
            name=item.name,
            category_id=item.category_id or (categories.get(hint) if hint else None),
        )
        session.add(product)
        session.flush()
    elif product.name is None:
        # The code was seen without a name; this shop prints one.
        product.name = item.name
    session.add_all(
        ExpenseProductAlias(user_id=user.id, product_id=product.id, key=key)
        for key in keys
        if key not in aliases
    )
    session.flush()
    return product


def named_product(
    session: Session, user: User, name: str, categories: dict[str, uuid.UUID]
) -> ExpenseProduct:
    """The product a member means by a name they typed: the one they see under it, one a
    receipt has called so, or a new one."""
    seen = squeeze(name).casefold()
    known = session.scalars(
        select(ExpenseProduct)
        .where(ExpenseProduct.user_id == user.id, ExpenseProduct.name.is_not(None))
        .order_by(ExpenseProduct.created_at, ExpenseProduct.id)
    )
    for product in known:
        if squeeze(product.name or "").casefold() == seen:
            return product
    return product_of(session, user, ParsedItem(squeeze(name), 1, 0), categories)


def codes_of(categories: list[ExpenseCategory]) -> dict[str, uuid.UUID]:
    return {row.code: row.id for row in categories if row.code is not None}


def get_product(session: Session, user: User, product_id: uuid.UUID) -> ExpenseProduct | None:
    return session.scalars(
        select(ExpenseProduct).where(
            ExpenseProduct.user_id == user.id, ExpenseProduct.id == product_id
        )
    ).one_or_none()


def merge_products(
    session: Session, user: User, product: ExpenseProduct, other: ExpenseProduct
) -> None:
    """`other` is the same thing under another name: its purchases and aliases move to
    `product`, so the next receipt with that name finds it."""
    for table in (ExpenseProductAlias, ExpenseReceiptItem, ExpenseTransaction):
        session.execute(
            update(table)
            .where(table.user_id == user.id, table.product_id == other.id)
            .values(product_id=product.id, updated_at=utc_now())
            .execution_options(synchronize_session=False)
        )
    product.name = product.name or other.name
    product.category_id = product.category_id or other.category_id
    product.updated_at = utc_now()
    session.flush()
    session.expire(other)
    session.delete(other)
    session.flush()
