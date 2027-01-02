"""Every tool an assistant can have, in one order every time. The names of Expenses have no
word of their section: they were the first, and assistants know them."""

from typing import TYPE_CHECKING

from app.services.assistants.catalog.deleting import DELETING
from app.services.assistants.catalog.errands import ERRANDS
from app.services.assistants.catalog.expenses import EXPENSES
from app.services.assistants.catalog.friends import FRIENDS
from app.services.assistants.catalog.health import HEALTH
from app.services.assistants.catalog.plan import PLAN
from app.services.assistants.catalog.profile import MEMBER
from app.services.assistants.catalog.storage import STORAGE
from app.services.assistants.catalog.watchlists import WATCHLISTS
from app.services.assistants.catalog.workouts import WORKOUTS
from app.services.assistants.guide import SECTIONS, full_guide
from app.services.assistants.tool import Arguments, Result, Tool, takes
from app.services.local_dates import user_today

if TYPE_CHECKING:
    from app.services.assistants.tools import Call


async def _guide(call: "Call", arguments: Arguments) -> Result:
    section = arguments.get("section")
    if section is not None and section not in SECTIONS:
        return Result(422, {"error": {"code": "validation_error"}, "wrong": "section"})
    guide = full_guide(call.caller.user.locale, call.open, section)
    today = user_today(call.caller.user)
    return Result(
        200, {"guide": guide, "today": today.isoformat(), "weekday": today.strftime("%A")}
    )


TOOLS: tuple[Tool, ...] = (
    Tool(
        "read_guide",
        "How to work with LifeBase. Read the guide of a section once before you add or change "
        "anything there; without `section` it says what every section is for and which are on.",
        reads=True,
        schema=takes(section={"type": "string", "enum": list(SECTIONS)}),
        run=_guide,
    ),
    *EXPENSES,
    *PLAN,
    *ERRANDS,
    *FRIENDS,
    *STORAGE,
    *WORKOUTS,
    *HEALTH,
    *WATCHLISTS,
    *MEMBER,
    DELETING,
)
