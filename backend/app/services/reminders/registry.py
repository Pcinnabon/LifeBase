"""Every kind of reminder. A section adds its `REMINDERS` here."""

from app.services import body_weight_reminders, watchlist_reminders
from app.services.errands import reminders as errand_reminders
from app.services.expenses import reminders as expense_reminders
from app.services.reminders.kinds import ReminderKind
from app.services.storage import reminders as storage_reminders

ALL_KINDS: tuple[ReminderKind, ...] = (
    *watchlist_reminders.REMINDERS,
    *body_weight_reminders.REMINDERS,
    *expense_reminders.REMINDERS,
    *storage_reminders.REMINDERS,
    *errand_reminders.REMINDERS,
)


def all_kinds() -> tuple[ReminderKind, ...]:
    return ALL_KINDS
