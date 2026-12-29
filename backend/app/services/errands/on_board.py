"""What the task manager asks of this section when its entry was touched in the plan."""

from datetime import date, datetime

from sqlalchemy.orm import Session

from app.models import ErrandStatus, Section, User
from app.services.errands import errands
from app.services.errands.plan import id_of
from app.services.plan_contract import register_section


class ErrandsOnBoard:
    def on_done(self, session: Session, user: User, ref: str) -> None:
        errands.close(session, user, id_of(ref), ErrandStatus.DONE)

    def on_skip(self, session: Session, user: User, ref: str) -> None:
        errands.close(session, user, id_of(ref), ErrandStatus.SKIPPED)

    def on_move(
        self, session: Session, user: User, ref: str, on_date: date, start_at: datetime | None
    ) -> None:
        errands.move_to(session, user, id_of(ref), on_date, start_at)


register_section(Section.PERSONAL, ErrandsOnBoard())
