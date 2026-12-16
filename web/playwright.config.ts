import { defineConfig, devices } from '@playwright/test'

// Browser tests of the built website in WebKit, the engine of Safari and of every
// browser on iPhones and iPads. It is the engine, not iOS: installing to the home screen
// and the iOS system itself are checked by hand (pwa-check skill).
// Run from the repository root: npm --prefix web run e2e (builds the website first).

const PORT = 4173

export default defineConfig({
  testDir: './e2e',
  // In CI a forgotten test.only fails the run instead of skipping the other tests.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The fake user's time zone (e2e/fakeApi.ts), so no time zone banner appears.
    timezoneId: 'Europe/Berlin',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [
    // An iPhone's screen size, touch and user agent in WebKit.
    { name: 'webkit-iphone', use: { ...devices['iPhone 15'] } },
  ],
  // The built website (npm run build) served by Vite's preview server. The API is
  // faked in every test (page.route), so no backend runs.
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
})
