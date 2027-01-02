# LifeBase architecture

This document is a map of the project: what each part is responsible for and why it is built this way. Day-to-day rules and conventions live in [AGENTS.md](../AGENTS.md); setup instructions are in the [README](../README.md#getting-started).

> **Status legend.** ✅ implemented · 🚧 partly implemented · 🗓️ designed, not implemented yet. The backend, the delivery pipeline, authentication (Google sign-in, sessions, profile, avatars, account deletion), the website's foundation (welcome screen, onboarding, profile, navigation built from the enabled sections), the Docker setup, the production server (releases, backups, monitoring), the Watchlist section (shared watchlists, invites and invitations, TMDB, the website's pages, import), the Workouts section (programs, logged workouts, missed days, statistics, the program editor), the Health section (body weight and its goal), the Expenses section (statements, receipts, products) and the Storage section (food at home, shopping, the menu, recipes) exist; the website installs as a PWA, shows the last loaded data offline and logs workouts without a network.

## 1. Overview

LifeBase is a portal for personal and shared use. The real deployment serves a small group of people, but the design must scale to thousands of users. Six sections and the plan that joins them:

- **Watchlist** (shared by invitation): users create watchlists of movies, series, cartoons and anime and invite others into them; the status is shared within a watchlist, ratings are personal.
- **Workouts** (personal): several training programs at once, each on its own days, from a morning routine to a strength plan, logged workouts with timers, missed days and statistics.
- **Health** (personal): body weight with an optional goal, a chart and the history.
- **Expenses** (personal, ✅): bank statements and fiscal receipts turned into spending by category and by product; it learns from each member's answers.
- **Home and kitchen** (`storage`, of a household, ✅): what is at home, what to buy, what to order and what to cook; a receipt of Expenses fills it.
- **Errands** (`personal`, ✅): what to do, by day and by label, what repeats, templates; an errand can be given to a friend.
- **The plan of the day** (personal) is not a section but a page of its own over all of them, opened from the bar of Today: the day by the hour with the items of every section, a calendar and what waits for free time. Today shows only what comes next in it.

One backend serves every client: a web app (PWA) first, native Android and iOS apps later, and an assistant that changes data from plain-language commands. The interface is bilingual (English and Russian).

Design goals, in priority order:

1. **Privacy.** Personal data is isolated per user; no secrets or real data in the repository.
2. **One source of truth.** All business logic in the backend, exposed through one versioned API.
3. **Simplicity.** One server, one database, one repository. Complexity is added only when needed.
4. **Verifiability.** Every change is checked automatically before it reaches `main`.

## 2. System context

```mermaid
flowchart LR
    subgraph Clients
        Web[Web app PWA]
        Android[Android app]
        iOS[iOS app]
        Bot[Telegram bot]
        MCP[Assistants of members<br/>MCP]
    end
    Web --> API
    Android --> API
    iOS --> API
    Bot --> API
    MCP --> API
    API[Backend API<br/>FastAPI, /api/v1] --> DB[(Database<br/>SQLite, later PostgreSQL)]
    API --> TMDB[TMDB API<br/>movie metadata]
    Bot --> Claude[Claude API<br/>language understanding]
```

| Component | Status | Responsibility |
|---|---|---|
| Backend API | ✅ authentication, profile, Watchlist, Workouts, Health, Expenses, Storage, Personal, the plan of the day | Business logic, validation, access control, persistence |
| Database | ✅ users and sessions, watchlists with their entries, workout programs, logged workouts, body weights, expenses, the storage, errands, the plan of the day | Stores all data; the only place real data lives |
| Web app (PWA) | ✅ sign-in, onboarding, profile, Watchlist, Workouts, Health, Expenses, Storage and Personal sections, installable as a PWA, the last loaded data readable offline, workouts logged offline | UI for phones and desktop, installable to the home screen |
| Android, iOS apps | 🗓️ | Native clients of the same API |
| Assistants of members (MCP) | ✅ Expenses | ChatGPT, Gemini, Claude and others a member connects; act through the API with the permissions the member gave |
| Telegram bot | 🗓️ | An entry point to the assistant; acts through the API with limited permissions |
| TMDB | ✅ | Search and metadata for titles, cached in our database |

Clients never talk to the database or to external services directly, and they hold no API keys.

## 3. Repository map

