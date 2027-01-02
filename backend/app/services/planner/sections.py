"""The links of the sections: workouts and watchlists here, what Storage, Expenses and
Health want done in section_items.py, errands in errands.py."""

import uuid
from datetime import date

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.models import Section, Title, TitleKind, TitleStatus, TmdbMediaType, User
from app.models.planner import (
    PLAN_TITLE_MAX_LENGTH,
    PlanCompletion,
    PlanItem,
    PlanKind,
    PlanPlace,
    PlanSource,
    PlanStatus,
    PlanWindow,
)
from app.schemas.workouts import CalendarEntry, CalendarStatus
from app.services.local_dates import user_today
from app.services.planner.clock import local, moment
from app.services.planner.contract import (
    CHAIN,
    Entry,
    NotOwnerError,
    SectionLink,
    finish,
    publish,
)
from app.services.planner.errands import ERRANDS
from app.services.planner.section_items import sync_section_items
from app.services.program_plan import minutes, slot
from app.services.programs import active_programs, document_of, load_documents
from app.services.titles import get_title_for_member, shown_title, update_title
from app.services.workouts import calendar

# Not what a chain of the member put under the section.
OF_SECTION = ~PlanItem.source_ref.startswith(CHAIN)

WORKOUT_ENDED = frozenset({CalendarStatus.DONE, CalendarStatus.PARTIAL})
WORKOUT_SKIPPED = frozenset({CalendarStatus.SKIPPED_UNABLE, CalendarStatus.SKIPPED_UNWILLING})


class WorkoutsLink(SectionLink):
    """Every scheduled workout is an item of its day. The program plans the days, the
    member chooses the hour here, and the next workout of the program takes the same one.
    Done only in Workouts: a tick here would log no sets."""

    def sync(self, session: Session, user: User, first: date, last: date) -> None:
        today = user_today(user)
        entries = calendar(session, user, first, last, today)
        planned = {
            self.ref(entry): entry for entry in entries if entry.status is CalendarStatus.PLANNED
        }
        self._publish(session, user, planned)
        for entry in entries:
            if entry.status in WORKOUT_ENDED:
                finish(session, user, PlanSource.WORKOUTS, self.ref(entry))
        skipped = {self.ref(entry) for entry in entries if entry.status in WORKOUT_SKIPPED}
        logged = {self.ref(entry) for entry in entries} - planned.keys()
        for item in session.scalars(
            select(PlanItem).where(
                PlanItem.user_id == user.id,
                PlanItem.source_section == PlanSource.WORKOUTS,
                OF_SECTION,
                PlanItem.status == PlanStatus.PLANNED,
                PlanItem.day >= max(first, today),
                PlanItem.day <= last,
            )
        ):
            if item.source_ref in skipped:
                item.status = PlanStatus.SKIPPED
            elif item.source_ref not in planned and item.source_ref not in logged:
                # The program changed its days or went to the archive.
                session.delete(item)
        session.flush()

    @staticmethod
    def ref(entry: CalendarEntry) -> str:
        return f"{entry.program_id}:{entry.day}"

    def _publish(self, session: Session, user: User, entries: dict[str, CalendarEntry]) -> None:
        if not entries:
            return
        programs = {program.id: program for program in active_programs(session, user)}
        load_documents(session, list(programs.values()))
        for ref, entry in entries.items():
            document = document_of(programs[entry.program_id].current)
            index = next(
                (i for i, one in enumerate(document.workouts) if one.name == entry.workout_name), 0
            )
            _, variant = slot(document, index)
            hour = self._usual_hour(session, user, entry.program_id, entry.day)
            name = entry.workout_name or ""
            publish(
                session,
                user,
                PlanSource.WORKOUTS,
                ref,
                Entry(
                    title=entry.program_name,
                    # A program of one workout often gives it its own name.
                    note="" if name == entry.program_name else name,
                    kind=PlanKind.ROUTINE,
                    day=entry.day,
                    start_at=None if hour is None else moment(user, entry.day, hour),
                    duration_min=minutes(document.workouts[index].variants[variant].stages),
                    fixed_day=True,
                    completion=PlanCompletion.SECTION,
                    link="/workouts",
                ),
            )

    @staticmethod
    def _usual_hour(session: Session, user: User, program_id: uuid.UUID, day: date) -> int | None:
        """The hour the member last chose for this program."""
        at = session.scalar(
            select(PlanItem.start_at)
            .where(
                PlanItem.user_id == user.id,
                PlanItem.source_section == PlanSource.WORKOUTS,
                PlanItem.source_ref.startswith(f"{program_id}:"),
                PlanItem.placed,
                PlanItem.start_at.is_not(None),
                PlanItem.day < day,
            )
            .order_by(PlanItem.day.desc())
            .limit(1)
        )
        return None if at is None else local(user, at)[1]


# A movie takes about two hours, an episode less.
MOVIE_MINUTES = 120
EPISODE_MINUTES = 45


