"""One consent for an assistant: whoever was connected before agreed to less, so nobody stays
connected. And no note keeps the name of a movie. Made-up data."""

import uuid

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text

from app.core.db import create_db_engine

BEFORE = "e814a31b53ed"
NOW = "2027-01-01 09:00:00"


def test_everybody_connected_before_is_disconnected(alembic_config: Config, db_url: str) -> None:
    command.upgrade(alembic_config, BEFORE)
    engine = create_db_engine(db_url)
    ids = {"user": "a" * 32, "connection": "b" * 32, "action": "c" * 32, "now": NOW}
    with engine.begin() as connection:
        for statement in (
            "INSERT INTO users (id, email, username, display_name, locale, role, is_active,"
            " created_at, updated_at) VALUES (:user, 'a@example.test', 'demo', 'Demo User', 'en',"
            " 'user', 1, :now, :now)",
            "INSERT INTO assistant_connections (id, user_id, name, kind, scope, expires_at,"
            " created_at, updated_at) VALUES (:connection, :user, 'Demo', 'key', 'expenses:read',"
            " :now, :now, :now)",
            "INSERT INTO assistant_actions (id, user_id, connection_id, operation, status_code,"
            " created_at) VALUES (:action, :user, :connection, 'add_expense_receipts', 201, :now)",
        ):
            connection.execute(text(statement), ids)
    command.upgrade(alembic_config, "head")
    with engine.begin() as connection:
        for table, left in (("assistant_actions", 0), ("assistant_connections", 0), ("users", 1)):
            counted = connection.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
            assert counted == left, table
    columns = {one["name"] for one in inspect(engine).get_columns("assistant_connections")}
    assert "scope" not in columns and "token_hash" in columns
    command.downgrade(alembic_config, BEFORE)
    assert "scope" in {one["name"] for one in inspect(engine).get_columns("assistant_connections")}
    engine.dispose()


def test_notes_forget_the_names_of_movies(alembic_config: Config, db_url: str) -> None:
    command.upgrade(alembic_config, BEFORE)
    engine = create_db_engine(db_url)
    user, film, chain = uuid.UUID(int=1), uuid.UUID(int=2), uuid.UUID(int=3)
    # What the chain has started under Errands has this id.
    errand = uuid.uuid5(chain, str(film))
    own, other = uuid.UUID(int=4), uuid.UUID(int=5)
    with engine.begin() as connection:
        # Only the columns of this story matter; the others take anything.
        connection.execute(text("PRAGMA ignore_check_constraints = ON"))
        columns = {
            name: [one for one in inspect(connection).get_columns(name) if not one["nullable"]]
            for name in ("users", "plan_chains", "plan_items", "errands")
        }

        def add(table: str, **values: object) -> None:
            """A row with something in every column that needs it."""
            row: dict[str, object] = {}
            for column in columns[table]:
                is_time = "DATE" in str(column["type"])
                is_text = "CHAR" in str(column["type"])
                row[column["name"]] = NOW if is_time else "" if is_text else 1
            for name, one in values.items():
                row[name] = one.hex if isinstance(one, uuid.UUID) else one
            names = ", ".join(row)
            marks = ", ".join(f":{name}" for name in row)
            connection.execute(text(f"INSERT INTO {table} ({names}) VALUES ({marks})"), row)

        add("users", id=user, email="a@example.test", username="demo", locale="en", role="user")
        add(
            "plan_chains",
            id=chain,
            user_id=user,
            after_section="watchlist",
            section="personal",
            title="Tidy up",
        )
        item = {"user_id": user, "kind": "task", "status": "planned", "completion": "plan"}
        for id_, source, author, title, note in (
            (film, "watchlist", "user", "Demo Movie", ""),
            (own, "health", "chain", "Stretch", "Demo Movie"),
            (other, "health", "user", "Write a letter", "Demo Movie"),
        ):
            add(
                "plan_items",
                **item,
                id=id_,
                source_section=source,
                source_ref=str(id_),
                created_by=author,
                title=title,
                note=note,
            )
        for id_, notes in ((errand, "Demo Movie"), (own, "Demo Movie"), (other, "Mine")):
            add("errands", id=id_, owner_user_id=user, title="Tidy up", status="open", notes=notes)
    command.upgrade(alembic_config, "head")
    with engine.begin() as connection:
        items = {
            one.id: one.note for one in connection.execute(text("SELECT id, note FROM plan_items"))
        }
        errands = {
            one.id: one.notes for one in connection.execute(text("SELECT id, notes FROM errands"))
        }
    # Only what a chain has written: the words of the member stay, also when they are the same.
    assert items == {film.hex: "", own.hex: "", other.hex: "Demo Movie"}
    assert errands == {errand.hex: "", own.hex: "Demo Movie", other.hex: "Mine"}
    engine.dispose()
