**English** | [Russian](README.ru.md)

# LifeBase

A portal for personal and shared use: watchlists shared by invitation and personal workout tracking with charts and statistics. It runs for a small group of people but is designed to scale to thousands of users. One backend with a versioned API serves a web app (PWA) and, later, native Android and iOS apps and an assistant that manages data with plain-language commands. The interface is available in English and Russian.

> **Status: in development.** Accounts, the Watchlist and Workouts sections run on the production server for a small group as a website that installs to the home screen and works offline; the design system, the assistant and the mobile apps are planned and not implemented yet.

## Features

**Watchlist**
- Movies, series, cartoons, anime.
- Create your own watchlists and invite people you know, a member by the exact nickname, or anyone with a one-time link or its QR code; a new person can sign up through the link. Any member can also invite a person to the portal itself. The owner manages the members and can hand the watchlist over; anyone can leave.
- Shared entry status (want to watch, watching, paused, watched), series progress, watch date and a note; genres and the watchlist's own coloured labels.
- Each member rates entries 1-10; everyone in the watchlist sees each other's ratings and the average. Quick rating goes through the watched entries you have not rated, one at a time.
- Adding starts with TMDB search: posters, year and names in English and Russian, so every member sees titles in their own language. Entries can also be added by hand.
- Filters by status, kind, genre, label and text, a "not rated by me" filter, sorting; the list is built for phones first.
- An administrator can import a watchlist kept elsewhere from a JSON file.

**Workouts** (personal data)
- Several programs at once, each on its own days of the week, from a morning routine to a strength plan: workouts and their variants take turns, stages such as a warm-up are optional. Programs come from a sample, from an editor on the website or from any AI assistant: the website writes the request, checks the answer and names every mistake. They can be changed while they run without rewriting past statistics.
- Today's workout: sets ticked off, rest and exercise timers, the 70% rule for a counted workout, the next workout computed from the log.
- A short version for a busy day, streaks, missed days with reasons and a calendar.
- Statistics by day or month.

**Health** (personal data)
- Body weight with an optional goal, a chart for a month, a quarter, a year or all time, and the history of records.
- A reminder on the home page and before a workout, only while today's weight is missing.

**Expenses** (personal data, in beta)
- Bank statements in PDF become transactions; repeated uploads add nothing twice, and the file is not kept. Freedom Bank is known; for any other bank an AI assistant of your choice makes a template by the steps on the page, and you see what it reads before saving.
- The sum of a statement is compared with the bank's own total. When something is missing, you see what and how much, and can have it found by an assistant before anything is added.
- An unknown shop, person or operation is asked about once and remembered for you. An answer can be undone or changed, for new purchases only or for past ones too.
- Receipts by their QR code show what a purchase was made of, so spending can be seen by a single product and its price over time.
- Photos of any receipts, one or many, through an AI assistant of your choice: LifeBase gives the request, reads the answer and shows it before saving.
- Reminders on the home page: when there were no new receipts for a week, and to upload a statement every week, two weeks or month from a day you choose.
- Shops: how much and how often is spent at each one, by month, and what was bought there.
- A month's overview: categories with limits, days, monthly payments, income; cash can be written down by hand: what for and, if you like, where, with suggestions from earlier entries.

**Home and kitchen** (shared by a household)
- What is at home, by category: amounts (8 cartons of 450 ml are typed just so), or just "enough, low, none" for what nobody measures.
- A receipt added in Expenses fills it: a new name is asked about once, then goes in by itself.
- Without a receipt, bar codes scanned one after another do the same; an unknown one is filled in once. A receipt added later counts nothing twice.
- The shopping list writes itself from the menu and what is at home. Set a minimum and a maximum for a product, and it goes on the list in time with the right amount to buy.
- LifeBase notices how often you buy a thing. When the usual time has passed and nothing new has come, it asks whether there is any left; it never writes anything off by itself.
- What you order instead of buying in a shop has a list of its own: it comes there by itself when it runs out, and what arrives goes back into the storage.
- A photo says which one exactly to buy. The shopping mode shows only the list, large, and ticks work without a network.
- A week's menu with its own number of portions for every dish; "cooked" takes the food out. What to eat first stands beside it.
- Recipes through an AI assistant of your choice: LifeBase gives a request with what is at home and reads the answer.
- One storage for everybody at home, by a one-time link.

