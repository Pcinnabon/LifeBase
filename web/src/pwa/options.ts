import type { VitePWAOptions } from 'vite-plugin-pwa'

/** Addresses the service worker must never answer for: the API (with the Google
 * callback and the session cookies) always goes to the network untouched. */
export const NETWORK_ONLY_PATHS = [/^\/api\//]

/** Settings of vite-plugin-pwa: the web app manifest and a Workbox service worker that
 * precaches the app shell (the built website) and nothing else. Kept here, apart from
 * vite.config.ts, so a test can check them. */
export const pwaOptions: Partial<VitePWAOptions> = {
  // A new version waits until the member taps "Reload" (UpdateBanner) or until the
  // app is launched again; it never replaces a running page by itself.
  registerType: 'prompt',
  // The registration code is part of the app's own bundle (src/pwa/register.ts).
  injectRegister: false,
  includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
  manifest: {
    id: '/',
    name: 'LifeBase',
    short_name: 'LifeBase',
    description: 'Your personal portal: watchlists and workouts',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    // No theme colour in the manifest: Chrome on Android paints an installed app's
    // bottom (gesture) bar with it, and the manifest has one colour for both themes, so
    // the bar stayed white in the dark theme. Without it the bar follows the phone's
    // theme; the status bar takes the theme-color meta tags of index.html (light and
    // dark). Set to undefined rather than left out, or vite-plugin-pwa adds its own.
    theme_color: undefined,
    // Temporary icons drawn from the current logo, until the design pass (#77).
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  },
  workbox: {
    // Every file of the build, so the app opens and every page loads without a network.
    globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
    // The interface is in English and Russian: the fonts' rarer alphabets (Vietnamese,
    // extended Latin and Cyrillic) are loaded only when such letters appear in user
    // content, not stored on every device.
    globIgnores: ['**/*-{vietnamese,latin-ext,cyrillic-ext}-*.woff2'],
    // A page address opened from the home screen gets the cached app...
    navigateFallback: '/index.html',
    // ...except the API, which the service worker leaves alone. No runtime caching:
    // server data is never stored by the service worker.
    navigateFallbackDenylist: NETWORK_ONLY_PATHS,
    // Old precached files of earlier versions are removed after an update.
    cleanupOutdatedCaches: true,
    // Our own addition to the service worker: tapping a notification opens the app.
    importScripts: ['/sw-notifications.js'],
  },
}
