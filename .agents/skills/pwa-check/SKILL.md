---
name: pwa-check
description: Checks for the LifeBase installable web app (PWA), covering the service worker and the manifest in the build, Caddy headers and the CSP, that the service worker never touches /api, the "new version" banner after a release, installing on Android, and what is checked for iOS without a device. Use whenever a change touches web/src/pwa/, vite.config.ts, the service worker, the manifest, icons, deploy/caddy/, or before and after a release that changes the website.
---

# PWA checks

The website is a PWA built by vite-plugin-pwa (Workbox): `web/src/pwa/options.ts` holds the manifest and the service worker settings, `web/src/pwa/register.ts` registers the service worker, `web/src/pwa/AppUpdate.tsx` looks after new versions on every page, `web/src/pwa/UpdateBanner.tsx` offers one on Today, `web/src/pwa/hold.ts` keeps the banner away while a page asks for it (an open workout), `web/src/pwa/install.ts` keeps the browser's installation window for the row "Install the app" in the profile (`web/src/profile/InstallRow.tsx`), `web/src/pwa/wakeLock.ts` keeps the screen on during an open workout, `web/src/pwa/notifications.ts` shows the experimental timer notifications (every signal of a workout's or practice's timer), and `web/public/sw-notifications.js` (added to the generated worker by `workbox.importScripts`) handles a tap on it. The service worker exists only in the build: `npm --prefix web run dev` has none.

## Rules that never change