**Errands** (personal data)
- Errands with or without a label: home, car, papers or one of your own with its sign. One errand can have several.
- Today with what was not done in time, plans day by day, and each label as a list of its own.
- What repeats: by days, weeks, months, years, or counted from when it was done; the next one comes by itself.
- A checklist, three levels of importance, templates, and a list of errands told to an AI assistant of your choice in your own words.
- An errand may last from one time until another. Work and a course can "only take up time": there is nothing to mark, and the plan goes around these hours.
- An errand can be given to a friend, who takes it or says no.

**The plan of the day** (personal data)
- A screen of its own, one tap from Today, where the plan leads with what goes on or matters most now: the day by the hour with the items of every section: a workout, a movie, a trip to the shop, errands, work, and the free time between them with what fits into it.
- A draft of the day arranged by itself, at any hour; nothing moves until it is accepted. What was not marked is asked about.
- A tap on free time asks when to start and offers what waits. A movie goes into the plan from its card.
- A calendar by month and week with everything that repeats, items without a day, steps, and handing an item to a friend.

**Assistant**
- Connect your own AI assistant (ChatGPT, Gemini, Claude) by a link or a key and give it tasks in words: "add this statement", "move the call to Friday", "what can I cook from what is at home". It can do in your sections whatever you can; a section you switch off is closed to it.
- You choose what it may do, see everything it has changed and can disconnect it at once.
- It shows what it would delete or hand to a friend, and does it only after your "yes".
- Uses the same API as the apps, with confirmation for bulk actions and an operation log.

**Accounts**
- Sign-in with Google; no passwords are stored. A privacy policy and terms of use in both languages.
- A short first-visit setup (name, avatar, language, theme, sections) that can be skipped.
- Profile: display name, a unique nickname others see, avatar (a default picture or your own photo), language, light or dark theme, and the sections you use; changes save at once.
- Each user turns on the sections they need; the menu and the home page show only those.
- Account deletion with a 30-day grace period, cancelled by signing in again.
- Feedback from the profile: a problem or an idea with up to three photos reaches the operator as a letter.
- Sessions can be ended at once: signing out or disabling a user takes effect immediately.

**Friends**
- Members add each other by the exact nickname or from the people they already share something with. Whoever joins by a member's link is their friend at once. A refusal is not reported to whoever asked.
- One list for the whole portal: friends are offered where people are invited to a watchlist.

**Installable app (PWA)**
- Installs to the home screen on Android and iOS or as an app on a computer and opens without the browser's address bar; the profile starts the installation or shows what to press on your device.
- Without a network the last loaded data stays readable, and a workout can be started, ticked off and finished; the changes are sent once the network is back.
- The screen stays on during a workout; a rest's end beeps and vibrates where the phone allows it, also with a notification when the app is in the background on Android.
- New versions download in the background and are offered with a "Reload" banner, never in the middle of a workout. Versions follow SemVer, with release notes; the profile shows the website's and the server's version.

**Two languages**
- English and Russian interface; each user picks a language in their profile.
- The API is language-neutral: it returns data and codes, clients translate them.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        Web[Web PWA]
        Android[Android]
        iOS[iOS]
        Bot[Telegram bot and assistant]
    end
    Web --> API
    Android --> API
    iOS --> API
    Bot --> API
    API[Backend API /api/v1<br/>FastAPI] --> DB[(Database<br/>SQLite → PostgreSQL)]
    API --> TMDB[TMDB API]
