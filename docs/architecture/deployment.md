# Delivery and deployment

Part of the [architecture map](../ARCHITECTURE.md). ✅ implemented · 🚧 partly implemented · 🗓️ designed, not implemented yet.

## Delivery pipeline

```mermaid
flowchart LR
    Dev[Change on a branch] --> Commit{git commit}
    Commit -->|pre-commit hooks:<br/>gitleaks, ruff, mypy,<br/>english-only, file hygiene| Push{git push}
    Push -->|pre-push hook: tests| PR[Pull request]
    PR --> CI[CI on GitHub:<br/>lint, mypy and tests 3.12 and 3.14,<br/>website checks and build,<br/>gitleaks full history]
    CI -->|all green| Review[Author approves]
    Review --> Merge[Squash merge into main]
```

After a merge, two workflows run on `main`: **Release images** builds the backend and web images of the commit (`sha-...` tags), and **Release Please** keeps a release pull request with the next SemVer version (`version.txt`, `CHANGELOG.md`) from the Conventional Commit titles of merged PRs (checked by the `PR title` workflow); merging that pull request tags `vX.Y.Z` and creates a GitHub Release. The release pull request's checks are started by the Release Please workflow itself, since changes made with a workflow's token start no other workflows. Squash merges take the PR title as the commit title, so every change in `main` carries its type.

Each layer catches problems as early and as cheaply as possible:

| Layer | Where | What it checks |
|---|---|---|
| pre-commit hooks | Developer machine, on commit | Secrets (gitleaks), lint and format (ruff; oxlint and Prettier for the website), strict type check (mypy; TypeScript for the website), English-only text, line endings, large files |
| pre-push hook | Developer machine, on push | Backend and website tests |
| Push protection | GitHub, on push | Known secret formats |
| CI | GitHub Actions, on every PR | All hooks on all files, type check and tests on the minimum and current Python, with a coverage threshold on the current one; website format, lint, type check, tests (Vitest) with a coverage threshold, build and size budget; design tokens matching the generated CSS and Kotlin, and the Compose theme compiled; the built website in WebKit with an iPhone's screen (Playwright); screenshots of the design system showcase in WebKit and Chromium; secret scan of the full history |
| Branch protection | GitHub, on merge | `main` changes only through a PR with all CI checks green, also for the owner |

Two coding agents work on the repository, Claude Code and OpenAI Codex, under the same rules: `AGENTS.md` holds them (`CLAUDE.md` imports it), the step-by-step skills and the hooks live once in `.agents/`, and each agent gets only thin pointers (`.claude/`, `.codex/`). The agent hooks stop a commit or push to `main` and any force push before the command runs; the Git hooks, CI and branch protection above apply to every agent the same way. Unfinished work passes from one agent to the other as a draft PR with a status block in its description, never through a chat.

Supporting decisions: CI has read-only permissions and pins third-party actions to commit SHAs; Dependabot proposes dependency updates weekly; secret scanning watches the public repository.

