"""Account deletion with a grace period. Made-up demo values only."""

import io
import json
import subprocess
import sys
import uuid
from collections.abc import Callable
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.cli.load_demo_errands import SEED_FILE as ERRANDS
from app.cli.load_demo_errands import fill as fill_errands
from app.cli.load_demo_expenses import SEED_FILE as EXPENSES
from app.cli.load_demo_expenses import fill as fill_expenses
from app.cli.manage_users import main as manage_users
from app.core.storage import LocalFileStorage, get_storage
from app.models import (
    AppInvite,
    AuthSession,
    Base,
    Errand,
    ErrandLabelLink,
    ErrandStep,
    ProgramVersion,
    Provider,
    Title,
    TitleKind,
    TitleRating,
    User,
    UserIdentity,
    WorkoutSet,
)
from app.models.common import utc_now
from app.services.account_deletion import (
    DeletionDueError,
    cancel_on_sign_in,
    purge_due_accounts,
)
from app.services.friends import ask, befriend
from app.services.one_time_links import find_open, use
from tests.conftest import SignedInUser
from tests.training import document, program_of, start

ME = "/api/v1/auth/me"
DELETION = "/api/v1/auth/me/deletion"
WEB_ORIGIN = {"Origin": "http://localhost:5173"}


@pytest.fixture
def client(make_client: Callable[[], TestClient]) -> TestClient:
    return make_client()


def reload(db_session: Session, user_id: object) -> User | None:
    db_session.expire_all()
    return db_session.get(User, user_id)


def request_deletion(client: TestClient, signed_in: SignedInUser) -> dict[str, str]:
    response = client.post(
        DELETION, json={"confirm_email": signed_in.user.email}, headers=signed_in.headers
    )
    assert response.status_code == 200
    body: dict[str, str] = response.json()
    return body


def png() -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (64, 64)).save(output, format="PNG")
    return output.getvalue()


def rows_of(db_session: Session, user_id: object) -> dict[str, int]:
    """Rows that reference the user in every table with a foreign key to users.

    Generic on purpose: a table added later is checked without changing this test.
    """
    counts: dict[str, int] = {}
    for table in Base.metadata.sorted_tables:
        for column in table.columns:
            if any(fk.column.table.name == "users" for fk in column.foreign_keys):
                counts[f"{table.name}.{column.name}"] = (
                    db_session.scalar(
                        select(func.count()).select_from(table).where(column == user_id)
                    )
                    or 0
                )
    return counts


def without_friends(counts: dict[str, int]) -> dict[str, int]:
    return {name: count for name, count in counts.items() if not name.startswith("friendships.")}


