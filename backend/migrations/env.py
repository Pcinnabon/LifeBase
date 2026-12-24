"""Alembic environment: where to take the database URL and the model metadata from."""

from logging.config import fileConfig
from typing import Any, Literal

from alembic import context
from alembic.autogenerate.api import AutogenContext
from sqlalchemy import Connection, Engine, event
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.pool import ConnectionPoolEntry

from app.core.config import get_settings
from app.core.db import create_db_engine
from app.models import Base
from app.models.common import UTCDateTime

config = context.config

# Tests disable logging configuration so it does not interfere with pytest logging.
if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name)

# Metadata of all models: Alembic compares it with the database to autogenerate migrations.
target_metadata = Base.metadata

# Database URL: passed explicitly (tests do this) or taken from the application settings.
database_url = config.attributes.get("database_url") or get_settings().database_url


def render_item(type_: str, obj: Any, autogen_context: AutogenContext) -> str | Literal[False]:
    """Write project column types to migrations as plain SQLAlchemy types.

    Migrations must not import application code, which changes over time.
    UTCDateTime is stored as a timezone-aware DateTime.
    """
    if type_ == "type" and isinstance(obj, UTCDateTime):
        return "sa.DateTime(timezone=True)"
    return False  # default rendering


def run_migrations_offline() -> None:
    """Generate an SQL script without connecting to the database (alembic upgrade --sql)."""
    context.configure(
        url=database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def prepare_sqlite(engine: Engine) -> None:
    """Make migrations safe on SQLite, which cannot alter most columns: Alembic makes a
    new table, copies the rows and drops the old table.

    - With foreign keys on, dropping a table deletes its rows first, and every row of
      other tables that belongs to them. They are off here; `check_foreign_keys` looks
      for broken ones at the end.
    - Python's driver opens a transaction only before the first change of a row. An
      explicit BEGIN makes a whole migration one transaction, so a failed one leaves
      the database as it was, as on PostgreSQL.
    """

    @event.listens_for(engine, "connect")
    def on_connect(dbapi_connection: DBAPIConnection, _record: ConnectionPoolEntry) -> None:
        dbapi_connection.isolation_level = None
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=OFF")
        cursor.close()

    @event.listens_for(engine, "begin")
    def on_begin(connection: Connection) -> None:
        connection.exec_driver_sql("BEGIN")


def check_foreign_keys(connection: Connection) -> None:
    broken = connection.exec_driver_sql("PRAGMA foreign_key_check").fetchall()
    if broken:
        tables = sorted({str(row[0]) for row in broken})
        raise RuntimeError(f"The migration broke references in: {', '.join(tables)}")


def run_migrations_online() -> None:
    """Apply migrations to the database."""
    engine = create_db_engine(database_url)
    sqlite = engine.dialect.name == "sqlite"
    if sqlite:
        prepare_sqlite(engine)
    try:
        with engine.connect() as connection:
            context.configure(
                connection=connection,
                target_metadata=target_metadata,
                # SQLite cannot alter columns with ALTER; Alembic recreates the table instead.
                render_as_batch=sqlite,
                render_item=render_item,
                transactional_ddl=True,
            )
            with context.begin_transaction():
                context.run_migrations()
                if sqlite:
                    check_foreign_keys(connection)
    finally:
        engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
