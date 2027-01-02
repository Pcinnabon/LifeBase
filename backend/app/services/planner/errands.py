"""Errands in the plan. The record is the errand (services/errands/): its name, note, day,
hour, importance and whose it is live there, and the plan writes them there first. Of its
own the plan keeps how long it takes, the part of the day, the place, and where an errand
"by Saturday" stands before Saturday. Functions do not commit."""

import uuid
from datetime import date
from typing import Any

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Errand, ErrandImportance, ErrandStatus, ErrandStep, Section, User
from app.models.planner import (
    PlanAuthor,
    PlanHandover,
    PlanImportance,
    PlanItem,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanStatus,
    PlanWindow,
)
from app.schemas.errands import ErrandCreate, ErrandUpdate
from app.services.errands import errands, repeats
from app.services.errands.access import can_be_given_to, visible
from app.services.local_dates import user_today
from app.services.planner.clock import clock_text, local
from app.services.planner.contract import SectionLink

PREFIX = "errand:"
STATUS = {
    ErrandStatus.OPEN: PlanStatus.PLANNED,
    ErrandStatus.DONE: PlanStatus.DONE,
    ErrandStatus.SKIPPED: PlanStatus.SKIPPED,
    ErrandStatus.MISSED: PlanStatus.SKIPPED,
}
# An errand of a series stands in the plan the way the one before it did.
KEPT = ("kind", "duration_min", "window", "place")


def ref_of(errand_id: uuid.UUID) -> str:
    """The same words name the reminder of the errand."""
    return f"{PREFIX}{errand_id}"


def errand_id_of(item: PlanItem) -> uuid.UUID:
    return uuid.UUID(item.source_ref.removeprefix(PREFIX))