## GitHub settings, CI and versions
- The repository is public on GitHub, in an organization that holds the projects of the shared server together with the `infra` repository (the shared Caddy and server setup). Enabled: secret scanning, push protection, Dependabot alerts and security updates, automatic deletion of merged branches.
- `main` is protected by GitHub (also for the owner): changes only through a PR, the 9 required checks must pass (the 8 CI jobs and the PR title check), no force pushes or deletion. Required checks are matched by job name: when a job in `ci.yml` is renamed, added or removed, update the branch protection (`gh api -X PUT repos/<owner>/<repo>/branches/main/protection`) in the same PR, otherwise every PR waits forever for the old check.
- `main` changes only through pull requests; never commit or push to `main` directly. An agent hook (`.agents/hooks/block_main_changes.py`, registered for Claude Code in `.claude/settings.json` and for Codex in `.codex/hooks.json`, tested in `backend/tests/test_block_main_changes_hook.py`) blocks commits, merges and pushes aimed at `main` and every force push before the command runs (in Claude Code for both the Bash and the PowerShell tool), in the repository the command works in (`cd`, `git -C`; the Wiki, which has no pull requests, takes commits directly); personal permission rules live in `.claude/settings.local.json` and the Codex user configuration, which stay out of Git. GitHub branch protection rejects such pushes for every agent anyway.
- **The agent (Claude Code or Codex) performs the merge into `main`, not the author manually, but only after the author explicitly answers "yes" to the question about merging that specific PR.** Permission covers one PR and does not carry over to the next.
- **The step-by-step procedure** (branch names, commit checks, opening the PR, waiting for CI without polling, the test-plan checklist, merging with `gh pr merge <number> --squash --delete-branch`) lives in the project skill `.agents/skills/pr-flow/SKILL.md`. Use it whenever you branch, commit, push, open a PR, wait for CI or merge. Two rules never change: never commit or push to `main`, and merge only after the author's explicit yes for that PR.
- CI (`.github/workflows/ci.yml`, GitHub Actions) runs on every PR and every push to `main`: lint (all pre-commit hooks except gitleaks), type check and tests on Python 3.12 and 3.14 (one process per processor core, the coverage threshold on 3.14), the website (format, lint, type check, tests with a coverage threshold, build), the built website in WebKit and the design system screenshots (both in the same digest-pinned Playwright image with preinstalled browsers and system libraries), gitleaks over the full history. A PR is merged only with green CI. Actions are pinned to commit SHAs; the workflow has read-only permissions.
- **PR titles follow Conventional Commits** (`feat: ...`, `fix(web): ...`, `docs: ...`, `!` after the type for a breaking change), checked by `.github/workflows/pr-title.yml`: the squash merge makes the title the commit message in `main` (a repository setting: the PR title also for a single-commit PR), and it decides the next version.
- **Versions (SemVer):** release-please (`.github/workflows/release-please.yml`, `release-please-config.json`) keeps one release PR open with the next version in `version.txt` and `CHANGELOG.md` (below 1.0 `feat` raises the minor version, `fix` the patch version). Merging it (the same rule: the author's yes) tags `vX.Y.Z` and creates a GitHub Release. Release Please uses a GitHub App installed only on this repository (variable `RELEASE_APP_CLIENT_ID`, Actions secret `RELEASE_APP_PRIVATE_KEY`, read/write Contents, Issues and Pull requests) so normal PR checks run automatically. PRs opened or updated with `GITHUB_TOKEN` require workflow approval. Images keep their `sha-...` tags; `scripts/deploy.py --release vX.Y.Z` deploys the commit of a version. The backend reports its version and build in `GET /health`, the website shows both in the profile's "About the app". Future Android and iOS apps take the same version with their own build numbers.
- Dependabot (`.github/dependabot.yml`) opens weekly PRs for pip, npm (`web/`), Docker base images and GitHub Actions updates (minor and patch grouped). They go through the same CI and merge rule. Pre-commit hook versions are updated manually with `pre-commit autoupdate`.

## Deployment ✅

One VPS running Docker Compose (`docker-compose.yml`). The same file runs locally in Docker Desktop, which is the rehearsal for every release; there is no separate staging server.

```mermaid
flowchart LR
    User[Browser / app] -->|HTTPS 443| Edge
    subgraph Server[One VPS]
        Edge[shared Caddy<br/>infra repository<br/>HTTPS, routing by host] -->|LifeBase host| Caddy
        Edge -->|other host names| Other[other projects]
        Caddy[caddy<br/>headers,<br/>website files] -->|/api/*| Backend[backend<br/>uvicorn, FastAPI]
        Migrate[migrate<br/>runs once per release] --> Data
        Backend --> Data[(data volume<br/>SQLite + uploaded files)]
    end
```

- ✅ **Images.** `backend/Dockerfile` (Python, the application, migrations and `manage_users.py`, running as an unprivileged user) and `deploy/caddy/Dockerfile` (builds the website with Node.js, then keeps only the static files in a Caddy image). `.dockerignore` keeps `.env` files, `data/`, `private/` and local tools out of every image.
- ✅ **Subdomains.** The server hosts several projects on subdomains of one domain: the bare domain is the author's own site, LifeBase has its own subdomain, a later demo gets another. One shared Caddy from the [infra](https://github.com/Pcinnabon/infra) repository owns ports 80 and 443, obtains every certificate and forwards each host name over the Docker network `edge` to the project's own Caddy (`deploy/compose.edge.yml` joins LifeBase with the alias `lifebase-web`). LifeBase publishes no ports and keeps its own headers and routing, tested here. Sibling subdomains share cookies set for the parent domain, so LifeBase's cookies are `__Host-` cookies over HTTPS: the browser accepts them only from LifeBase's own host. Locally `deploy/compose.https.yml` puts a small Caddy at `https://localhost` in the shared Caddy's place, so the rehearsal has the same two layers.
- ✅ **Caddy** of LifeBase speaks plain HTTP inside Docker behind the HTTPS front (it keeps the client address and scheme the front sends), forwards only `/api/*` and the addresses of assistants (`/mcp`, `/oauth/*`, `/.well-known/oauth-*`) to the backend (so its `/docs` stays private), serves the website with browser routing, and adds security headers: HSTS (`CADDY_HSTS_MAX_AGE`, 0 locally), a strict Content Security Policy (own scripts only; the service worker and the manifest from the own origin only), no framing, no MIME sniffing, a limited referrer and permissions. Request bodies over 6 MB stop at Caddy. Built assets are cached for a year (their names change with content), `index.html`, the service worker and the manifest are revalidated on every visit, so a release reaches users at once (an installed app then offers the new version).
- ✅ **Migrations** run in a one-shot `migrate` container; the backend starts only after it succeeds, so several backend instances never migrate at once.
- ✅ **Backend** runs one uvicorn process (SQLite has one writer), is not published on the host, and trusts the forwarded headers of Caddy on the private Compose network, so logs see the real client address and scheme. A Docker health check calls `/api/v1/health`; Caddy starts once the backend is healthy.
- ✅ **Configuration.** One env file next to `docker-compose.yml` (`.env` on the server, `.env.docker` locally, both outside Git). Compose passes each backend setting by name (a test checks the list against `Settings`), so nothing else in the file reaches a container. Website settings (`VITE_*`) are build arguments. Containers default to `APP_ENV=production`, which refuses to start without the security settings.
- ✅ **Data** lives in the `data` volume (database and uploaded files), the one thing backups must cover. Container logs are capped at 3 x 10 MB each.
- ✅ **Server.** A VPS in Europe (2 vCPU, 4 GB) with Ubuntu LTS; the domain's DNS points to it directly (no proxy in front, the shared Caddy holds the certificates). Hardening: SSH by key only (no passwords, no root), a firewall that admits only SSH (rate limited), HTTP and HTTPS, daily automatic security updates with a nightly reboot when a kernel needs it. Docker publishes ports past the firewall, so only the shared Caddy publishes any. Every step and the config files live in the separate [infra](https://github.com/Pcinnabon/infra) repository, which serves several projects from this server (see Subdomains below).
- ✅ **Releases.** GitHub Actions builds both images on every change to `main` and pushes them to GitHub Container Registry, tagged with the commit; the server never builds. `scripts/deploy.py` (run by hand from the administrator's machine, so the server key never goes to GitHub) copies the Compose files, records the release tag on the server and restarts the containers; deploying an older tag is the rollback. A systemd timer runs the daily purge of deleted accounts. Details: [docs/OPERATIONS.md](../OPERATIONS.md).
- ✅ **Backups.** Daily, encrypted on the server by restic and sent to a private Cloudflare R2 bucket (another company than the hosting provider); about three months of snapshots; the token is limited to that bucket and the server's addresses; the encryption password is also kept outside the server. A restore script saves the current state first, so a restore can be undone; the restore was tested on the live server. Details: [docs/OPERATIONS.md](../OPERATIONS.md), section 3.
- ✅ **Monitoring.** Healthchecks.io receives heartbeats: the server checks its own site through the public address every 5 minutes, and the daily backup and account purge report success or failure. A missing or failed heartbeat alerts the administrator in Telegram; a dead server is noticed because its heartbeats stop. Logs are size-capped. Details: [docs/OPERATIONS.md](../OPERATIONS.md), section 4.

If the load ever grows, the steps are PostgreSQL and more backend containers behind the same proxy, which the stateless backend allows. There are no microservices, queues or orchestrators: one backend serves thousands of users.