```

- **One API for all clients.** Business logic lives in the backend; clients only display data and send requests.
- **API versioning** from day one, with an up-to-date OpenAPI schema for generating clients.
- **Sign-in with Google** (OpenID Connect), no own passwords; httpOnly cookies for the web, access and refresh tokens for mobile clients.
- **Ready to scale:** a stateless backend, UUID keys (records can be created offline), indexes and pagination, a path to PostgreSQL.
- **Simple operations:** one VPS, Docker Compose, Caddy for HTTPS; the project lives on a subdomain behind the server's shared Caddy ([infra](https://github.com/Pcinnabon/infra)).

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech stack

| Layer | Technologies |
|---|---|
| Backend | Python 3.14, FastAPI, SQLAlchemy 2, Alembic, Pydantic, PyJWT, httpx2 |
| Database | SQLite (ready to move to PostgreSQL) |
| Web | React, TypeScript 7, Vite, Tailwind CSS, shadcn/ui, Recharts, React Router, TanStack Query, API client generated by orval, PWA |
| Tests | pytest with coverage (pytest-cov, pytest-xdist), Vitest, Playwright (the website in WebKit, screenshots of the design system showcase) |
| Code quality | pre-commit, ruff, mypy (strict), oxlint (type-aware), Prettier, gitleaks |
| Deployment | Docker Compose, Caddy |
| External services | TMDB API, Claude API (assistant) |
| Mobile clients | Native Android and iOS design and development are deferred |

## Security and privacy

- No passwords are stored: users sign in with Google (OpenID Connect with state, nonce and PKCE). Registration is configurable (allow-list, invite-only or open) and closed by default.
- Sessions: short-lived access tokens, refresh tokens stored only as hashes and replaced on every use (reuse of a stolen token ends the session), httpOnly cookies and CSRF protection for the web.
- Personal data is isolated per user, shared lists are visible only to their members; isolation is covered by automated tests.
- The repository contains no secrets and no real data: configuration comes from environment variables, demo data lives in `seed/`.
- Secrets are used only by the backend; clients contain no keys.
- Every commit is scanned for leaked keys (gitleaks pre-commit hook, GitHub secret scanning).
- The assistant has limited permissions, bulk and irreversible operations require confirmation, all actions are logged.
- Invites are one-time, expire and are stored only as hashes; sign-in, uploads, invites and search are rate-limited.
- Regular encrypted off-server backups.

## Roadmap

[Current stage and step](ROADMAP.md)

## Getting started

Requirements: [Git](https://git-scm.com/), [Python 3.14](https://www.python.org/downloads/) (3.12 is the minimum) and [Node.js 26](https://nodejs.org/) (the website). Commands are for Windows PowerShell and run from the repository root; Linux/macOS commands are below.

```powershell
# 1. Get the code
git clone https://github.com/Pcinnabon/LifeBase.git
cd LifeBase

# 2. Virtual environment and dependencies
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
npm ci --prefix web

# 3. Git hooks (secret scan, lint, tests before push)
.\.venv\Scripts\python.exe -m pre_commit install

# 4. Optional: local settings (the defaults work without it)
Copy-Item .env.example .env

# 5. Create the local database (SQLite in data/)
.\.venv\Scripts\python.exe -m alembic -c backend\alembic.ini upgrade head

# 6. Run the tests (the second command also reports test coverage, as CI does)
.\.venv\Scripts\python.exe -m pytest backend -n 8
.\.venv\Scripts\python.exe -m pytest backend -n 8 --cov --cov-config=backend/pyproject.toml
npm --prefix web run coverage
# the built website in WebKit (once: npx --prefix web playwright install webkit)
npm --prefix web run e2e
# screenshots of the design system showcase, in Docker (Docker Desktop running)
npm --prefix web run showcase:docker

# 7. Start the server (Ctrl+C to stop)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload

