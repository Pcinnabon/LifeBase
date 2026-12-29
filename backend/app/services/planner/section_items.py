"""What Storage, Expenses and Health want done, as items of the plan. Their items are read
off the sections every time the plan is, like the workouts: neither section knows about
the plan, and nothing has to be kept in step by a job."""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Household, MovementReason, Section, StockMovement, User
from app.models.common import utc_now
from app.models.planner import (
    PlanCompletion,
    PlanItem,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanStatus,
    PlanWindow,
)
from app.models.storage import Recipe
from app.services.body_weight_reminders import last_weight_on
from app.services.expenses.reminders import last_statement_on
from app.services.household import household_of
from app.services.local_dates import user_today
from app.services.planner.clock import day_bounds
from app.services.planner.contract import Entry, SectionLink, finish, publish
from app.services.planner.preferences import start_chains, title_of
from app.services.reminders.service import open_reminders
from app.services.storage import meals, shopping
from app.services.storage.orders import OrderState, list_orders

# How long cooking takes when the recipe does not say.
COOKING_MINUTES = 45
SHOPPING_MINUTES = 60
PICK_UP_MINUTES = 30
MAX_ORDERS_SHOWN = 20
# As many things to buy as the note of the trip names.
MAX_NAMES = 4


def planned_items(
    session: Session, user: User, section: PlanSource, prefix: str
) -> dict[str, PlanItem]:
    """What of one sort is still ahead, by its name in the section."""
    return {
        item.source_ref: item
        for item in session.scalars(
            select(PlanItem).where(
                PlanItem.user_id == user.id,
                PlanItem.source_section == section,
                PlanItem.source_ref.startswith(prefix),
                PlanItem.status == PlanStatus.PLANNED,
            )
        )
    }


def _clear(session: Session, user: User, section: PlanSource, prefixes: tuple[str, ...]) -> None:
    for prefix in prefixes:
        for item in planned_items(session, user, section, prefix).values():
            session.delete(item)


class StorageLink(SectionLink):
    """The dishes of the menu, one trip to the shop while something is to buy, and orders
    that wait to be picked up."""

    prefixes = ("meal:", "shopping:", "order:")

    def sync(self, session: Session, user: User, first: date, last: date) -> None:
        household = household_of(session, user)
        if household is None:
            # The member has left it.
            _clear(session, user, PlanSource.STORAGE, self.prefixes)
            return
        today = user_today(user)
        self._meals(session, user, household, max(first, today), last)
        self._shopping(session, user, household, today)
        self._orders(session, user, household)
        session.flush()

    @staticmethod
    def _meals(session: Session, user: User, household: Household, first: date, last: date) -> None:
        """Marked in the section: "cooked" also takes the food out and asks what is left."""
        ahead = {
            ref: item
            for ref, item in planned_items(session, user, PlanSource.STORAGE, "meal:").items()
            if item.day is not None and first <= item.day <= last
        }
        for meal in meals.list_meals(session, household, first, last):
            # The day is a part of the name: a dish moved in the menu is another item.
            ref = f"meal:{meal.id}:{meal.date}"
            ahead.pop(ref, None)
            if meal.cooked_at is not None:
                finish(session, user, PlanSource.STORAGE, ref, meal.cooked_at)
                continue
            recipe = session.get_one(Recipe, meal.recipe_id)
            publish(
                session,
                user,
                PlanSource.STORAGE,
                ref,
                Entry(
                    title=title_of(user, "cook", name=recipe.name),
                    day=meal.date,
                    duration_min=recipe.minutes or COOKING_MINUTES,
                    window=PlanWindow.EVENING,
                    place=PlanPlace.HOME,
                    fixed_day=True,
                    completion=PlanCompletion.SECTION,
                    link="/storage/menu",
                ),
            )
        for item in ahead.values():
            session.delete(item)

    @staticmethod
    def _shopping(session: Session, user: User, household: Household, today: date) -> None:
        ahead = planned_items(session, user, PlanSource.STORAGE, "shopping:")
        listed = shopping.list_shopping(session, household, today)
        lines = [line for line in listed if not line.checked]
        if listed and not lines:
            # Everything is in the cart: the trip goes on until it is put away.
            return
        if not lines:
            bought = _has_bought(session, user, household, today)
            for ref, item in ahead.items():
                if bought:
                    finish(session, user, PlanSource.STORAGE, ref)
                    # Whoever went shopping has the receipts.
                    start_chains(session, user, item)
                else:
                    session.delete(item)
            return
        # One trip at a time: the one in the plan stays where the member put it.
        ref = next(iter(ahead), f"shopping:{today}")
        need_by = min((line.need_by for line in lines if line.need_by), default=None)
        names = [line.name for line in lines[:MAX_NAMES]]
        more = len(lines) - len(names)
        publish(
            session,
            user,
            PlanSource.STORAGE,
            ref,
            Entry(
                title=title_of(user, "shop"),
                note=", ".join(names) + (f" +{more}" if more else ""),
                kind=PlanKind.EVENT,
                # Some day, until a dish of today needs it.
                day=today if need_by is not None and need_by <= today else None,
                due_day=need_by,
                duration_min=SHOPPING_MINUTES,
                place=PlanPlace.CITY,
                link="/storage/shopping",
            ),
        )

    @staticmethod
    def _orders(session: Session, user: User, household: Household) -> None:
        ahead = planned_items(session, user, PlanSource.STORAGE, "order:")
        ready, _ = list_orders(session, household, OrderState.READY, MAX_ORDERS_SHOWN, 0)
        for order in ready:
            ref = f"order:{order.id}"
            ahead.pop(ref, None)
            publish(
                session,
                user,
                PlanSource.STORAGE,
                ref,
                Entry(
                    title=title_of(user, "pick_up", name=order.name),
                    duration_min=PICK_UP_MINUTES,
                    place=PlanPlace.CITY,
                    completion=PlanCompletion.SECTION,
                    link="/storage/orders",
                ),
            )
        received, _ = list_orders(session, household, OrderState.RECEIVED, MAX_ORDERS_SHOWN, 0)
        done = {f"order:{order.id}" for order in received}
        for ref, item in ahead.items():
            if ref in done:
                finish(session, user, PlanSource.STORAGE, ref)
            else:
                session.delete(item)