def is_episodic(title: Title) -> bool:
    return title.kind in {TitleKind.SERIES, TitleKind.ANIMATED_SERIES} or (
        title.kind is TitleKind.ANIME and title.tmdb_type is not TmdbMediaType.MOVIE
    )


class WatchlistLink(SectionLink):
    """A title the member put into the plan. Watching a movie marks it watched in its
    list; an evening with a series changes nothing there, since one episode is not all."""

    def add(
        self, session: Session, user: User, title: Title, day: date, at: int | None
    ) -> PlanItem:
        return publish(
            session,
            user,
            PlanSource.WATCHLIST,
            # A series may be planned again on another day.
            f"{title.id}:{day}" if is_episodic(title) else str(title.id),
            Entry(
                title=shown_title(title, user.locale),
                kind=PlanKind.EVENT,
                day=day,
                start_at=None if at is None else moment(user, day, at),
                duration_min=EPISODE_MINUTES if is_episodic(title) else MOVIE_MINUTES,
                window=PlanWindow.EVENING,
                place=PlanPlace.HOME,
                link=f"/watchlist/{title.watchlist_id}/titles/{title.id}",
            ),
        )

    @staticmethod
    def _title(session: Session, user: User, item: PlanItem) -> Title | None:
        title_id = uuid.UUID(item.source_ref.split(":")[0])
        return get_title_for_member(session, title_id, user.id)

    def sync(self, session: Session, user: User, first: date, last: date) -> None:
        for item in session.scalars(
            select(PlanItem).where(
                PlanItem.user_id == user.id,
                PlanItem.source_section == PlanSource.WATCHLIST,
                OF_SECTION,
                or_(PlanItem.status == PlanStatus.PLANNED, PlanItem.day.between(first, last)),
            )
        ).all():
            title = self.rename(session, item)
            if title is None:
                continue
            if title.status is TitleStatus.DONE and not is_episodic(title):
                finish(session, user, PlanSource.WATCHLIST, item.source_ref)
        session.flush()

    def rename(self, session: Session, item: PlanItem) -> Title | None:
        """The name of the title as it is now. Without the title, or without its watchlist,
        the item goes: the name is TMDB's and must not outlive it."""
        title = self._title(session, item.owner, item)
        if title is None:
            session.delete(item)
        elif item.title != (name := shown_title(title, item.owner.locale)[:PLAN_TITLE_MAX_LENGTH]):
            item.title = name
        return title

    def on_done(self, session: Session, user: User, item: PlanItem) -> None:
        self._mark(session, user, item, TitleStatus.DONE)

    def on_undone(self, session: Session, user: User, item: PlanItem) -> None:
        if user.id != item.user_id and self._marked_in_list(session, item):
            # A friend outside the watchlist takes back only their own mark.
            raise NotOwnerError
        self._mark(session, user, item, TitleStatus.WANT)

    def _marked_in_list(self, session: Session, item: PlanItem) -> bool:
        """Watched by the word of its watchlist: the mark there is older than the one here."""
        title = self._title(session, item.owner, item)
        if title is None or is_episodic(title) or title.status is not TitleStatus.DONE:
            return False
        changed, here = title.status_changed_at, item.done_at
        return changed is None or (here is not None and changed < here)

    def _mark(self, session: Session, user: User, item: PlanItem, status: TitleStatus) -> None:
        # Of the owner's list, whoever has watched it.
        user = item.owner
        title = self._title(session, user, item)
        if title is None or is_episodic(title) or title.status is status:
            return
        changes: dict[str, object] = {"status": status}
        if status is not TitleStatus.DONE:
            changes["watched_on"] = None
        update_title(session, title, changes, None, today=user_today(user))


WATCHLIST = WatchlistLink()
LINKS: dict[PlanSource, SectionLink] = {
    PlanSource.WORKOUTS: WorkoutsLink(),
    PlanSource.WATCHLIST: WATCHLIST,
    PlanSource.PERSONAL: ERRANDS,
}
PLAIN = SectionLink()


def link_of(item: PlanItem) -> SectionLink:
    return PLAIN if item.source_ref.startswith(CHAIN) else LINKS.get(item.source_section, PLAIN)


def sync_sections(session: Session, user: User, first: date, last: date) -> None:
    """Bring the days in line with the sections. Workouts stand in the plan only while
    their section is on; a title is there because the member put it there."""
    LINKS[PlanSource.WATCHLIST].sync(session, user, first, last)
    sync_section_items(session, user, first, last)
    ERRANDS.sync(session, user, first, last)
    if Section.WORKOUTS in user.enabled_sections:
        LINKS[PlanSource.WORKOUTS].sync(session, user, first, last)
        return
    session.execute(
        delete(PlanItem).where(
            PlanItem.user_id == user.id,
            PlanItem.source_section == PlanSource.WORKOUTS,
            OF_SECTION,
            PlanItem.status == PlanStatus.PLANNED,
            PlanItem.day >= max(first, user_today(user)),
            PlanItem.day <= last,
        )
    )