```
LifeBase/
├── README.md, README.ru.md     Project overview (English, Russian)
├── AGENTS.md                   Short rules for the coding agents and what to read for each task
├── CLAUDE.md                   Imports AGENTS.md for Claude Code, plus a few Claude Code specifics
├── .agents/                    Shared agent skills (step-by-step procedures) and hooks
├── .claude/, .codex/           Per-agent pointers: Claude Code settings, skill stubs and subagent; Codex hooks
├── .env.example                Template of environment variables (made-up values)
├── docker-compose.yml          The whole system on one machine: migrations, backend, Caddy (no published ports)
├── .dockerignore               What never enters an image (secrets, data, local tools)
├── deploy/caddy/               Caddyfile (security headers, routing) and the web image
├── deploy/compose.edge.yml     Server: joins the website container to the shared Caddy (infra repository)
├── deploy/compose.https.yml    Local: an HTTPS front at https://localhost in its place
├── deploy/server/              LifeBase's scripts and timers on the server (backups, restore, account purge, site check); see docs/OPERATIONS.md
├── .pre-commit-config.yaml     Git hooks run before commit and before push
├── ruff.toml                   Python lint and format settings
├── .gitattributes              LF line endings in the repository
├── .github/
│   ├── workflows/ci.yml        CI: lint, backend tests, website checks and size budget, the Compose theme, secret scan
│   ├── workflows/release.yml   On main: build the images and push them to ghcr.io
│   └── dependabot.yml          Weekly dependency update PRs (pip, npm, Gradle, actions, Docker)
├── backend/
│   ├── Dockerfile              Backend image (also runs migrations, manage_users and manage_feedback)
│   ├── requirements.txt        Runtime dependencies (pinned)
│   ├── requirements-dev.txt    + test and tooling dependencies
│   ├── pyproject.toml          pytest, coverage (threshold) and mypy settings
│   ├── alembic.ini             Alembic settings (ASCII only)
│   ├── app/
│   │   ├── main.py             Creates the FastAPI app, mounts public and protected routers under /api/v1
│   │   ├── core/
│   │   │   ├── config.py       Settings from environment variables
│   │   │   ├── db.py           Engine, sessions, SQLite specifics
│   │   │   ├── errors.py       ApiError and conversion of every error to the one format
│   │   │   ├── security.py     require_auth: the dependency that protects endpoints
│   │   │   └── storage.py      File storage for user uploads (a directory now, S3-compatible later)
│   │   ├── models/             SQLAlchemy models: Base, shared column types (common.py), users, sessions, watchlists and entries, programs, workouts, body weights, households, the storage, errands, friendships, the plan of the day, rate limits
│   │   ├── routers/            HTTP endpoints (health, auth, Google sign-in, avatars, watchlists, entries, labels, invites, invitations, TMDB search, programs and samples, workouts, body weights, expenses, feedback, reminders, the storage and its household, errands, friends, assistants, their tools and MCP, the plan of the day)
│   │   ├── schemas/            Pydantic request/response schemas (error format, pagination, users, auth, watchlists, entries, the program format and its former version, workouts, statistics)
│   │   ├── services/           Business logic (users, profile, avatars, account deletion, watchlists, invites, invitations and who can be found, TMDB, rate limits, local dates, programs and their versions, workouts and whose turn it is, checking an assistant's answer, statistics, body weights, uploaded pictures, feedback; expenses/: reading statements and receipts, checking them against the bank's totals, corrections by an assistant, learning from answers, the overview, statements an assistant has read; assistants/: connections of members' assistants, what they may do, their tools; household: who shares one home; friends: one list of people for every section; storage/: the journal of what is at home, receipts taken in, bar codes, shopping, recipes and the menu; errands/: who sees an errand, lists, what repeats, labels and templates, an assistant's answer)
│   │   ├── money_formats/      Words of bank statements and receipts, one file per format
│   │   ├── stock_hints/        How things are usually kept: words of printed names, units, days
│   │   ├── program_samples/    Sample programs, one file per language
│   │   ├── assistant_texts/    The requests a member gives to an assistant, one file per language
│   │   ├── letter_texts/       The labels of letters the server sends, one file per language
│   │   └── cli/                Command-line tools (manage_users, manage_feedback, import_watchlist, refresh_tmdb, load_demo, load_demo_expenses, load_demo_storage, load_demo_errands, load_demo_planner, dev_sign_in, export_openapi)
│   ├── migrations/             Alembic environment and versioned migrations
│   └── tests/                  pytest tests
├── design/mockups/            Versioned design boards of the website, reviewed before integration
├── design/tokens.json          The design tokens: colours (Material 3 roles, sections, ratings), fonts, radii, motion; the source of every client's theme
├── web/                        🚧 Website (React, TypeScript, Vite): sign-in, onboarding, profile, Watchlist, Workouts, Health, Expenses, Storage, Personal, the plan of the day
│   ├── package.json            npm scripts (dev, build, lint, format, typecheck) and dependencies
│   ├── .node-version           Node.js version (26 LTS)
│   ├── .oxlintrc.json          Lint rules (oxlint, type-aware)
│   ├── vite.config.ts          Build, dev server and test settings (coverage threshold)
│   ├── vite.showcase.config.ts The design system showcase's build (showcase/index.html into dist-showcase/)
│   ├── playwright.showcase.config.ts  Screenshot tests of the showcase (e2e-showcase/, references in __screenshots__/)
│   ├── orval.config.ts         API client generation from docs/api/openapi.json
│   ├── components.json         shadcn/ui settings (where `npx shadcn add` puts components)
│   ├── scripts/                generate-tokens.ts (CSS and Kotlin from the tokens), check-size.ts (size budget of the build), showcase-snapshots.ts (screenshot tests in Docker)
│   ├── .env.example            Build settings (VITE_*): compiled into the website, never secrets
│   ├── public/avatars/         Default avatar pictures (temporary until the author's illustrations)
│   └── src/                    Application code; tests next to the code (*.test.tsx)
│       ├── index.css           Fonts, and shadcn/ui's and Tailwind's names mapped onto the design tokens
│       ├── app.css             The website's stylesheet: index.css without the showcase's classes
│       ├── styles/tokens.css   Generated from design/tokens.json: the themes' CSS variables
│       ├── design/             The token format and its check, the CSS and Kotlin generators, the WCAG contrast test
│       ├── components/ui/      shadcn/ui components, copied into the repository and ours to change
│       ├── components/         Our own shared components (blocks and rows, fields, choices, messages, loading, pages with a drawing)
│       ├── illustrations/      One-line illustrations with their animated details
│       ├── showcase/           The design system showcase: pages, menu and settings, its texts in locales/
│       ├── auth/               Session gate, welcome screen, profile query helpers
│       ├── profile/            The profile's panels, the choice of language and theme, avatars, friends, feedback, upload limits
│       ├── watchlist/          Watchlists: the pages (all lists, a list, a title, adding, editing, settings, invitations, labels), their addresses, texts and styles; entries/ holds what titles are made of (tiles, the card, filters, quick rating, the form)
│       ├── workouts/           Workouts: today/, session/ (an open workout, its timer and result), programs/ (the list, a program, a new one, the exchange with an assistant), editor/, calendar/, stats/ and the offline outbox
│       ├── expenses/           Expenses: the overview, transactions, shops, products, questions, uploads and their corrections, banks, receipts, categories, answers
│       ├── health/             Health: the weight with its chart, records and goal, the card on Today and the question before a workout
│       ├── assistants/         Assistants of the member: the profile panel, keys, the page that connects one
│       ├── storage/            Storage: what is at home, receipts to sort, the shopping list, the menu, recipes from an assistant, the household
│       ├── personal/           Personal errands: the first page, today, plans, a label, friends, search, one errand, a new one, errands read by an assistant
│       ├── planner/            The plan of the day: the day by the hour, the calendar, items without a day, free time, the usual hours, and what of it leads Today
│       ├── timezone/           Filling the profile's time zone from the browser and the travel banner
│       ├── layout/             Page frame: bottom tabs on phones, side menu on desktop
│       ├── pages/              Pages: home summary, onboarding, profile, privacy policy and terms, placeholders
│       ├── test/               Test helpers: rendering with providers, an in-memory fake API
│       ├── theme/              Light / dark / system theme
│       ├── sections.ts         Section registry for navigation, home, onboarding, profile, empty states and setup (see docs/adding-a-section.md)
│       ├── router.tsx          Addresses of pages (React Router)
│       ├── api/  i18n/  locales/  Generated API client, translations
├── scripts/                    Entry points: deploy.py (release to the server), manage_users.py (users, allow-list, purge of deleted accounts), manage_feedback.py (review members' messages), refresh_tmdb.py (TMDB data before the 6-month limit), import_watchlist.py (a watchlist from a JSON file), load_demo.py (demo data, local only), dev_sign_in.py (a made-up test user signs in locally without Google), export_openapi.py (API schema), run_in_venv.py and run_in_web.py (hooks)
├── seed/                       Made-up demo data only
├── docs/                       This map, architecture/ (one document per topic), DEVELOPMENT.md, OPERATIONS.md, api/openapi.json (the API contract) and program-format.md (the workout program file)
├── mobile/                     🚧 Kotlin Multiplatform project of the native apps; for now designsystem/, the Compose theme (Tokens.kt generated, Theme.kt)
└── private/, data/             Excluded from Git: real import data, local notes, local database
```

## 4. Details by topic

Each topic has its own document. Open only the one a task needs.

| Document | What it covers |
|---|---|
| [stack.md](architecture/stack.md) | Every technology, its role and constraints |
| [backend.md](architecture/backend.md) | Layers, configuration, database, how each part of the API works |
| [data-model.md](architecture/data-model.md) | What the sections do, every table and its rules |
| [api.md](architecture/api.md) | API principles, readiness for mobile apps, endpoints, the assistant |
| [web.md](architecture/web.md) | Two languages, the website's pages, session, offline work, shell |
| [design.md](architecture/design.md) | Web design review, screen map, visual style, tokens, components, showcase |
| [security.md](architecture/security.md) | Security and privacy rules and how they are implemented |
| [deployment.md](architecture/deployment.md) | Hooks, CI, versions, GitHub settings, the server |
| [decisions.md](architecture/decisions.md) | Key decisions with the alternatives |

Next to them: [DEVELOPMENT.md](DEVELOPMENT.md) (commands and conventions) and [OPERATIONS.md](OPERATIONS.md) (LifeBase on the server).

## 5. Keeping this document current

Update this document and the topic documents in the same PR whenever the structure, a component's responsibility or a key decision changes, and move items from 🗓️ to ✅ as they are implemented.