def _has_bought(session: Session, user: User, household: Household, today: date) -> bool:
    opens, _ = day_bounds(user, today, today)
    first = (
        select(StockMovement.id)
        .where(
            StockMovement.household_id == household.id,
            StockMovement.reason == MovementReason.SHOPPING,
            StockMovement.created_at >= opens,
        )
        .limit(1)
    )
    return session.scalar(first) is not None


@dataclass(frozen=True)
class Regular:
    """Something a section reminds of that is a thing to do, with its day."""

    kind: str
    entry: Entry
    title: str
    last: Callable[[Session, User], date | None]


class RegularLink(SectionLink):
    """What a section wants done regularly. The reminder decides when, so its settings, its
    "later" and its switch hold here too."""

    def __init__(self, source: PlanSource, regular: Regular) -> None:
        self.source, self.regular = source, regular
        # The same words name the reminder: Today does not show one thing twice.
        self.prefixes = (f"{regular.kind}:",)

    def sync(self, session: Session, user: User, first: date, last: date) -> None:
        kind = self.regular.kind
        today = user_today(user)
        ahead = planned_items(session, user, self.source, f"{kind}:")
        for reminder in open_reminders(session, user, today):
            if reminder.kind.id != kind:
                continue
            ref = f"{kind}:{reminder.due_on or today}"
            entry = replace(self.regular.entry, title=title_of(user, self.regular.title), day=today)
            ahead.pop(ref, None)
            publish(session, user, self.source, ref, entry)
        if ahead:
            done = self.regular.last(session, user) == today
            for ref, item in ahead.items():
                if done:
                    finish(session, user, self.source, ref, utc_now())
                else:
                    session.delete(item)
        session.flush()


SECTION_LINKS: dict[Section, tuple[PlanSource, StorageLink | RegularLink]] = {
    Section.STORAGE: (PlanSource.STORAGE, StorageLink()),
    Section.EXPENSES: (
        PlanSource.EXPENSES,
        RegularLink(
            PlanSource.EXPENSES,
            Regular(
                kind="expenses.statement",
                title="statement",
                entry=Entry(
                    title="",
                    duration_min=10,
                    completion=PlanCompletion.SECTION,
                    link="/expenses/upload",
                ),
                last=last_statement_on,
            ),
        ),
    ),
    Section.HEALTH: (
        PlanSource.HEALTH,
        RegularLink(
            PlanSource.HEALTH,
            Regular(
                kind="health.weight",
                title="weight",
                entry=Entry(
                    title="",
                    duration_min=5,
                    window=PlanWindow.MORNING,
                    place=PlanPlace.HOME,
                    completion=PlanCompletion.SECTION,
                    link="/health",
                ),
                last=last_weight_on,
            ),
        ),
    ),
}


def sync_section_items(session: Session, user: User, first: date, last: date) -> None:
    """Bring in what the sections want done. A section that is off wants nothing."""
    for section, (source, link) in SECTION_LINKS.items():
        if section in user.enabled_sections:
            link.sync(session, user, first, last)
            continue
        _clear(session, user, source, link.prefixes)
    session.flush()
