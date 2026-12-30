"""Application settings.

All values come from environment variables (or the .env file in the repository root).
The code holds no secrets or addresses: only safe defaults for local development.
"""

from datetime import timedelta
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal, Self

from pydantic import BeforeValidator, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from sqlalchemy.engine import make_url

from app.core.limits import Limit, parse_limit

# Repository root: backend/app/core/config.py -> three levels up.
REPO_ROOT = Path(__file__).resolve().parents[3]

# A rate limit setting: "<count>/<number><s|m|h|d>", for example "20/1h".
# NoDecode: the value is plain text, not JSON (the default for structured types).
RateLimit = Annotated[Limit, NoDecode, BeforeValidator(parse_limit)]

# Set together or not at all.
MAIL_SETTINGS = (
    "smtp_host",
    "smtp_username",
    "smtp_password",
    "feedback_email_from",
    "feedback_email_to",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        # An error about a setting never shows the values: they include secrets.
        hide_input_in_errors=True,
    )

    # Application name: shown in /docs and returned by /health.
    app_name: str = "LifeBase"
    # Environment: development locally, production on the server.
    app_env: Literal["development", "test", "production"] = "development"
    # Database URL in SQLAlchemy format. Switching to PostgreSQL changes only this value.
    database_url: str = "sqlite:///data/lifebase.db"

    # Address where users open the site. Sign-in redirect URLs are built from it.
    public_url: str = "http://localhost:5173"
    # Signs the session tokens. Secret; required in production (at least 32 characters).
    secret_key: SecretStr | None = None
    # Who can sign up: "allowlist" (emails added by scripts/manage_users.py),
    # "invite" (only with an invite) or "open" (anyone with a Google account).
    registration_mode: Literal["allowlist", "invite", "open"] = "allowlist"
    # OAuth client from Google Cloud (Google Auth Platform -> Clients). Required in production.
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None
    # TMDB API Read Access Token (themoviedb.org -> Settings -> API). Without it the
    # title search answers media_search_unavailable; everything else works.
    tmdb_api_token: SecretStr | None = None
    # Entries' TMDB data is fetched again after this many days. The TMDB API terms forbid
    # keeping it longer than 6 months, so the maximum leaves a margin for missed runs.
    tmdb_refresh_after_days: int = Field(default=120, ge=1, le=170)
    # TMDB titles refreshed per run of scripts/refresh_tmdb.py (one request each).
    tmdb_refresh_batch: int = Field(default=1000, ge=1, le=20000)
    # Days between a user's request to delete their account and the deletion itself;
    # until then they can cancel it by signing in again.
    account_deletion_grace_days: int = Field(default=30, ge=1, le=365)
    # Directory for files users upload (avatars, photos). A relative path is resolved from the
    # repository root. Keep it inside the backed-up data directory on the server.
    storage_dir: Path = Path("data/files")
    # Per-user limits: generous for real use, they stop runaway clients and abuse.
    # Watchlists one person may own.
    max_watchlists_per_owner: int = Field(default=50, ge=1)
    # People in one watchlist, owner included.
    max_watchlist_members: int = Field(default=50, ge=1)
    # Entries in one watchlist.
    max_titles_per_watchlist: int = Field(default=5000, ge=1)
    # Labels of one watchlist.
    max_labels_per_watchlist: int = Field(default=50, ge=1)
    # Workout programs one person keeps: the active ones and the archive.
    max_programs_per_user: int = Field(default=100, ge=1)
    # Programs one person trains by at the same time, short routines included.
    max_active_programs_per_user: int = Field(default=15, ge=1)
    # Friends and unanswered requests sent by one person.
    max_friends: int = Field(default=200, ge=1)
    # Expense categories of one person, the starting set included.
    max_expense_categories: int = Field(default=60, ge=1)
    # People in one household (the section Storage).
    max_household_members: int = Field(default=10, ge=1)
    # Things a household keeps count of, and its recipes.
    max_stock_items_per_household: int = Field(default=1000, ge=1)
    max_recipes_per_household: int = Field(default=500, ge=1)
    # Open errands of one person, those given to friends included.
    max_open_errands: int = Field(default=1000, ge=1)
    # Labels of errands one person makes.
    max_errand_labels: int = Field(default=50, ge=1)
    # Templates of errands one person makes.
    max_errand_templates: int = Field(default=100, ge=1)
    # Open items in one person's plan of the day.
    max_plan_items_per_user: int = Field(default=3000, ge=1)
    # Chains ("after this, do that") of one person's plan.
    max_plan_chains_per_user: int = Field(default=50, ge=1)
    # Unused, unexpired links and waiting invitations of one watchlist at a time.
    max_open_invites_per_watchlist: int = Field(default=20, ge=1)
    # Unused, unexpired links to LifeBase of one member at a time.
    max_open_app_invites: int = Field(default=5, ge=1)
    # Where an assistant may send a member back after they connect it by a link: addresses
    # without https:// and with a comma between them, a star at the end is any one name.
    # Programs on the member's own computer need no entry.
    assistant_return_addresses: str = (
        "claude.ai/api/mcp/auth_callback,claude.com/api/mcp/auth_callback,"
        "chatgpt.com/connector/oauth/*,chatgpt.com/connector_platform_oauth_redirect,"
        # Google serves many programs from this host: only the ones a person has added to
        # their own Gemini begin like this.
        "oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-*,"
        "oauth-redirect.googleusercontent.com/a/user_bound_custom-mcp-*"
    )
    # How often one member may invite the same person to watchlists, or ask them to be friends,
    # within 7 days.
    max_invitations_per_person: int = Field(default=3, ge=1)
    # How long an invite link works and an invitation waits for an answer.
    invite_lifetime_days: int = Field(default=7, ge=1, le=90)
    # Outgoing mail (SMTP over TLS): letters with the members' feedback. Without these
    # settings the messages are only kept on the server. All of them are set, or none.
    smtp_host: str | None = None
    smtp_port: int = Field(default=465, ge=1, le=65535)
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    # The address the letters come from, the mailbox they go to and their language.
    feedback_email_from: str | None = None
    feedback_email_to: str | None = None
    feedback_email_locale: Literal["en", "ru"] = "en"
    # Days a feedback message is kept on the server if nobody closes it earlier.
    feedback_keep_days: int = Field(default=365, ge=1, le=3650)
    # Feedback messages kept per person; a new one replaces the oldest.
    max_feedback_per_user: int = Field(default=100, ge=1)
    # Rate limits ("<count>/<number><s|m|h|d>"); a request over one answers 429.
    # Google sign-in per client address; one attempt makes two requests (start, callback).
    rate_limit_sign_in: RateLimit = Limit(30, timedelta(minutes=15))
    # Avatar uploads per user.
    rate_limit_uploads: RateLimit = Limit(20, timedelta(hours=1))
    # Photos of things at home, per user.
    rate_limit_item_photos: RateLimit = Limit(60, timedelta(hours=1))
    # Nickname availability checks per user (the site checks while the user types).
    rate_limit_username_checks: RateLimit = Limit(60, timedelta(minutes=1))
    # Invites created per user.
    rate_limit_invites: RateLimit = Limit(30, timedelta(hours=1))
    # Searches for a member by nickname, per user: nicknames cannot be tried one by one.
    rate_limit_people_search: RateLimit = Limit(20, timedelta(hours=1))
    # Who sent an invite link, asked before sign-in; per client address.
    rate_limit_invite_views: RateLimit = Limit(60, timedelta(minutes=1))
    # Feedback messages sent per user.
    rate_limit_feedback: RateLimit = Limit(10, timedelta(days=1))
    # Title searches per user (the site searches while the user types, with a pause).
    rate_limit_media_search: RateLimit = Limit(60, timedelta(minutes=1))
    # Bank statements read per user, tries included: a long PDF takes seconds.
    rate_limit_statements: RateLimit = Limit(60, timedelta(hours=1))
    # Receipts asked from a fiscal operator per user.
    rate_limit_receipts: RateLimit = Limit(60, timedelta(hours=1))
    # Requests of one connected assistant.
    rate_limit_assistant: RateLimit = Limit(240, timedelta(minutes=1))
    # Requests of assistants without a key yet, per address. The servers of one company
    # share a few addresses, so this is far above what one member needs.
    rate_limit_assistant_sign_in: RateLimit = Limit(120, timedelta(minutes=1))

    @field_validator(
        "secret_key",
        "google_client_id",
        "google_client_secret",
        "tmdb_api_token",
        "smtp_host",
        "smtp_username",
        "smtp_password",
        "feedback_email_from",
        "feedback_email_to",
        mode="before",
    )
    @classmethod
    def _empty_means_unset(cls, value: object) -> object:
        """An empty line in .env (KEY=) means "not set", not an empty secret."""
        return None if value == "" else value

    @field_validator("public_url")
    @classmethod
    def _strip_trailing_slash(cls, value: str) -> str:
        return value.rstrip("/")

    @model_validator(mode="after")
    def _require_production_settings(self) -> Self:
        """Refuse to start in production with missing or weak security settings.

        Only the names of the problems are reported, never the values.
        """
        if self.app_env != "production":
            return self
        problems = []
        if self.secret_key is None or len(self.secret_key.get_secret_value()) < 32:
            problems.append("SECRET_KEY (at least 32 characters)")
        if not self.google_client_id:
            problems.append("GOOGLE_CLIENT_ID")
        if self.google_client_secret is None:
            problems.append("GOOGLE_CLIENT_SECRET")
        if not self.public_url.startswith("https://"):
            problems.append("PUBLIC_URL (must start with https://)")
        if problems:
            raise ValueError("Production settings missing or invalid: " + ", ".join(problems))
        return self

    @model_validator(mode="after")
    def _mail_is_set_up_completely(self) -> Self:
        """Half of the mail settings would lose letters silently. Names only, no values."""
        values = {name: getattr(self, name) for name in MAIL_SETTINGS}
        missing = [name.upper() for name, value in values.items() if value is None]
        if missing and len(missing) < len(values):
            raise ValueError("Mail settings missing: " + ", ".join(missing))
        return self

    @property
    def sends_mail(self) -> bool:
        return self.smtp_host is not None

    @field_validator("storage_dir")
    @classmethod
    def _resolve_relative_storage_dir(cls, value: Path) -> Path:
        return value if value.is_absolute() else REPO_ROOT / value

    @field_validator("database_url")
    @classmethod
    def _resolve_relative_sqlite_path(cls, value: str) -> str:
        """Resolve a relative SQLite file path from the repository root,
        not from the directory the command was started in."""
        url = make_url(value)
        database = url.database
        if (
            url.get_backend_name() == "sqlite"
            and database
            and database != ":memory:"
            and not Path(database).is_absolute()
        ):
            # Substitute the path in the original string: re-rendering the URL with
            # SQLAlchemy would escape the Windows drive colon (C: -> C%3A).
            return value.replace(database, (REPO_ROOT / database).as_posix(), 1)
        return value


@lru_cache
def get_settings() -> Settings:
    """Return the settings (read once and reused)."""
    return Settings()
