"""The section Planner: the member's day, put together from the other sections.

A row of `plan_items` is one thing in the plan. It belongs to the section that made it
(`source_section` and `source_ref`): the section keeps the record itself, its repeats and
its history, the plan only puts it at a time, moves it and marks it done
(services/planner/contract.py). Personal: every query filters by the owner or by the
person the item was handed to.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.common import Timestamps, UTCDateTime, UUIDPrimaryKey, str_enum
from app.models.user import User

PLAN_TITLE_MAX_LENGTH = 200
PLAN_NOTE_MAX_LENGTH = 1000
PLAN_REF_MAX_LENGTH = 200
PLAN_LINK_MAX_LENGTH = 300
MINUTES_IN_DAY = 24 * 60


class PlanSource(StrEnum):
    """The section an item belongs to. Some are planned sections of their own and have no
    pages yet: their items come through the same contract."""

    WORKOUTS = "workouts"
    WATCHLIST = "watchlist"
    HEALTH = "health"
    EXPENSES = "expenses"
    STORAGE = "storage"
    ERRANDS = "errands"


class PlanKind(StrEnum):
    # Done some time in the day.
    TASK = "task"
    # Has its hour: a movie at eight, a trip to the shop.
    EVENT = "event"
    # One day of something that repeats; the section keeps the rule.
    ROUTINE = "routine"
    WORK = "work"
    # A moment: takes no time of the day.
    REMINDER = "reminder"


class PlanStatus(StrEnum):
    PLANNED = "planned"
    DONE = "done"
    # "Not this time".
    SKIPPED = "skipped"
    # Taken off the plan; the section's record stays and does not come back here.
    REMOVED = "removed"


class PlanWindow(StrEnum):
    """The part of the day an item without an hour is for."""

    ANY = "any"
    MORNING = "morning"
    DAY = "day"
    EVENING = "evening"


class PlanImportance(StrEnum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"


class PlanPlace(StrEnum):
    ANY = "any"
    HOME = "home"
    CITY = "city"


class PlanAuthor(StrEnum):
    MEMBER = "member"
    SECTION = "section"
    ASSISTANT = "assistant"


class PlanHandover(StrEnum):
    """What the person an item was handed to said about it."""

    # In their plan, no answer yet.
    GIVEN = "given"
    TAKEN = "taken"
    # Back to the owner.
    DECLINED = "declined"


class PlanCompletion(StrEnum):
    """Where an item is marked done."""

    # In the plan.
    PLAN = "plan"
    # Only in its section, which needs more than a tick (the sets of a workout).
    SECTION = "section"


class SuggestionStatus(StrEnum):
    WAITING = "waiting"
    ACCEPTED = "accepted"
    REJECTED = "rejected"


class PlanItem(UUIDPrimaryKey, Timestamps, Base):
    __tablename__ = "plan_items"
    __table_args__ = (
        # Publishing the same record again updates its item.
        UniqueConstraint("user_id", "source_section", "source_ref"),
        # "My day", for items with an hour and without one.
        Index("ix_plan_items_user_id_start_at", "user_id", "start_at"),
        Index("ix_plan_items_user_id_day", "user_id", "day"),
        # "Handed to me".
        Index("ix_plan_items_assignee_id_status", "assignee_id", "status"),
        Index("ix_plan_items_parent_id", "parent_id"),
        CheckConstraint(f"duration_min BETWEEN 1 AND {MINUTES_IN_DAY}", name="plan_duration_range"),
        CheckConstraint("start_at IS NULL OR day IS NOT NULL", name="plan_start_has_day"),
    )

    # The owner: whose section made it.
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    source_section: Mapped[PlanSource] = mapped_column(str_enum(PlanSource, "plan_source"))
    # The section's own name of the record; the plan never looks inside.
    source_ref: Mapped[str] = mapped_column(String(PLAN_REF_MAX_LENGTH))
    kind: Mapped[PlanKind] = mapped_column(str_enum(PlanKind, "plan_kind"))
    title: Mapped[str] = mapped_column(String(PLAN_TITLE_MAX_LENGTH))
    note: Mapped[str] = mapped_column(String(PLAN_NOTE_MAX_LENGTH), default="")
    status: Mapped[PlanStatus] = mapped_column(
        str_enum(PlanStatus, "plan_status"), default=PlanStatus.PLANNED
    )
    # The owner's local date; null for "some day".
    day: Mapped[date | None] = mapped_column(Date)
    # The moment it starts; null while it has only a day.
    start_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # The member (not the section) chose the time: publishing again keeps it.
    placed: Mapped[bool] = mapped_column(Boolean, default=False)
    duration_min: Mapped[int] = mapped_column(Integer, default=30)
    window: Mapped[PlanWindow] = mapped_column(
        str_enum(PlanWindow, "plan_window"), default=PlanWindow.ANY
    )
    importance: Mapped[PlanImportance] = mapped_column(
        str_enum(PlanImportance, "plan_importance"), default=PlanImportance.NORMAL
    )
    place: Mapped[PlanPlace] = mapped_column(
        str_enum(PlanPlace, "plan_place"), default=PlanPlace.ANY
    )
    # The last day it makes sense.
    due_day: Mapped[date | None] = mapped_column(Date)
    # Due this many minutes before the parent starts; moves together with the parent.
    due_before_min: Mapped[int | None] = mapped_column(Integer)
    # Cannot go to another day: the section plans its days (workouts).
    fixed_day: Mapped[bool] = mapped_column(Boolean, default=False)
    completion: Mapped[PlanCompletion] = mapped_column(
        str_enum(PlanCompletion, "plan_completion"), default=PlanCompletion.PLAN
    )
    # The section's page of the record; null while the section has no pages.
    link: Mapped[str | None] = mapped_column(String(PLAN_LINK_MAX_LENGTH))
    created_by: Mapped[PlanAuthor] = mapped_column(
        str_enum(PlanAuthor, "plan_author"), default=PlanAuthor.SECTION
    )
    done_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    # A step of another item: the parent waits until its steps are done.
    parent_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("plan_items.id", ondelete="CASCADE")
    )
    # Who does it instead of the owner.
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    handover: Mapped[PlanHandover | None] = mapped_column(str_enum(PlanHandover, "plan_handover"))
    # What that person wrote when they declined.
    handover_note: Mapped[str] = mapped_column(String(PLAN_NOTE_MAX_LENGTH), default="")

    steps: Mapped[list["PlanItem"]] = relationship(
        order_by="[PlanItem.created_at, PlanItem.id]",
        cascade="save-update, merge, delete",
        passive_deletes=True,
        lazy="selectin",
        join_depth=1,
    )
    parent: Mapped["PlanItem | None"] = relationship(remote_side="PlanItem.id", viewonly=True)
    owner: Mapped[User] = relationship(foreign_keys=[user_id], lazy="joined")
    assignee: Mapped[User | None] = relationship(foreign_keys=[assignee_id], lazy="joined")


class PlanSuggestion(UUIDPrimaryKey, Timestamps, Base):
    """An item a section offers and the member has not taken yet: "time to go shopping"."""

    __tablename__ = "plan_suggestions"
    __table_args__ = (
        UniqueConstraint("user_id", "source_section", "source_ref"),
        Index("ix_plan_suggestions_user_id_status", "user_id", "status"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    source_section: Mapped[PlanSource] = mapped_column(
        str_enum(PlanSource, "plan_suggestion_source")
    )
    source_ref: Mapped[str] = mapped_column(String(PLAN_REF_MAX_LENGTH))
    kind: Mapped[PlanKind] = mapped_column(str_enum(PlanKind, "plan_suggestion_kind"))
    title: Mapped[str] = mapped_column(String(PLAN_TITLE_MAX_LENGTH))
    # Why it is offered, in the section's words.
    note: Mapped[str] = mapped_column(String(PLAN_NOTE_MAX_LENGTH), default="")
    day: Mapped[date | None] = mapped_column(Date)
    start_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    duration_min: Mapped[int] = mapped_column(Integer, default=30)
    place: Mapped[PlanPlace] = mapped_column(
        str_enum(PlanPlace, "plan_suggestion_place"), default=PlanPlace.ANY
    )
    link: Mapped[str | None] = mapped_column(String(PLAN_LINK_MAX_LENGTH))
    status: Mapped[SuggestionStatus] = mapped_column(
        str_enum(SuggestionStatus, "plan_suggestion_status"), default=SuggestionStatus.WAITING
    )
    expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class PlanChain(UUIDPrimaryKey, Timestamps, Base):
    """ "After this, do that": when an item is done, the next one appears."""

    __tablename__ = "plan_chains"
    __table_args__ = (Index("ix_plan_chains_user_id_created_at", "user_id", "created_at"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # What starts it: an item of this section, and only of this kind if one is given.
    after_section: Mapped[PlanSource] = mapped_column(str_enum(PlanSource, "plan_chain_after"))
    after_kind: Mapped[PlanKind | None] = mapped_column(str_enum(PlanKind, "plan_chain_after_kind"))
    # What appears.
    section: Mapped[PlanSource] = mapped_column(str_enum(PlanSource, "plan_chain_section"))
    title: Mapped[str] = mapped_column(String(PLAN_TITLE_MAX_LENGTH))
    duration_min: Mapped[int] = mapped_column(Integer, default=15)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class PlanSettings(Timestamps, Base):
    """When the member's day begins and ends, and their working hours. Minutes from local
    midnight. Made with the defaults on the first visit."""

    __tablename__ = "plan_settings"
    __table_args__ = (
        CheckConstraint(
            f"day_start >= 0 AND day_start < day_end AND day_end <= {MINUTES_IN_DAY}",
            name="plan_day_hours",
        ),
        CheckConstraint(
            f"work_start >= 0 AND work_start < work_end AND work_end <= {MINUTES_IN_DAY}",
            name="plan_work_hours",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    day_start: Mapped[int] = mapped_column(Integer, default=8 * 60)
    day_end: Mapped[int] = mapped_column(Integer, default=23 * 60)
    work_start: Mapped[int] = mapped_column(Integer, default=10 * 60)
    work_end: Mapped[int] = mapped_column(Integer, default=19 * 60)
    # ISO weekdays (1 = Monday); empty for no working days.
    work_days: Mapped[list[int]] = mapped_column(JSON, default=lambda: [1, 2, 3, 4, 5])


class PlanPerson(UUIDPrimaryKey, Timestamps, Base):
    """Two members who may hand items to each other. One asks, the other agrees; until
    then nobody can put anything into the other's plan."""

    __tablename__ = "plan_people"
    __table_args__ = (
        UniqueConstraint("user_id", "person_id"),
        Index("ix_plan_people_person_id", "person_id"),
        CheckConstraint("user_id <> person_id", name="plan_person_is_another"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    person_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    accepted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    asker: Mapped[User] = relationship(foreign_keys=[user_id], lazy="joined")
    person: Mapped[User] = relationship(foreign_keys=[person_id], lazy="joined")
