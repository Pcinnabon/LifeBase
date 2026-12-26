"""Adding a receipt: it joins the purchase it was printed for."""

import uuid
from datetime import timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import (
    ExpenseKind,
    ExpenseReceipt,
    ExpenseReceiptItem,
    ExpenseReview,
    ExpenseSource,
    ExpenseTransaction,
    Section,
    User,
)
from app.services.expenses.categories import ensure_categories
from app.services.expenses.formats import cut, shop_key
from app.services.expenses.learning import answer, learn, rules_of, settle
from app.services.expenses.ofd import ParsedReceipt, ReceiptLink
from app.services.expenses.products import codes_of, product_of
from app.services.profile import open_section
from app.services.storage.receipts import receipt_added

NEAR = timedelta(days=3)


class ReceiptExistsError(Exception):
    """The member has added this receipt before."""


def find_receipt(session: Session, user: User, link: ReceiptLink) -> ExpenseReceipt | None:
    return session.scalars(
        select(ExpenseReceipt).where(
            ExpenseReceipt.user_id == user.id,
            ExpenseReceipt.register_number == link.register_number,
            ExpenseReceipt.fiscal_sign == link.fiscal_sign,
        )
    ).one_or_none()


def same_receipt(
    session: Session, user: User, parsed: ParsedReceipt, *, unnumbered: bool = False
) -> bool:
    """A receipt without its fiscal numbers is known by its day, minute and sum. With
    `unnumbered` only such ones are looked through."""
    row = ExpenseReceipt
    query = select(row.id).where(
        row.user_id == user.id,
        row.date == parsed.date,
        row.total_minor == parsed.total_minor,
        row.currency == parsed.currency,
    )
    if parsed.time is not None:
        query = query.where(or_(row.time == parsed.time, row.time.is_(None)))
    if unnumbered:
        query = query.where(row.fiscal_sign.is_(None))
    return session.scalars(query.limit(1)).first() is not None


def key_of_seller(seller: str, seller_bin: str | None) -> str:
    """The tax number names a shop better than its printed name."""
    return f"bin:{seller_bin}" if seller_bin else shop_key(seller)


def _purchase(
    session: Session, user: User, parsed: ParsedReceipt, amount: int
) -> ExpenseTransaction | None:
    """The row of a statement with the same sum, on the day of the receipt or near it,
    that has no receipt yet. Cash has no row."""
    if parsed.cash:
        return None
    row = ExpenseTransaction
    taken = select(ExpenseReceipt.transaction_id).where(ExpenseReceipt.user_id == user.id)
    found = session.scalars(
        select(row).where(
            row.user_id == user.id,
            row.amount_minor == amount,
            row.currency == parsed.currency,
            row.kind.in_([ExpenseKind.EXPENSE, ExpenseKind.REFUND]),
            row.source != ExpenseSource.RECEIPT,
            row.date >= parsed.date - NEAR,
            row.date <= parsed.date + NEAR,
            row.id.not_in(taken),
        )
    ).all()
    return min(found, key=lambda one: (abs(one.date - parsed.date), one.date), default=None)


def add_receipt(
    session: Session,
    user: User,
    link: ReceiptLink | None,
    parsed: ParsedReceipt,
    *,
    category_id: uuid.UUID | None = None,
    again: bool = False,
) -> ExpenseReceipt:
    """`link` is null for a receipt an assistant has read. `category_id` answers the
    question about a new shop, `again` adds a receipt that looks like one already here."""
    if link is not None and find_receipt(session, user, link) is not None:
        raise ReceiptExistsError
    if not again and same_receipt(session, user, parsed, unnumbered=link is not None):
        raise ReceiptExistsError
    open_section(session, user, Section.EXPENSES)
    categories = codes_of(ensure_categories(session, user))
    amount = parsed.total_minor if parsed.refund else -parsed.total_minor
    transaction = _purchase(session, user, parsed, amount)
    name = cut(parsed.seller, 200) or (link.register_number if link else "?")
    key = key_of_seller(name, parsed.seller_bin)
    rules = rules_of(session, user)
    if transaction is None:
        transaction = ExpenseTransaction(
            user_id=user.id,
            date=parsed.date,
            amount_minor=amount,
            currency=parsed.currency,
            kind=ExpenseKind.REFUND if parsed.refund else ExpenseKind.EXPENSE,
            source=ExpenseSource.RECEIPT,
            name=name,
            key=key,
            review=ExpenseReview.MERCHANT,
            cash=parsed.cash,
        )
        session.add(transaction)
        if rule := rules.get(key):
            settle(transaction, rule)
        session.flush()
    elif not transaction.name:
        # Written down by hand without a place: now it is known.
        transaction.name = name
    if category_id and key not in rules and transaction.review is ExpenseReview.MERCHANT:
        assert transaction.key is not None
        answer(
            session,
            user,
            key=transaction.key,
            kind=ExpenseKind.EXPENSE,
            category_id=category_id,
            name=None,
            remember=True,
        )
        rules = rules_of(session, user)
    if transaction.key == key:
        pass  # One name for the shop everywhere: nothing more to learn.
    elif transaction.category_id is not None and key not in rules:
        learn(session, user, key, ExpenseReview.MERCHANT, transaction)
    elif transaction.review is not None and (rule := rules.get(key)):
        # The shop is known from its receipts: the statement's name for it is now too.
        settle(transaction, rule)
        if transaction.key and transaction.key not in rules:
            learn(session, user, transaction.key, ExpenseReview.MERCHANT, transaction)
    receipt = ExpenseReceipt(
        user_id=user.id,
        transaction_id=transaction.id,
        register_number=link.register_number if link else None,
        fiscal_sign=link.fiscal_sign if link else None,
        seller=cut(parsed.seller, 200),
        seller_bin=parsed.seller_bin,
        address=parsed.address,
        date=parsed.date,
        time=parsed.time,
        total_minor=parsed.total_minor,
        currency=parsed.currency,
    )
    session.add(receipt)
    session.flush()
    for position, item in enumerate(parsed.items):
        product = product_of(session, user, item, categories)
        session.add(
            ExpenseReceiptItem(
                user_id=user.id,
                receipt_id=receipt.id,
                product_id=product.id,
                position=position,
                name=item.name,
                quantity=item.quantity,
                total_minor=item.total_minor,
            )
        )
    session.flush()
    # The section Storage takes in what was bought.
    receipt_added(session, user, receipt)
    return receipt


def delete_receipt(session: Session, user: User, receipt: ExpenseReceipt) -> None:
    """The purchase stays when a statement has it; otherwise it goes with its receipt."""
    transaction = session.scalars(
        select(ExpenseTransaction).where(
            ExpenseTransaction.user_id == user.id, ExpenseTransaction.id == receipt.transaction_id
        )
    ).one()
    session.delete(receipt)
    session.flush()
    if transaction.source is ExpenseSource.RECEIPT:
        session.delete(transaction)
        session.flush()
