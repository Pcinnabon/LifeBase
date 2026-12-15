"""Database models. Import every new model here so Alembic can see it."""

from app.models.auth import AuthSession, ClientType
from app.models.base import Base
from app.models.body_weight import BodyWeight, BodyWeightGoal
from app.models.program import Program, ProgramKind, ProgramStatus
from app.models.rate_limit import RateLimitCounter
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
from app.models.watchlist import Watchlist, WatchlistInvite, WatchlistMember, WatchlistRole
from app.models.workout import (
    SKIP_STATUSES,
    PlanShift,
    PlanShiftKind,
    WorkoutSession,
    WorkoutSet,
    WorkoutStatus,
)

__all__ = [
    "AllowedEmail",
    "AuthSession",
    "Base",
    "BodyWeight",
    "BodyWeightGoal",
    "ClientType",
    "Genre",
    "LabelColor",
    "Locale",
    "Program",
    "ProgramKind",
    "ProgramStatus",
    "Provider",
    "RateLimitCounter",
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
    "WatchlistInvite",
    "WatchlistLabel",
    "WatchlistMember",
    "WatchlistRole",
    "PlanShift",
    "PlanShiftKind",
    "SKIP_STATUSES",
    "WorkoutSession",
    "WorkoutSet",
    "WorkoutStatus",
]
