"""Reminders through the API. Codes and values only: clients hold the words."""

from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.models import ReminderImportance, ReminderRepeat, Section
from app.models.reminder import REMINDER_REF_MAX_LENGTH
from app.schemas.pagination import PageInfo
from app.services.reminders.kinds import ReminderTrigger
from app.services.reminders.service import ReminderReply


class ReminderDefaults(BaseModel):
    """What resetting a kind brings back."""

    days: int | None
    repeat: ReminderRepeat | None
    importance: ReminderImportance | None


class ReminderResponse(BaseModel):
    """A kind of reminder and the member's settings of it."""

    kind: str = Field(description='"<section>.<name>". Clients skip a kind they do not know.')
    section: Section
    trigger: ReminderTrigger
    enabled: bool
    days: int | None = Field(
        description="since_last: how many days without it. records: how many days before the "
        "date; null when the importance decides."
    )
    repeat: ReminderRepeat | None = Field(description="repeating only.")
    repeats: list[ReminderRepeat] = Field(
        description="repeating only: what `repeat` can be; empty for the others."
    )
    starts_on: date | None = Field(
        description="repeating only: the first date; the day of the week and of the month "
        "follow from it. Null for a daily one."
    )
    importance: ReminderImportance | None = Field(
        description="Its place among the open ones; null for records, each has its own."
    )
    changed: bool = Field(
        description="The settings differ from `defaults`. The switch does not count."
    )
    defaults: ReminderDefaults
    open: bool = Field(description="It shows now.")
    next_on: date | None = Field(
        description="When it comes next; null when it is off or follows no date. An open "
        "repeating one says its following date."
    )


class ReminderPage(PageInfo):
    today: date = Field(description="The member's today: the earliest `starts_on`.")
    items: list[ReminderResponse]


class ReminderUpdate(BaseModel):
    """Only what is sent changes."""

    model_config = ConfigDict(extra="forbid")

    enabled: bool | None = None
    days: int | None = Field(default=None, ge=0, le=365)
    repeat: ReminderRepeat | None = None
    starts_on: date | None = Field(
        default=None, description="Today or later. A daily one does not keep it."
    )
    importance: ReminderImportance | None = Field(default=None, description="Not for records.")


class OpenReminderResponse(BaseModel):
    kind: str
    section: Section
    trigger: ReminderTrigger
    importance: ReminderImportance
    ref: str = Field(description="The record it is about; empty for a kind without records.")
    title: str | None = Field(description="The name of the record, or of what waits.")
    due_on: date | None = Field(description="Since when it is due, or the date of the record.")
    last_on: date | None = Field(description="When it was last done; null if never or unknown.")
    count: int | None = Field(description="waiting only: how many wait.")


class OpenReminderPage(PageInfo):
    today: date = Field(description="The member's today.")
    items: list[OpenReminderResponse]


class ReminderAnswerPut(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: ReminderReply = Field(
        description="later: again in `days` days. skip: again at its next time (not for "
        "records). mute: never again about this record (records only)."
    )
    days: int = Field(default=1, ge=1, le=30, description="For `later`.")
    ref: str = Field(default="", max_length=REMINDER_REF_MAX_LENGTH)


class ReminderAnswerResponse(BaseModel):
    hidden_until: date | None = Field(description="The date it may come back on; null: never.")
