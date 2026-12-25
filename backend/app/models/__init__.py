"""Database models. Import every new model here so Alembic can see it."""

from app.models.auth import AuthSession, ClientType
from app.models.base import Base
from app.models.body_weight import BodyWeight, BodyWeightGoal
from app.models.feedback import FeedbackKind, FeedbackMessage
from app.models.invite import AppInvite
from app.models.program import Program, ProgramStatus, ProgramVersion
from app.models.rate_limit import RateLimitCounter
from app.models.reminder import (
    ReminderAnswer,
    ReminderImportance,
    ReminderRepeat,
    ReminderSetting,
)
from app.models.title import (
    Genre,
    LabelColor,
    Title,
    TitleGenre,
    TitleKind,
    TitleLabel,
    TitleRating,
    TitleStatus,
    TmdbMediaType,
    WatchlistLabel,
)
from app.models.user import (
    AllowedEmail,
    Locale,
    Provider,
    Role,
    Section,
    Theme,
    User,
    UserIdentity,
    UserSection,
    UserSectionSetup,
)
from app.models.watchlist import (
    Watchlist,
    WatchlistInvitation,
    WatchlistInvite,
    WatchlistMember,
    WatchlistRole,
)
from app.models.workout import (
    SKIP_STATUSES,
    WorkoutSession,
    WorkoutSet,
    WorkoutStatus,
)

__all__ = [
    "AllowedEmail",
    "AppInvite",
    "AuthSession",
    "Base",
    "BodyWeight",
    "BodyWeightGoal",
    "ClientType",
    "FeedbackKind",
    "FeedbackMessage",
    "Genre",
    "LabelColor",
    "Locale",
    "Program",
    "ProgramStatus",
    "ProgramVersion",
    "Provider",
    "RateLimitCounter",
    "ReminderAnswer",
    "ReminderImportance",
    "ReminderRepeat",
    "ReminderSetting",
    "Role",
    "Section",
    "Theme",
    "Title",
    "TitleGenre",
    "TitleKind",
    "TitleLabel",
    "TitleRating",
    "TitleStatus",
    "TmdbMediaType",
    "User",
    "UserIdentity",
    "UserSection",
    "UserSectionSetup",
    "Watchlist",
    "WatchlistInvitation",
    "WatchlistInvite",
    "WatchlistLabel",
    "WatchlistMember",
    "WatchlistRole",
    "SKIP_STATUSES",
    "WorkoutSession",
    "WorkoutSet",
    "WorkoutStatus",
]