class ErrandsLink(SectionLink):
    """Whoever reads the plan brings in what they own and what friends gave them. An errand
    has one item, its owner's; the friend who does it sees that same item."""

    def sync(self, session: Session, user: User, first: date, last: date) -> None:
        repeats.roll(session, user)
        on = Section.PERSONAL in user.enabled_sections
        ours = [
            PlanItem.source_section == PlanSource.PERSONAL,
            or_(PlanItem.user_id == user.id, PlanItem.assignee_id == user.id),
        ]
        # What the plan knows of already: an errand may have been closed, deleted or taken back
        # since. Of the past only the days that are read.
        known = session.scalars(
            select(PlanItem).where(
                *ours,
                or_(PlanItem.status == PlanStatus.PLANNED, PlanItem.day.between(first, last)),
            )
        ).all()
        found = {
            errand.id: errand
            for errand in session.scalars(
                select(Errand).where(
                    or_(
                        visible(user) & (Errand.status == ErrandStatus.OPEN),
                        Errand.id.in_([errand_id_of(item) for item in known]),
                    )
                )
            )
        }
        items = {item.source_ref: item for item in known}
        for item in session.scalars(
            select(PlanItem).where(
                PlanItem.source_section == PlanSource.PERSONAL,
                PlanItem.source_ref.in_([ref_of(one) for one in found]),
            )
        ):
            items[item.source_ref] = item
        ticks = self._ticks(session, list(found))
        moved = []
        for errand in found.values():
            item_of = items.pop(ref_of(errand.id), None)
            own = errand.owner_user_id == user.id and errand.assignee_user_id is None
            if on or not own:
                before = None if item_of is None else item_of.assignee_id
                shown = self._bring(session, errand, item_of, ticks)
                if shown.assignee_id != before:
                    moved.append(shown)
            elif item_of is not None and item_of.status is PlanStatus.PLANNED:
                session.delete(item_of)
        for item in items.values():
            session.delete(item)
        # All at once: a member may have a thousand errands.
        session.flush()
        for item in moved:
            session.expire(item, ["assignee"])

    @staticmethod
    def _ticks(session: Session, ids: list[uuid.UUID]) -> dict[uuid.UUID, tuple[int, int]]:
        """How much of their checklists is ticked, and how long they are."""
        rows = session.execute(
            select(
                ErrandStep.errand_id,
                func.sum(case((ErrandStep.done, 1), else_=0)),
                func.count(),
            )
            .where(ErrandStep.errand_id.in_(ids))
            .group_by(ErrandStep.errand_id)
        )
        return {errand_id: (done, total) for errand_id, done, total in rows}

    # ---- The errand as an item ----

    def refresh(self, session: Session, item: PlanItem) -> bool:
        """Bring one item in line before it is read or changed. False: its errand is gone."""
        errand = session.get(Errand, errand_id_of(item))
        if errand is None:
            return False
        self.show(session, errand, item)
        return True

    def show(self, session: Session, errand: Errand, item: PlanItem | None) -> PlanItem:
        """Bring the item in line with its errand; without one, make it."""
        before = None if item is None else item.assignee_id
        item = self._bring(session, errand, item, self._ticks(session, [errand.id]))
        session.flush()
        if item.assignee_id != before:
            session.expire(item, ["assignee"])
        return item

    def _bring(
        self,
        session: Session,
        errand: Errand,
        item: PlanItem | None,
        ticks: dict[uuid.UUID, tuple[int, int]],
    ) -> PlanItem:
        if item is None:
            item = self._new(session, errand)
        elif item.status is PlanStatus.REMOVED:
            return item
        owner = session.get_one(User, errand.owner_user_id)
        day, start_at, due_day, due_at = errand.on_date, errand.at, None, None
        if errand.deadline and errand.on_date is not None:
            due_day, due_at = errand.on_date, errand.at
            if item.placed and item.day is not None:
                day, start_at = item.day, item.start_at
            else:
                # It waits among the ones without a day until its last one comes.
                day, start_at = due_day if due_day <= user_today(owner) else None, None
        person, handover = errand.assignee_user_id, None
        if (
            person is not None
            and item.assignee_id is None
            and errand.status is not ErrandStatus.OPEN
            and not can_be_given_to(session, errand.owner_user_id, person)
        ):
            # They have parted: the errand remembers who did it, the plan shows it to nobody.
            person = None
        if person is not None:
            handover = PlanHandover.TAKEN if errand.accepted else PlanHandover.GIVEN
        elif errand.declined_by is not None:
            person, handover = errand.declined_by, PlanHandover.DECLINED
        ticked, total = ticks.get(errand.id, (0, 0))
        values: dict[str, Any] = {
            "title": errand.title,
            "note": errand.notes,
            "importance": PlanImportance(errand.importance.value),
            "day": day,
            "start_at": start_at,
            "due_day": due_day,
            "due_at": due_at,
            "checklist_done": ticked,
            "checklist_total": total,
            "status": STATUS[errand.status],
            "done_at": errand.closed_at if errand.status is ErrandStatus.DONE else None,
            "assignee_id": person,
            "handover": handover,
        }
        ordinary = PlanKind.TASK if errand.series_id is None else PlanKind.ROUTINE
        if errand.busy:
            values["kind"] = PlanKind.WORK
        elif item.kind in (PlanKind.WORK, PlanKind.TASK):
            values["kind"] = ordinary
        if errand.duration_min is not None:
            values["duration_min"] = errand.duration_min
        if handover is not PlanHandover.DECLINED:
            values["handover_note"] = ""
        for name, value in values.items():
            # Only real changes: `updated_at` is what clients sync by.
            if getattr(item, name) != value:
                setattr(item, name, value)
        session.add(item)
        return item

    @staticmethod
    def _new(session: Session, errand: Errand) -> PlanItem:
        item = PlanItem(
            user_id=errand.owner_user_id,
            source_section=PlanSource.PERSONAL,
            source_ref=ref_of(errand.id),
            title=errand.title,
            link=f"/personal/errands/{errand.id}",
            created_by=PlanAuthor.SECTION,
            kind=PlanKind.TASK,
            duration_min=30,
            window=PlanWindow.ANY,
            place=PlanPlace.ANY,
            placed=False,
        )
        item.steps = []
        if errand.series_id is not None:
            before = session.scalars(
                select(Errand.id)
                .where(Errand.series_id == errand.series_id, Errand.id != errand.id)
                .order_by(Errand.occurs_on.desc())
                .limit(5)
            ).all()
            last = session.scalars(
                select(PlanItem)
                .where(
                    PlanItem.user_id == errand.owner_user_id,
                    PlanItem.source_section == PlanSource.PERSONAL,
                    PlanItem.source_ref.in_([ref_of(one) for one in before]),
                )
                .order_by(PlanItem.created_at.desc(), PlanItem.id)
                .limit(1)
            ).one_or_none()
            for name in KEPT if last is not None else ():
                setattr(item, name, getattr(last, name))
        return item

    def add(
        self,
        session: Session,
        user: User,
        values: dict[str, Any],
        *,
        day: date | None,
        start: int | None = None,
        person_id: uuid.UUID | None = None,
        author: PlanAuthor = PlanAuthor.MEMBER,
        errand_id: uuid.UUID | None = None,
    ) -> PlanItem:
        """An errand written down in the plan. The section turns on with the first one."""
        due_day = values.pop("due_day", None)
        clock = None if day is None or start is None else clock_text(start)
        errand = errands.create(
            session,
            user,
            ErrandCreate(
                id=errand_id,
                title=values.pop("title"),
                notes=values.pop("note", ""),
                importance=ErrandImportance(values.pop("importance", PlanImportance.NORMAL).value),
                date=due_day or day,
                time=None if due_day else clock,
                deadline=due_day is not None,
                person_id=person_id,
            ),
            max_open=get_settings().max_open_errands,
        )
        item = self._new(session, errand)
        item.created_by = author
        for name, value in values.items():
            setattr(item, name, value)
        if item.kind is PlanKind.WORK:
            errands.set_length(session, user, errand.id, item.duration_min, busy=True)
        if due_day is not None and day is not None:
            item.placed = True
            item.day = day
            item.start_at = repeats.moment(user, day, clock)
        return self.show(session, errand, item)

    # ---- What the member does in the plan ----

    @staticmethod
    def _errand(session: Session, item: PlanItem) -> Errand:
        return session.get_one(Errand, errand_id_of(item))

    def on_change(
        self, session: Session, user: User, item: PlanItem, changes: dict[str, Any]
    ) -> None:
        errand = self._errand(session, item)
        names = {"title": "title", "note": "notes"}
        sent = {names[name]: value for name, value in changes.items() if name in names}
        if "importance" in changes:
            sent["importance"] = ErrandImportance(changes["importance"].value)
        due_day = errand.on_date if errand.deadline else None
        if "due_day" in changes and changes["due_day"] != due_day:
            due_day = changes["due_day"]
            if due_day is not None:
                # Its day in the plan stays; the errand is "by" the new one.
                item.placed = True
                sent |= {"date": due_day, "deadline": True}
                if not errand.deadline:
                    sent["time"] = None
            else:
                sent |= {"date": item.day, "time": _clock(user, item), "deadline": False}
        if sent:
            errands.update(session, user, errand.id, ErrandUpdate(**sent))
        busy = item.kind is PlanKind.WORK if "kind" in changes else errand.busy
        if errand.duration_min is not None or busy:
            errands.set_length(session, user, errand.id, item.duration_min, busy=busy)
        if changes:
            self.show(session, errand, item)

    def on_move(self, session: Session, user: User, item: PlanItem) -> None:
        errand = self._errand(session, item)
        if not errand.deadline:
            errands.move(session, user, errand.id, item.day, _clock(user, item))
        self.show(session, errand, item)

    def on_give(self, session: Session, user: User, item: PlanItem) -> None:
        errand = self._errand(session, item)
        errands.update(session, user, errand.id, ErrandUpdate(person_id=item.assignee_id))
        self.show(session, errand, item)

    def on_answer(self, session: Session, user: User, item: PlanItem, take: bool) -> None:
        errand = self._errand(session, item)
        if take:
            errands.accept(session, user, errand.id)
        else:
            errands.decline(session, user, errand.id)
        self.show(session, errand, item)

    def on_done(self, session: Session, user: User, item: PlanItem) -> None:
        self._close(session, user, item, ErrandStatus.DONE)

    def on_skip(self, session: Session, user: User, item: PlanItem) -> None:
        self._close(session, user, item, ErrandStatus.SKIPPED)

    def _close(self, session: Session, user: User, item: PlanItem, status: ErrandStatus) -> None:
        errand = self._errand(session, item)
        if errand.assignee_user_id == user.id and not errand.accepted:
            # Whoever does it at once has taken it.
            errands.accept(session, user, errand.id)
        _, following = errands.close(session, user, errand.id, status)
        self.show(session, errand, item)
        if following is not None:
            self.show(session, following, None)

    def on_undone(self, session: Session, user: User, item: PlanItem) -> None:
        errand = self._errand(session, item)
        errands.reopen(session, user, errand.id)
        self.show(session, errand, item)
        # The next one of the series goes away again.
        today = user_today(user)
        self.sync(session, user, today, today)

    on_unskipped = on_undone

    def on_remove(self, session: Session, user: User, item: PlanItem) -> bool:
        """One written in the plan is deleted; one of the section only leaves the plan, and
        so does one of a series: deleting it would end the series."""
        errand = self._errand(session, item)
        if item.created_by is PlanAuthor.SECTION or errand.series_id is not None:
            return False
        errands.remove(session, user, errand.id)
        return True


def _clock(user: User, item: PlanItem) -> str | None:
    return None if item.start_at is None else clock_text(local(user, item.start_at)[1])


ERRANDS = ErrandsLink()
