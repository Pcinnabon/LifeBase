"""The user's own profile settings. Functions do not commit: the caller does."""

from enum import StrEnum
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    Program,
    ProgramStatus,
    Section,
    User,
    UserSection,
    UserSectionSetup,
)
from app.models.common import utc_now


class DefaultAvatar(StrEnum):
    """Codes of the default avatar pictures. Clients ship a picture for each code.

    The pictures may be redrawn without changing codes. New codes may be added (an
    additive API change); existing ones are never removed while installed apps exist.
    """

    AVATAR_01 = "avatar_01"
    AVATAR_02 = "avatar_02"
    AVATAR_03 = "avatar_03"
    AVATAR_04 = "avatar_04"
    AVATAR_05 = "avatar_05"
    AVATAR_06 = "avatar_06"
    AVATAR_07 = "avatar_07"
    AVATAR_08 = "avatar_08"
    AVATAR_09 = "avatar_09"
    AVATAR_10 = "avatar_10"
    AVATAR_11 = "avatar_11"
    AVATAR_12 = "avatar_12"


class UnknownProgramError(Exception):
    """A preference refers to a missing or unavailable workout program."""


def set_workout_program_order(session: Session, user: User, order: list[UUID]) -> None:
    if order:
        owned = session.scalars(
            select(Program.id).where(
                Program.user_id == user.id,
                Program.status == ProgramStatus.ACTIVE,
                Program.id.in_(order),
            )
        )
        if set(owned) != set(order):
            raise UnknownProgramError
    user.workout_program_order = [str(program_id) for program_id in order]


def set_enabled_sections(session: Session, user: User, sections: list[Section]) -> None:
    """Make exactly these sections enabled; the rest are turned off."""
    wanted = set(sections)
    current = {row.section: row for row in user.sections}
    for section, row in current.items():
        if section not in wanted:
            user.sections.remove(row)
    for section in wanted - current.keys():
        user.sections.append(UserSection(section=section))
    if wanted != current.keys():
        # The users row itself may not change, but clients sync the profile by updated_at.
        user.updated_at = utc_now()
    session.flush()


def set_onboarding_completed(user: User, *, completed: bool) -> None:
    """Mark the first-visit setup as done (keeping the first moment) or as not done."""
    if not completed:
        user.onboarding_completed_at = None
    elif user.onboarding_completed_at is None:
        user.onboarding_completed_at = utc_now()


def set_completed_section_setups(session: Session, user: User, sections: list[Section]) -> None:
    """Make exactly these sections' setups done, keeping when each was first done."""
    wanted = set(sections)
    current = {row.section: row for row in user.section_setups}
    for section, row in current.items():
        if section not in wanted:
            user.section_setups.remove(row)
    for section in wanted - current.keys():
        user.section_setups.append(UserSectionSetup(section=section))
    if wanted != current.keys():
        user.updated_at = utc_now()
    session.flush()


def open_section(session: Session, user: User, section: Section) -> None:
    """Turn a section on and end its first use: whoever already has something in it, a
    weight or a shared watchlist, has to find it again, whatever client it came from."""
    if section not in user.enabled_sections:
        set_enabled_sections(session, user, [*user.enabled_sections, section])
    if section not in user.completed_section_setups:
        set_completed_section_setups(session, user, [*user.completed_section_setups, section])
