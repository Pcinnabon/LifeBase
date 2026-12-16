import re
from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.version import VERSION_FILE, app_version
from app.main import create_app


def test_health_returns_ok(make_client: Callable[[], TestClient]) -> None:
    response = make_client().get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "app": "LifeBase",
        "version": VERSION_FILE.read_text(encoding="utf-8").strip(),
        "build": "dev",
    }


def test_health_names_the_build_of_a_release_image(
    make_client: Callable[[], TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("BUILD_SHA", "0123456789ab")

    assert make_client().get("/api/v1/health").json()["build"] == "0123456789ab"


def test_version_file_holds_a_semver_version() -> None:
    assert re.fullmatch(r"\d+\.\d+\.\d+", app_version())


def test_health_uses_settings_from_environment(
    make_client: Callable[[], TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("APP_NAME", "DemoPortal")

    response = make_client().get("/api/v1/health")

    assert response.json()["app"] == "DemoPortal"


def test_health_is_only_under_api_v1(make_client: Callable[[], TestClient]) -> None:
    assert make_client().get("/health").status_code == 404


def test_health_reports_an_unavailable_database() -> None:
    class BrokenSession:
        def execute(self, *_args: object, **_kwargs: object) -> None:
            raise OperationalError("SELECT 1", {}, Exception("secret internal detail"))

    def broken_db() -> Iterator[Session]:
        yield BrokenSession()  # type: ignore[misc]  # stands in for a session whose database is gone

    app = create_app()
    app.dependency_overrides[get_db] = broken_db

    response = TestClient(app).get("/api/v1/health")

    assert response.status_code == 503
    assert response.json() == {"error": {"code": "service_unavailable"}}
    assert "secret" not in response.text