- The service worker never answers `/api`: no runtime caching, and `/api/` is in `navigateFallbackDenylist` (`NETWORK_ONLY_PATHS`). The Google callback, the session cookies and every API answer go to the network untouched. `web/src/pwa/options.test.ts` checks this.
- The service worker file keeps its name (`sw.js`) and scope (`/`). An installed app keeps the old worker until a new `sw.js` at the same address replaces it; renaming it strands phones on the old version. To remove the service worker, ship one with `selfDestroying: true` first.
- `sw-notifications.js` keeps its name too: the generated `sw.js` imports it by that address. Like `sw.js` it is outside `/assets`, so Caddy serves it with `no-cache` and a release reaches the worker.
- Offline data is the app's own: the TanStack Query cache saved in IndexedDB (`web/src/api/persist.ts`), never a service worker cache. It is erased on sign-out and when the session has ended; its memory time stays below the browser's timer limit (about 24.8 days), or restored data disappears at once (`queryClient.test.ts` checks this).
- A new version replaces a page the member is using only when they tap "Reload" in the banner (`registerType: 'prompt'`), or it starts at the next launch. No banner while a page holds the update (`useHoldAppUpdate`). One exception (#187): a version found within `START_WINDOW_MS` (10 s) of the app starting, before the member tapped or typed anything (`web/src/pwa/appStart.ts`), with nothing holding the update and no workout changes waiting in the outbox, is applied at once without the banner. Pulling to refresh first loads the old version from the service worker, which finds the new one only then; without this the member had to reload twice.

## 1. Build

`npm --prefix web run build`, then check `web/dist`:
- `sw.js`, `workbox-*.js`, `manifest.webmanifest`, the icons (`pwa-192x192.png`, `pwa-512x512.png`, `maskable-512x512.png`, `apple-touch-icon-180x180.png`);
- `index.html` links the manifest and the apple-touch-icon;
- `sw.js` contains `denylist:[/^\/api\//]` and registers no route other than the navigation route (search for `registerRoute`);
- `sw.js` has `importScripts("/sw-notifications.js")` and `dist/sw-notifications.js` exists.

## 2. Caddy and the CSP (local Docker)

Start the local production setup (`docker compose --env-file .env.docker up --build -d`, Docker Desktop running) and check with `curl.exe -skI`:
- `https://localhost/`, `/sw.js`, `/manifest.webmanifest`: `Cache-Control: no-cache`;
- `/manifest.webmanifest`: `Content-Type: application/manifest+json`;
- `/assets/<file>`: `Cache-Control: public, max-age=31536000, immutable`;
- `Content-Security-Policy` has `worker-src 'self'` and `manifest-src 'self'`;
- `Permissions-Policy` has `camera=(self)` and nothing else open.

Open `https://localhost` in the built-in browser and sign in with `scripts/dev_sign_in.py` (the local test account). Check with `javascript_tool`:
- after one reload `navigator.serviceWorker.controller` is set;
- `await caches.keys()` lists only Workbox precache caches;
- no CSP errors in `read_console_messages`;
- signing out and in again still works (the callback under `/api` is not served by the service worker).

## 3. A new version

Rebuild with any visible change (`docker compose ... up --build -d`) and reload the old page without touching it: within a few seconds it switches to the new version by itself, with no banner. Rebuild again, open the old page and tap anywhere first, then wait for the hourly check or reload and tap at once: the banner "A new version is ready" appears on Today; "Reload" switches to the new version, the cross hides it until the next launch. Other pages do not show it. An open workout's page holds the update, and while workout changes wait to be sent Today does not show the banner either. After a real release, check the same on the production site.

## 4. Install on Android (the author's phone)

Chrome on Android, the production site: the menu offers "Install app" (or "Add to Home screen"); the icon on the home screen is the maskable one without white edges; the app opens without the browser's address bar; sign-in works inside the installed app. In the phone's dark theme the bar under the app (Android's gesture bar) is dark too: the manifest has no `theme_color` (Chrome paints that bar with it, and the manifest has one colour for both themes); the status bar follows the `theme-color` meta tags. Chrome applies a changed manifest to an installed app only after its own update check (up to a day), so check such a change after removing and installing the app again. Chrome's DevTools "Application" tab (remote debugging) shows the manifest without errors.

The profile's row "Install the app" opens Chrome's own window, or the guide when Chrome has not announced one (soon after the start, or after "Cancel"); inside the installed app the row is absent. On a computer the same is checked in Edge on `localhost`.

## 5. The workout screen on Android (the author's phone)

On the production site, with an open workout:
- the screen does not go off while the workout's page is in front, and stays on after switching to another app and back;
- a rest ending with the app in front beeps and vibrates;
- a rest ending while another app is in front or the phone is locked: on return the page says "Rest ended N s ago";
- the experiment: tap the bell in the rest timer, allow notifications, start a rest, switch to another app (then again with the phone locked): does "Rest is over" appear when the rest ends? Tapping it brings the app back. Record the result (installed app and browser tab, short and long rests) in the step's issue.

In the built-in browser the pane itself refuses the wake lock and notifications: the page must simply go on working. It also refuses to register any service worker on a remote site (the production site and other PWAs alike), so the production service worker is checked on the author's phone; `localhost` works. A service worker left from an earlier `preview` of the build on port 5173 keeps serving the old build to the development server: unregister it (`navigator.serviceWorker.getRegistrations()`) and clear `caches` first.

## 6. Offline reading

In a browser (the built-in browser in Claude Code; otherwise the author's browser), signed in as the local test account, on the built site (`web-build` in `.claude/launch.json`) or the development server:
- open a few pages, then read IndexedDB `keyval-store` / `keyval`, key `lifebase:query-cache`: its `clientState.queries` lists their API addresses;
- simulate a network that carries nothing: replace `window.fetch` with one that rejects `/api/` requests with `TypeError`, then open a page not loaded yet: the top bar says "You're offline" with "Refresh"; pages opened before still show their data, a change (for example saving a weight) fails at once with "No connection to the server";
- give `fetch` back (a function from a hidden same-origin iframe): within about 10 seconds, or at once after "Refresh", the line goes away;
- sign out: the saved entry holds no queries.

The built-in browser does not open `localhost` while its server is stopped, even when the service worker could answer: a reload with the network really off is checked on the author's phone (airplane mode, then open the installed app).

## 7. iOS without a device

Nobody on the team has an iPhone, so iOS is checked by what can be seen without one (and, with the author's consent, a cloud iPhone). `npm --prefix web run e2e` (the `webkit` CI job) runs the built website in WebKit with an iPhone's screen: the welcome screen, installability and opening without a network; `web/src/pwa/ios.test.ts` checks `index.html` and the manifest. By hand:
- `index.html` has `<link rel="apple-touch-icon">` with a 180x180 PNG without transparency and the `theme-color` meta tags;
- the manifest has `display: standalone`, `start_url` and `scope` `/`;
- the guide in the profile (seen with an iPhone's user agent) still names the buttons Safari has now: "Share", "Add to Home Screen", "Add", "Open as Web App"; compare it with Apple's or WebKit's current text after a new iOS version;
- nothing relies on what iOS web apps lack (vibration, background notifications); such features are guarded and optional.