# 8. In a second terminal: start the website (Ctrl+C to stop).
#    Optional website settings: copy web/.env.example to web/.env.local
npm --prefix web run dev
```

Then open:
- http://127.0.0.1:8000/api/v1/health — should return `{"status":"ok","app":"LifeBase"}`
- http://127.0.0.1:8000/docs — interactive API documentation
- http://localhost:5173 — the website (development server; it forwards `/api` to the backend, so http://localhost:5173/api/v1/health works too)

<details>
<summary>Linux / macOS</summary>

```bash
git clone https://github.com/Pcinnabon/LifeBase.git && cd LifeBase
python3.14 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
npm ci --prefix web
.venv/bin/python -m pre_commit install
cp .env.example .env  # optional
.venv/bin/python -m alembic -c backend/alembic.ini upgrade head
.venv/bin/python -m pytest backend -n 8
.venv/bin/python -m uvicorn app.main:app --app-dir backend --reload
npm --prefix web run dev  # in a second terminal
```
</details>

Useful commands:
- All checks on all files: `.\.venv\Scripts\python.exe -m pre_commit run --all-files`
- After changing the API: `.\.venv\Scripts\python.exe scripts\export_openapi.py`, then `npm --prefix web run api:generate` (updates `docs/api/openapi.json` and the website's API client)
- Sign in to the local website without Google as a made-up test user (created on first use, `tester@example.test` by default): `.\.venv\Scripts\python.exe scripts\dev_sign_in.py`, then paste the printed line into the browser console on the local website
- Made-up demo data (people, watchlists, entries, ratings) in the local database, with your own account added to the demo watchlists: `.\.venv\Scripts\python.exe scripts\load_demo.py --member you@example.test`
- Import a watchlist from a JSON file (format at the top of `backend/app/cli/import_watchlist.py`): `.\.venv\Scripts\python.exe scripts\import_watchlist.py <file> --dry-run`
- New migration after changing models: `.\.venv\Scripts\python.exe -m alembic -c backend\alembic.ini revision --autogenerate -m "description"`

### Managing users and signing in

Who can sign up is set by `REGISTRATION_MODE`: `allowlist` (the default: only emails an administrator added), `invite` (only with an invite link, to a watchlist or to the portal; the production server uses this) or `open`. An administrator manages access with a script (it uses the same `DATABASE_URL` as the server; apply migrations first).

```powershell
.\.venv\Scripts\python.exe scripts\manage_users.py create-admin admin@example.test --name "Admin"
.\.venv\Scripts\python.exe scripts\manage_users.py allow friend@example.test     # allow sign-up
.\.venv\Scripts\python.exe scripts\manage_users.py disable friend@example.test   # block sign-in, keep data
.\.venv\Scripts\python.exe scripts\manage_users.py list
.\.venv\Scripts\python.exe scripts\manage_users.py --help                        # all commands
```

To sign in locally, set up a Google OAuth client (a separate Google project in Testing mode is best, with your Google account as a test user) and fill in `SECRET_KEY`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env` (see `.env.example`), create yourself as admin with your Google email, start the server and the website, open http://localhost:5173 (use `localhost`, not `127.0.0.1`) and press "Sign in with Google". The website's development server forwards `/api` to the backend, so `PUBLIC_URL` is `http://localhost:5173` and the redirect URI registered in the Google client is `http://localhost:5173/api/v1/auth/google/callback`. After the first sign-in the website asks for a name, avatar, language, theme and sections (each step can be skipped); everything can be changed later on the profile page. Signing in from a phone on the same Wi-Fi does not work, because Google returns to `localhost`; that is solved by deployment with a real domain.

### Running with Docker

The same setup as on the server, on your machine: an HTTPS front in place of the server's shared Caddy, LifeBase's Caddy (the website), the backend and SQLite in a Docker volume. Needs Docker Desktop.

1. Create `.env.docker` in the repository root (excluded from Git) with the values from `.env.example`, and set `APP_ENV=production`, `PUBLIC_URL=https://localhost`, `CADDY_HSTS_MAX_AGE=0`, `COMPOSE_FILE=docker-compose.yml;deploy/compose.https.yml` (adds the HTTPS front), plus `SECRET_KEY`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
2. Add `https://localhost/api/v1/auth/google/callback` to the redirect URIs of the Google client.
3. Start, create yourself as admin, open https://localhost:

```powershell
docker compose --env-file .env.docker up --build -d
docker compose --env-file .env.docker exec backend python scripts/manage_users.py create-admin admin@example.test --name "Admin"
docker compose --env-file .env.docker logs -f            # logs (Ctrl+C stops watching)
docker compose --env-file .env.docker down               # stop; the data volume is kept
```

Caddy issues its own certificate for `localhost`, so the browser warns about it once; continue to the site (or trust Caddy's local root certificate). Migrations run automatically before the backend starts.

## Repository layout

```
backend/    API, models, migrations, tests, Dockerfile
web/        web app (PWA)
deploy/     Caddy configuration, the web image, Compose overrides and LifeBase's server jobs (docs/OPERATIONS.md)
design/     design tokens of every client
mobile/     Android and iOS apps (later; now their Compose theme)
seed/       demo data
docs/       documentation
scripts/    utility scripts
```

## About development

The project is developed with the help of AI coding agents, Claude Code and OpenAI Codex, working under the same rules ([AGENTS.md](AGENTS.md)). Architecture decisions are made by the author; code is covered by automated tests, and every change is automatically checked for secrets.