def test_deletion_is_scheduled_in_30_days_and_signs_out(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    before = utc_now()
    body = request_deletion(client, user_a)

    user = reload(db_session, user_a.user.id)
    assert user is not None and user.deletion_scheduled_at is not None
    assert timedelta(days=30) <= user.deletion_scheduled_at - before < timedelta(days=30, minutes=1)
    assert body["deletion_scheduled_at"].endswith("Z")
    # Every session ends at once, so the old token no longer works.
    assert (
        db_session.scalar(
            select(func.count())
            .select_from(AuthSession)
            .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        )
        == 0
    )
    assert client.get(ME, headers=user_a.headers).status_code == 401


def test_deletion_clears_the_browser_session(client: TestClient, user_a: SignedInUser) -> None:
    client.cookies.set("access_token", user_a.tokens.access_token, path="/api")

    response = client.post(DELETION, json={"confirm_email": user_a.user.email}, headers=WEB_ORIGIN)

    assert response.status_code == 200
    assert 'access_token=""' in response.headers["set-cookie"]


def test_grace_period_comes_from_settings(
    client: TestClient, db_session: Session, user_a: SignedInUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("ACCOUNT_DELETION_GRACE_DAYS", "7")
    from app.core.config import get_settings

    get_settings.cache_clear()
    before = utc_now()
    request_deletion(client, user_a)

    user = reload(db_session, user_a.user.id)
    assert user is not None and user.deletion_scheduled_at is not None
    assert user.deletion_scheduled_at - before < timedelta(days=7, minutes=1)


@pytest.mark.parametrize("typed", ["USER-A@example.test", "  user-a@example.test "])
def test_email_is_compared_like_at_sign_in(
    client: TestClient, user_a: SignedInUser, typed: str
) -> None:
    response = client.post(DELETION, json={"confirm_email": typed}, headers=user_a.headers)

    assert response.status_code == 200


def test_wrong_email_changes_nothing(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    response = client.post(
        DELETION, json={"confirm_email": user_b.user.email}, headers=user_a.headers
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "email_mismatch"
    user = reload(db_session, user_a.user.id)
    assert user is not None and user.deletion_scheduled_at is None
    assert client.get(ME, headers=user_a.headers).status_code == 200


def test_a_session_of_a_pending_account_allows_only_the_profile_and_cancelling(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    request_deletion(client, user_a)
    # Signing in cancels the deletion, so such a session should not exist. Were there one
    # after all, it could not use the data.
    from pydantic import SecretStr

    from app.models import ClientType
    from app.services.auth_sessions import create_session
    from tests.conftest import TEST_SECRET_KEY

    user = reload(db_session, user_a.user.id)
    assert user is not None
    again = SignedInUser(
        user, create_session(db_session, user, ClientType.WEB, SecretStr(TEST_SECRET_KEY))
    )
    db_session.commit()

    me = client.get(ME, headers=again.headers)
    assert me.status_code == 200
    assert me.json()["deletion_scheduled_at"] is not None

    blocked = client.patch(ME, json={"theme": "dark"}, headers=again.headers)
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "account_pending_deletion"

    cancelled = client.delete(DELETION, headers=again.headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["deletion_scheduled_at"] is None
    assert client.patch(ME, json={"theme": "dark"}, headers=again.headers).status_code == 200


def test_refreshing_an_old_session_does_not_cancel(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    request_deletion(client, user_a)
    client.cookies.set("refresh_token", user_a.tokens.refresh_token)

    assert client.post("/api/v1/auth/refresh", headers=WEB_ORIGIN).status_code == 401
    assert client.delete(DELETION, headers=user_a.headers).status_code == 401
    user = reload(db_session, user_a.user.id)
    assert user is not None and user.deletion_scheduled_at is not None


def test_a_cancelled_deletion_is_not_purged(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    request_deletion(client, user_a)
    request_deletion(client, user_b)
    a = reload(db_session, user_a.user.id)
    assert a is not None

    assert cancel_on_sign_in(db_session, a) is True
    assert cancel_on_sign_in(db_session, a) is False  # nothing left to cancel
    later = utc_now() + timedelta(days=31)

    # Only the other account, whose owner did not come back, is deleted.
    assert purge_due_accounts(db_session, get_storage(), now=later) == ["user-b@example.test"]
    assert reload(db_session, user_a.user.id) is not None


def test_after_the_deadline_it_is_too_late_to_cancel(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    request_deletion(client, user_a)
    user = reload(db_session, user_a.user.id)
    assert user is not None and user.deletion_scheduled_at is not None
    due = user.deletion_scheduled_at

    with pytest.raises(DeletionDueError):
        cancel_on_sign_in(db_session, user, now=due)
    # The same moment belongs to the purge, never to both.
    assert purge_due_accounts(db_session, get_storage(), now=due) == ["user-a@example.test"]


def test_a_sign_in_cannot_cancel_once_the_purge_has_started(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    client.put(f"{ME}/avatar", files={"file": ("a.png", png())}, headers=user_a.headers)
    due = datetime.fromisoformat(request_deletion(client, user_a)["deletion_scheduled_at"])
    engine = db_session.get_bind()
    refused: list[bool] = []

    class StorageWithASignIn(LocalFileStorage):
        """While the purge removes the first file, the owner signs in with an older clock."""

        def delete(self, key: str) -> None:
            with Session(engine) as other:
                other.execute(text("PRAGMA busy_timeout = 0"))
                user = other.get(User, user_a.user.id)
                assert user is not None
                # The database is locked; the sign-in ends with an error, not with a
                # promise that is broken a moment later.
                with pytest.raises(OperationalError):
                    cancel_on_sign_in(other, user, now=due - timedelta(milliseconds=1))
                refused.append(True)
            super().delete(key)

    storage = get_storage()
    assert isinstance(storage, LocalFileStorage)
    purged = purge_due_accounts(db_session, StorageWithASignIn(storage.root), now=due)

    assert purged == ["user-a@example.test"] and refused


def test_an_account_purged_in_the_meantime_is_not_brought_back(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    request_deletion(client, user_a)
    user = reload(db_session, user_a.user.id)
    assert user is not None and user.deletion_scheduled_at is not None
    # The purge has removed the row after the sign-in had read it.
    db_session.execute(
        delete(User).where(User.id == user.id).execution_options(synchronize_session=False)
    )

    with pytest.raises(DeletionDueError):
        cancel_on_sign_in(db_session, user)


def test_asking_again_keeps_the_first_date(
    client: TestClient, db_session: Session, user_a: SignedInUser
) -> None:
    user = reload(db_session, user_a.user.id)
    assert user is not None
    first = utc_now() + timedelta(days=3)
    user.deletion_scheduled_at = first
    db_session.commit()
    # The account is pending, so the API refuses a second request; the service keeps it.
    from app.services.account_deletion import request_deletion as schedule

    assert schedule(db_session, user, confirm_email=user.email, grace_days=30) == first


def test_cancelling_without_a_request_does_nothing(
    client: TestClient, user_a: SignedInUser
) -> None:
    response = client.delete(DELETION, headers=user_a.headers)

    assert response.status_code == 200
    assert response.json()["deletion_scheduled_at"] is None


def test_one_user_cannot_affect_another(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    request_deletion(client, user_a)
    client.delete(DELETION, headers=user_b.headers)

    a = reload(db_session, user_a.user.id)
    b = reload(db_session, user_b.user.id)
    assert a is not None and a.deletion_scheduled_at is not None
    assert b is not None and b.deletion_scheduled_at is None
    assert client.get(ME, headers=user_b.headers).status_code == 200


def test_anonymous_requests_are_rejected(client: TestClient) -> None:
    assert client.post(DELETION, json={"confirm_email": "x@example.test"}).status_code == 401
    assert client.delete(DELETION).status_code == 401


def fill_plans(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    """User A's plan: an item with a step, hours, a chain, a person. An item of
    user B is handed to user A (it stays after the purge)."""
    plan = "/api/v1/plan"
    item = client.post(f"{plan}/items", json={"title": "Demo"}, headers=user_a.headers).json()
    step = {"title": "Demo", "parent_id": item["id"]}
    client.post(f"{plan}/items", json=step, headers=user_a.headers)
    hours = {"day_start": "07:00", "day_end": "22:00"}
    assert client.put(f"{plan}/hours", json=hours, headers=user_a.headers).status_code == 200
    # Nobody makes chains any more, but members still have some.
    chain = {"after_section": "storage", "section": "expenses", "title": "Receipts"}
    made = client.post(f"{plan}/chains", json=chain, headers=user_a.headers)
    assert made.status_code == 201
    befriend(db_session, user_a.user.id, user_b.user)
    db_session.commit()
    handed = {"title": "Demo", "assignee_id": str(user_a.user.id)}
    assert client.post(f"{plan}/items", json=handed, headers=user_b.headers).status_code == 201


def fill_storage(client: TestClient, headers: dict[str, str]) -> None:
    """Something in every table of the section."""
    api = "/api/v1/storage"

    def post(path: str, body: dict[str, object] | None = None) -> None:
        response = client.post(f"{api}/{path}", json=body, headers=headers)
        assert response.status_code < 300, response.text

    [receipt, *_] = client.get(f"{api}/receipts?open=true", headers=headers).json()["items"]
    first, second, *_ = receipt["rows"]
    item = {"name": "Demo food", "unit": "pcs"}
    post(
        "receipts/answers",
        {"rows": [{"row_id": first["id"], "item": item}, {"row_id": second["id"], "skip": True}]},
    )
    recipe = client.get(f"{api}/recipes", headers=headers).json()["items"][0]
    post("meals", {"recipe_id": recipe["id"], "date": "2026-12-24"})
    post("shopping", {"text": "Batteries"})
    post("household/invites")


def test_purge_removes_all_of_the_users_data(
    client: TestClient,
    db_session: Session,
    user_a: SignedInUser,
    user_b: SignedInUser,
    sign_in: Callable[..., SignedInUser],
) -> None:
    # Give user A data in every kind of table that exists so far.
    client.patch(ME, json={"enabled_sections": ["workouts", "watchlist"]}, headers=user_a.headers)
    db_session.add(UserIdentity(user_id=user_a.user.id, provider=Provider.GOOGLE, subject="a-1"))
    db_session.commit()
    own = client.post("/api/v1/watchlists", json={"name": "Demo list"}, headers=user_a.headers)
    client.post(f"/api/v1/watchlists/{own.json()['id']}/invites", headers=user_a.headers)
    # User A joins user B's watchlist by an invite (used_by).
    theirs = client.post("/api/v1/watchlists", json={"name": "B list"}, headers=user_b.headers)
    link = client.post(f"/api/v1/watchlists/{theirs.json()['id']}/invites", headers=user_b.headers)
    client.post(f"/api/v1/invites/{link.json()['token']}/accept", headers=user_a.headers)
    # User A and a third person invited each other to watchlists. User A made a link to
    # LifeBase, came by one of user B's and brought user B in.
    third = sign_in("user-c@example.test", "User C")
    for user, person in ((user_a, third), (third, user_a)):
        extra = client.post("/api/v1/watchlists", json={"name": "Extra"}, headers=user.headers)
        client.post(
            f"/api/v1/watchlists/{extra.json()['id']}/invitations",
            json={"user_id": str(person.user.id)},
            headers=user.headers,
        )
    client.post("/api/v1/app-invites", headers=user_a.headers)
    used = client.post("/api/v1/app-invites", headers=user_b.headers).json()["token"]
    use(db_session, find_open(db_session, AppInvite, used), user_a.user.id, utc_now())
    user_b.user.invited_by = user_a.user.id
    db_session.commit()
    # User A rates an entry in user B's watchlist (the entry stays after the purge).
    entry = Title(watchlist_id=uuid.UUID(theirs.json()["id"]), title="Demo", kind=TitleKind.MOVIE)
    entry.ratings = [TitleRating(user_id=user_a.user.id, rating=7)]
    db_session.add(entry)
    db_session.commit()
    client.put(
        "/api/v1/auth/me/avatar",
        files={"file": ("a.png", png(), "image/png")},
        headers=user_a.headers,
    )
    client.put(
        "/api/v1/auth/me/avatar",
        files={"file": ("b.png", png(), "image/png")},
        headers=user_b.headers,
    )
    client.post(
        "/api/v1/feedback",
        data={"kind": "problem", "text": "Demo"},
        files={"photos": ("a.png", png(), "image/png")},
        headers=user_a.headers,
    )
    # Workouts: programs, a logged workout, a body weight, a goal weight and a finished
    # section setup.
    program_of(client, user_a, document("Another"))
    start(client, user_a, program_of(client, user_a)["id"])
    client.put("/api/v1/body-weights/2026-01-05", json={"weight_kg": 70}, headers=user_a.headers)
    client.put("/api/v1/body-weight-goal", json={"weight_kg": 65}, headers=user_a.headers)
    client.patch(ME, json={"completed_section_setups": ["workouts"]}, headers=user_a.headers)
    fill_plans(client, db_session, user_a, user_b)
    # A reminder with a setting of its own, put off.
    weight = "/api/v1/reminders/health.weight"
    client.patch(weight, json={"repeat": "weekly"}, headers=user_a.headers)
    client.put(f"{weight}/answer", json={"answer": "later"}, headers=user_a.headers)
    # Expenses: a bank of their own, a statement, answers, receipts with products.
    template = json.loads(EXPENSES.with_name("template-other.json").read_text(encoding="utf-8"))
    client.post("/api/v1/expenses/banks", json={"template": template}, headers=user_a.headers)
    demo = json.loads(EXPENSES.read_text(encoding="utf-8"))
    account = reload(db_session, user_a.user.id)
    assert account is not None
    # An assistant: a key and a change in the log.
    made = client.post(
        "/api/v1/assistant/connections",
        json={"name": "Demo", "permissions": ["expenses:write"]},
        headers=user_a.headers,
    ).json()
    client.post(
        "/api/v1/expenses/transactions",
        json={"date": "2026-12-01", "amount_minor": 100, "name": "Demo"},
        headers={"Authorization": f"Bearer {made['key']}"},
    )
    # A friend on either side of their id and a person who has not answered.
    for number in (1, 2**128 - 1, 2):
        friend = User(
            id=uuid.UUID(int=number), email=f"{number}@example.test", display_name="Friend"
        )
        db_session.add(friend)
        db_session.flush()
        if number != 2:
            ask(db_session, friend, account.id, max_friends=10, max_repeats=3)
        ask(db_session, account, friend.id, max_friends=10, max_repeats=3)
    db_session.commit()
    # Errands, one with every role of user A in it.
    db_session.refresh(account)
    fill_errands(db_session, account, json.loads(ERRANDS.read_text(encoding="utf-8")))
    db_session.execute(
        update(Errand).values(assignee_user_id=user_a.user.id, declined_by=user_a.user.id)
    )
    db_session.commit()
    # Storage: the household takes the receipts in, cooks and shops.
    omelette = {
        "name": "Omelette",
        "portions": 2,
        "ingredients": [{"name": "Eggs", "amount": 4, "unit": "pcs"}],
    }
    batch = {"recipes": [omelette]}
    client.post("/api/v1/storage/recipes/batch", json=batch, headers=user_a.headers)
    db_session.refresh(account)
    fill_expenses(db_session, account, demo, date(2026, 12, 24))
    db_session.commit()
    fill_storage(client, user_a.headers)
    files = get_storage()
    assert isinstance(files, LocalFileStorage)
    assert len(list(files.root.rglob("*.webp"))) == 3
    a_id, b_id = user_a.user.id, user_b.user.id
    assert all(count > 0 for count in rows_of(db_session, a_id).values())
    b_rows = without_friends(rows_of(db_session, b_id))

    request_deletion(client, user_a)
    assert purge_due_accounts(db_session, get_storage()) == []  # not due yet
    deleted = purge_due_accounts(db_session, get_storage(), now=utc_now() + timedelta(days=31))
    db_session.commit()

    assert deleted == ["user-a@example.test"]
    assert reload(db_session, a_id) is None
    assert all(count == 0 for count in rows_of(db_session, a_id).values())
    # The rows that belong to a program, not to the account itself.
    for model in (ProgramVersion, WorkoutSet):
        assert db_session.scalar(select(func.count()).select_from(model)) == 0
    # User A's rating went with the account; the entry in user B's watchlist stays.
    assert db_session.scalar(select(func.count()).select_from(Title)) == 1
    # Other users keep everything but the friendship with user A.
    assert reload(db_session, b_id) is not None
    assert without_friends(rows_of(db_session, b_id)) == b_rows
    # The purged user's files are gone too; user B's picture stays.
    assert len(list(files.root.rglob("*.webp"))) == 1


def test_purge_leaves_errands_with_whoever_owns_them(
    client: TestClient, db_session: Session, user_a: SignedInUser, user_b: SignedInUser
) -> None:
    """User A is about to go. What user B owns stays, without a word about A; what A owns goes
    from B's history too."""
    for one, other in ((user_a, user_b), (user_b, user_a)):
        client.put(f"/api/v1/friends/{other.user.id}", headers=one.headers)

    def add(owner: SignedInUser, title: str, friend: SignedInUser) -> str:
        label = client.post(
            "/api/v1/personal/labels", json={"name": title}, headers=owner.headers
        ).json()
        body = {
            "title": title,
            "person_id": str(friend.user.id),
            "steps": ["Step"],
            "label_ids": [label["id"]],
        }
        made = client.post("/api/v1/personal/errands", json=body, headers=owner.headers).json()
        answer = client.post(f"/api/v1/personal/errands/{made['id']}/done", headers=friend.headers)
        assert answer.status_code == 200, answer.text
        return str(made["id"])

    add(user_a, "Of A, done by B", user_b)
    kept = add(user_b, "Of B, done by A", user_a)
    request_deletion(client, user_a)
    purge_due_accounts(db_session, get_storage(), now=utc_now() + timedelta(days=31))
    db_session.commit()

    closed = client.get(
        "/api/v1/personal/errands", params={"view": "closed"}, headers=user_b.headers
    ).json()
    (left,) = closed["items"]
    assert (left["id"], left["status"], left["steps_total"]) == (kept, "done", 1)
    assert (left["person"], left["closed_by"], len(left["labels"])) == (None, None, 1)
    # Steps and links hang on the errand, not on the account.
    for model in (ErrandStep, ErrandLabelLink):
        assert db_session.scalar(select(func.count()).select_from(model)) == 1


def test_the_daily_job_knows_what_goes_back() -> None:
    """It runs without the routers, which import the sections on the server."""
    code = (
        "import app.cli.manage_users; from app.services import friends;"
        "print([one.__name__ for one in friends._parting])"
    )
    backend = Path(__file__).parents[1]
    done = subprocess.run(
        [sys.executable, "-c", code], cwd=backend, capture_output=True, text=True, check=True
    )
    assert "part_ways" in done.stdout
    # The plan of the day.
    assert "_take_back" in done.stdout


def test_purge_command(
    db_session: Session, user_a: SignedInUser, capsys: pytest.CaptureFixture[str]
) -> None:
    engine = db_session.get_bind()
    assert isinstance(engine, Engine)
    factory = sessionmaker(bind=engine)
    user = reload(db_session, user_a.user.id)
    assert user is not None
    user.deletion_scheduled_at = utc_now() - timedelta(seconds=1)
    db_session.commit()
    db_session.expunge_all()

    assert manage_users(["list"], session_factory=factory) == 0
    assert "(deletion " in capsys.readouterr().out
    assert manage_users(["purge-deleted"], session_factory=factory) == 0
    output = capsys.readouterr().out

    assert "Deleted user-a@example.test." in output
    assert "1 account(s) deleted." in output
    # Another session deleted the row: ask the database, not this session's cache.
    assert db_session.scalar(select(func.count()).select_from(User)) == 0
