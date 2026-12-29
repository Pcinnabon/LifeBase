# LifeBase

A portal for personal and shared use: watchlists shared by invitation and personal workout tracking with charts and statistics. The real deployment serves a small group (2-10 people), but as a portfolio project the design must scale to thousands of users. One backend with a versioned API serves a web app (PWA) and, later, native Android and iOS apps and an assistant that manages data with plain-language commands.

This file holds only what every session needs, for every coding agent (Claude Code and OpenAI Codex). Everything else is read when a task needs it. It has a size limit, checked by a test: Codex silently cuts project rules after 32 KiB. New details go to the documents and skills below, not here.

## First: what kind of request is it
- **A question, research, advice, a small check.** Answer it directly. Skip the session start routine, the roadmap, the backlog and the product notes. Open only the document or code the answer needs.
- **Work that changes the project** (a roadmap step, a feature, a fix, a review of a stage). Invoke the skill `session-and-roadmap` first, then read what the table below names for the task.
- A question that turns into work switches to the second kind at that moment, before the first change.

## What to read for a task
Read the named source **before** starting that kind of work, and only that one. Skills live in `.agents/skills/<name>/SKILL.md`.

| Task | Read first |
|---|---|
| Start or continue a roadmap step, plan a stage, ask product questions, finish a step | skill `session-and-roadmap`, [ROADMAP.md](ROADMAP.md) from fetched `origin/main` |
| Branch, commit, push, pull request, CI, merge, hand over unfinished work | skill `pr-flow` |
| Create, take or close an issue, the project board | skill `github-issues` |
| Add or change an endpoint, model, migration or error code | skill `new-endpoint`, then the matching part of [data-model.md](docs/architecture/data-model.md) and [api.md](docs/architecture/api.md) |
| After changing an endpoint that touches personal or shared data | skill `isolation-review` (in Claude Code the subagent `isolation-reviewer`) |
| Backend behaviour, settings, database | [backend.md](docs/architecture/backend.md) |
| Website pages, session, offline work, translations | [web.md](docs/architecture/web.md) |
| Mockups, a new or changed screen, components, tokens, showcase | skill `web-design`, [design.md](docs/architecture/design.md) |
| Service worker, manifest, installation, Caddy headers | skill `pwa-check` |
| Sign-in, access, secrets, privacy, uploads, logs | [security.md](docs/architecture/security.md) |
| Run, test, lint, migrate, demo data, Docker, Git hooks, rules for agents' own files | [DEVELOPMENT.md](docs/DEVELOPMENT.md) |
| Add or replace a dependency or technology | [stack.md](docs/architecture/stack.md), [decisions.md](docs/architecture/decisions.md) |
| CI jobs, versions, GitHub settings | [deployment.md](docs/architecture/deployment.md) |
| Deploy, roll back | skill `deploy-release`, [OPERATIONS.md](docs/OPERATIONS.md) |
| Review members' feedback | [OPERATIONS.md](docs/OPERATIONS.md), section 5 |
| The Wiki, after a merge that changed the stack, commands or operations | skill `wiki-update` |
| Where something is in the repository | the map in [ARCHITECTURE.md](docs/ARCHITECTURE.md) |

## Language
- Everything in the repository is in English: code, comments, configs, commit messages, PRs, issues, documentation, this file. The `english-only` hook rejects Cyrillic outside its listed exceptions (Russian translations, `README.ru.md`, `seed/`, mockup copy).
- Conversation with the author is in Russian. The GitHub Wiki is in Russian too.
- `README.md` and `README.ru.md` change together.
- The interface is in English and Russian. UI text lives in translation files, never in components. The API returns data and codes, never UI phrases.

## Architecture rules that always hold
- All business logic lives in the backend behind one API (`/api/v1`) used by every client; clients only display data. No web-only endpoints. API changes stay backward compatible.
- The committed OpenAPI schema and the generated client are always current.
- The backend is stateless; every list is paginated and indexed; code stays compatible with PostgreSQL. Still no microservices, queues or orchestrators, and a dependency is added only when needed.
- Primary keys are UUIDs, personal and shared tables have `updated_at`, points in time are UTC, units are kg, meters and seconds.
- Names, addresses, domains, limits and access lists come from configuration and user profiles, never from code.
- Colours, sizes and durations come from the design tokens and shared components.

## Security and privacy
- The repository is public. No secrets, real data, people's names, server addresses or the domain in code, tests, docs, issues, PRs or the Wiki. Examples use made-up data from `seed/`. Real data, product notes, drafts and PR description files live in `private/` (excluded from Git) or the session scratchpad.
- Every query for personal data is filtered by the signed-in user, shared data by membership. Every endpoint with such data has a test that user B cannot read or change user A's data.
- Every endpoint requires sign-in; making one public is a decision of the author.
- Secrets come only from the environment and are used only by the backend. A secret that reached a commit is compromised: it is rotated, not just removed.
- TMDB data is kept at most 6 months and never used with AI applications.

## Git
- Never commit or push to `main`, never force push, never use `--no-verify`. `main` changes only through a pull request with green CI.
- **The agent merges a pull request only after the author's explicit "yes" for that specific PR.** The permission does not carry over to the next one.
- Never switch the branch of a busy checkout; use a separate worktree.
- Before every commit check the changes for secrets and personal data, and that every staged file belongs in the public project (`git diff --cached --stat`). When unsure, ask the author.
- PR titles follow Conventional Commits. Commits by an agent end with a `Co-Authored-By:` trailer naming it.
- Deploy only when the author asks for it.

## Working rules
- Small steps, one feature at a time. A task is done when the code runs, tests pass, access rights are verified, the changes contain no secrets or personal data and are committed.
- Every endpoint and every piece of business logic is covered by tests; tests are run before finishing.
- Irreversible actions (deleting data, migrations that lose data, server changes, spending money) and anything that breaks the security principles above are agreed in advance.
- Product decisions belong to the author: ask, never assume. Ask with a questionnaire the author answers by clicking, never with a list to answer by typing codes like "1A 2B". If at least one question is about something visual, make a browser questionnaire with screenshots or live animations of every option. Otherwise use the chat's own form with options. How: skill `session-and-roadmap`, "Questionnaires".
- Knowledge lives in the repository, not in a chat: a decision that outlives the session goes to the matching document, skill or issue. When structure, stack or agreements change, that document is updated in the same PR.
- A new idea or a found bug becomes a GitHub issue at once.

## Context and cost
- Every request sends the whole context again. Read only relevant files and sections, request specific fields and short log excerpts, expand on failure or doubt. Search a long document for its heading instead of reading it whole.
- Check pages through text; use screenshots only for the look. Batch independent tool calls.
- One session per roadmap step. An unrelated question is cheaper in a new session than at the end of a long one.
- Keep project tasks sequential. Delegate simple, well-defined subtasks to a less expensive model when the savings justify the overhead; the coordinating agent verifies the result.
