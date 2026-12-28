# Security and privacy

Part of the [architecture map](../ARCHITECTURE.md). ✅ implemented · 🚧 partly implemented · 🗓️ designed, not implemented yet. The rules every change follows are in "Rules"; the short list that is always in force is in [AGENTS.md](../../AGENTS.md#security-and-privacy).

## Rules

### Authentication and access

- No own passwords: users sign in with Google (OpenID Connect with state, nonce and PKCE). The portal stores no passwords.
- The registration mode comes from configuration: `allowlist` (only emails added by a script; the default), `invite` (only with a valid invite, to a watchlist or to LifeBase) or `open` (anyone with a provider account). The real deployment uses a closed mode. The first admin is created by a script; the same script disables a user and revokes all their sessions.
- Shared data is accessible only to members of the list; invites are one-time, expire, and are stored as hashes.
- Who is registered is not disclosed: a member is found only by the whole nickname, by the owner of a watchlist, a limited number of times per hour. A visitor with a link learns the nickname of its sender and nothing else.
- Refresh tokens are stored only as hashes, rotate on every refresh and can be revoked. Presenting an already replaced refresh token revokes the whole session (a copy was stolen); the web client therefore refreshes one request at a time.
- Cookies have httpOnly, Secure and SameSite flags; over HTTPS their names carry the `__Host-` prefix (Path `/`, no Domain), so other projects on sibling subdomains cannot plant or overwrite them (`cookie_name` in `backend/app/core/security.py`). CSRF: every data-changing request (POST, PUT, PATCH, DELETE) that carries session cookies must have an `Origin` (or `Referer`) matching `PUBLIC_URL` (`backend/app/core/csrf.py`); requests with an `Authorization` header are not checked. Traffic is protected by HTTPS.
- Personal data is isolated by `user_id`; automated tests verify that other users' data is inaccessible. Tests use the `user_a` / `user_b` fixtures (or `sign_in(email)`) from `backend/tests/conftest.py`: every new endpoint with personal or shared data gets a test that user B cannot read or change user A's data. After adding or changing an endpoint that touches personal or shared data, run the read-only isolation review (skill `isolation-review`, `.agents/skills/isolation-review/SKILL.md`; in Claude Code the subagent `isolation-reviewer`); it reports queries missing the user or membership filter and endpoints without a user B test.

### Secrets and configuration

- Secrets (API keys, tokens, passwords) are never stored in the repository. They come from environment variables. `.env` is excluded from Git; `.env.example` lists the required variables with made-up values (a test checks it matches the `Settings` fields); CI uses GitHub Actions secrets.
- Secrets are used only by the backend. Web, Android and iOS clients contain no keys; mobile signing keys are stored outside the repository.
- User names, addresses, domains, Telegram IDs and access lists come from configuration or user profiles, not code.
- Security does not rely on closed source: no default passwords, server parameters come from configuration.
- Secret settings are `SecretStr` (hidden in logs and output). With `APP_ENV=production` the server refuses to start unless `SECRET_KEY` (32+ characters), the Google client and an `https://` `PUBLIC_URL` are set; the error names the missing settings, never their values. Empty values in `.env` mean "not set".
- Leaks are prevented by automated checks: the gitleaks pre-commit hook (blocks the commit), GitHub secret scanning and push protection. A secret that reached a commit is considered compromised and must be rotated; removing it from history is not enough.

### Data

- Real data lives only in the database on the server. The repository has no databases, dumps, backups, logs or exports of real data.
- Examples, tests, documentation and screenshots use made-up demo data from `seed/`. Real data for import lives in `private/`, excluded from Git.
- Backups are encrypted, stored off the server and outside the repository; restore is tested.
- The repository is already public, so the history is checked continuously: gitleaks scans the full history in CI, and every change is checked for personal data before commit.

## How it is implemented

- No own passwords: users sign in with Google. Registration is configurable (`allowlist`, `invite`, `open`) and closed by default; the first admin is created by a script. Disabling a user revokes all their sessions. Refresh tokens rotate; data-changing cookie requests pass a CSRF check. ✅
- Uploaded avatars (`services/avatars.py`): only JPEG, PNG or WebP recognized by content (Pillow), up to 5 MB and 50 million pixels (a small file can describe a huge image); stored as a centered 512x512 WebP rebuilt from the pixels, so the photo's metadata (location, camera) is dropped. The picture is served without sign-in by an address containing a random token (`GET /api/v1/avatars/{token}`, the only public endpoint with user data, agreed with the author): the API gives the address only to people allowed to see the user, and a new upload or removal makes the old address stop working. ✅
- Photos of things at home (`services/storage/photos.py`): the checks and the rebuilding of avatars, but never public: `GET /api/v1/storage/photos/{token}` answers only a signed-in member of the household the item belongs to, and 404 to everybody else, also to a former member. The website draws a photo anew before sending, so where it was taken does not leave the device. ✅
- Bank statements (`services/expenses/statements.py`): only a PDF up to 10 MB, read within the request with limits on its pages and seconds (the framework keeps a body over 1 MB in a temporary file until the request ends), by a limited number of tries per user and hour, and dropped; Caddy lets a body of that size through at three addresses only. A password of a file is never asked for. Lines that could not be read go back to the member in the answer, never into the database or the logs; the loggers of the PDF library are silent, because they quote a damaged file. A template of a bank and an assistant's answer are data of fixed fields, never code. ✅
- Feedback (`services/feedback.py`): photos pass the same checks as avatars, lose their metadata and are never served by an endpoint; the website already draws them anew before sending, so the place of a photo does not leave the device. The letter carries the display name and the nickname, never the email. The log names a failed letter by the message's id and the error code, without its text or addresses. The mail password belongs to the server's environment only and can do nothing but send. The privacy policy names all of it, including the review with an AI assistant. ✅
- Device permissions (`Permissions-Policy` in `deploy/caddy/Caddyfile`): the camera only for our own pages, to read the QR code of a receipt and bar codes; the picture is read on the device, never recorded or sent, and the camera is off once the window or the page closes. Microphone, location and payments stay closed.
- Logs (`core/log_setup.py`, `deploy/caddy/Caddyfile`): the backend's access log and Caddy's replace one-time secrets in addresses (invite tokens, Google's `code` and `state`, also in `Referer` and redirect `Location` headers) and private words (what is looked for, `q` and `name`; the shop or person a question of Expenses is about, `key`; the wishes for recipes, `wishes`) with `REDACTED`. A refused sign-in is logged with its error code, the registration mode and whether an invite came with it, never the email. ✅
- Rate limiting stores client addresses only as SHA-256 hashes keyed with `SECRET_KEY` (`sign_in:ip:<hash>`), for at most two days; the privacy policy says so. ✅
- Users delete their own accounts with a grace period (`services/account_deletion.py`): the request (confirmed by typing the account's email) schedules the deletion `ACCOUNT_DELETION_GRACE_DAYS` ahead and ends every session; signing in again before that day cancels it (one conditional update, so it cannot race with the purge; the website then says so), and a session left from before may only read the profile, cancel or sign out; a daily `manage_users.py purge-deleted` deletes due accounts. Every table with personal data references `users` with `ON DELETE CASCADE`, and a test checks generically that no such table keeps a purged user's rows, so new tables are covered automatically. Copies in encrypted backups disappear as old backups expire. ✅
- Shared watchlists are visible only to their members; invites are one-time, expire and are stored as hashes. ✅
- Personal data is isolated by `user_id`, and tests verify that one user cannot read another user's data. Every endpoint with personal or shared data has a test with two signed-in users (`user_a`, `user_b`) showing that one cannot read or change the other's data. ✅
- Secrets exist only in the server environment and in GitHub Actions secrets; clients contain none. A leaked secret is rotated, not just deleted from history.
- Real data lives only in the server database and in `private/` for import; examples, tests and screenshots use made-up data from `seed/`.
- 🗓️ The assistant uses a separate account with limited permissions, asks for confirmation before bulk or irreversible actions, and logs every operation.
- Backups are encrypted, stored off the server, and restores are tested (see [Deployment](deployment.md#deployment-)). ✅
