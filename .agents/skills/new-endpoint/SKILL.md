---
name: new-endpoint
description: Checklist for adding or changing a LifeBase API endpoint, router, model or error code, so that nothing is forgotten (authentication, data isolation tests, operation_id, ErrorCode and its translations, pagination, migration, OpenAPI snapshot, generated web client, docs). Use whenever you add or change anything under backend/app/routers, models, schemas or ErrorCode.
---

# Adding or changing an API endpoint

Work through the list in order. Each item names the file or the check that enforces it. Run the commands from the repository root in PowerShell.

## 1. Public or protected

- Every endpoint requires sign-in unless its router is in `PUBLIC_ROUTERS` (`backend/app/main.py`). A new router goes to `PROTECTED_ROUTERS`.
- Making an endpoint public is a security decision agreed with the author. If it is public, `PUBLIC_ENDPOINTS` in `backend/tests/test_access.py` changes too, and the author must agree first.

## 2. Data and isolation

- Personal data: the table has `user_id`, and every query filters by it. Shared data is reached through membership (for example `watchlist_members`), never by id alone.
- New table: UUID primary key (`UUIDPrimaryKey`), `Timestamps` (`updated_at`), `UTCDateTime` for every point in time, `str_enum` for enum columns. Import the model in `backend/app/models/__init__.py`.
- Migration: `.\.venv\Scripts\python.exe -m alembic -c backend\alembic.ini revision --autogenerate -m "description"`, then review it by hand. Migrations never import application code. `test_models_match_migrations` fails if a model changed without one.
- Dates and "today": a date that belongs to a member's local day is computed with `user_today()` (`backend/app/services/local_dates.py`), never taken from a date the client sends.
- Business logic lives in `backend/app/services/`, not in the router. Clients only display data.

## 3. The endpoint itself

- Explicit `operation_id` on every operation (clients name their functions after it; `test_openapi_schema.py` fails without it).
- Lists are paginated with the `Pagination` dependency: `limit`, `offset`, `total` (`backend/app/schemas/pagination.py`). Add an index for the columns the list filters and sorts by.
- Response schemas carry ISO dates, units in kg, meters and seconds, enum codes instead of UI text. The API is language-neutral.
- Name the possible errors in the operation's `responses` (model `ErrorResponse`, description with the code), so the OpenAPI schema documents them.
- Expensive, abusive-prone or upload endpoints get a rate limit (`backend/app/core/rate_limiting.py`, limits come from settings as `<count>/<period>`).
- Keep the change backward compatible: never break `/api/v1` once apps are installed.

## 4. Errors

- Code raises `ApiError(status, ErrorCode.X)`. Never return UI phrases.
- A new code is added to `ErrorCode` (`backend/app/schemas/errors.py`) and to the web translations as `errors.<code>` in both `web/src/locales/en/translation.json` and `web/src/locales/ru/translation.json`. The web tests check that every `ErrorCode` has a translation.

## 5. Settings

A new setting (a limit, a key) goes to `Settings` in `backend/app/core/config.py`, to `.env.example` and to the backend environment in `docker-compose.yml`. A test checks that all three match. Secrets are `SecretStr` and never enter the repository.

## 6. Tests

- Every endpoint and every piece of business logic is covered, including the error cases.
- Isolation: every endpoint with personal or shared data gets a test that user B cannot read or change user A's data, using the `user_a` / `user_b` fixtures (or `sign_in(email)`) from `backend/tests/conftest.py`. The existing tests expect the other person's record to answer as if it did not exist; look at `test_body_weights.py` for the pattern.
- For shared data, also test that a non-member has no access and that a member does.

## 7. OpenAPI snapshot and generated client

After any API change:

```powershell
.\.venv\Scripts\python.exe scripts\export_openapi.py
npm --prefix web run api:generate
```

Commit `docs/api/openapi.json` and `web/src/api/generated.ts`. A backend test fails when the snapshot is stale, and CI checks that the generated client matches it.

## 8. Web, if the change is visible

- Strings only through translation files, in both languages, with the same keys (a test compares them).
- Requests only through `web/src/api/http.ts`.

## 9. Documentation

When the structure, responsibilities or a key decision changed, update the matching document in the same PR: the endpoint list in `docs/architecture/api.md`, the tables in `docs/architecture/data-model.md`, how it works in `docs/architecture/backend.md`, a decision in `docs/architecture/decisions.md`, the map in `docs/ARCHITECTURE.md`.

## 10. Before the commit

Run the checks that CI runs:

```powershell
.\.venv\Scripts\python.exe -m pytest backend -n 8 --cov --cov-config=backend/pyproject.toml
.\.venv\Scripts\python.exe scripts\run_in_venv.py backend mypy --config-file pyproject.toml
npm --prefix web run typecheck
npm --prefix web run lint
npm --prefix web test
```

Then follow the `pr-flow` skill for the commit and the pull request.
