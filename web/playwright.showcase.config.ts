import { defineConfig, devices } from '@playwright/test'

// Screenshot tests of the design system showcase (src/showcase/): every page in both
// themes, compared with reference pictures committed in e2e-showcase/__screenshots__/.
// A component that changes by accident fails the test with a picture of the difference.
//
// Fonts are drawn differently on Windows, macOS and Linux, so references are made and
// checked only in Linux, in Playwright's Docker image: CI runs in it, and
// `npm --prefix web run showcase:update` makes new references in it locally.
// Run: npm run showcase:e2e (builds the showcase first).

const PORT = 4174

export default defineConfig({
  testDir: './e2e-showcase',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  expect: {
    toHaveScreenshot: {
      // A few pixels of anti-aliasing may differ between runs; a changed component
      // changes far more.
      maxDiffPixelRatio: 0.001,
      animations: 'disabled',
    },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [
    // iPhone: WebKit, the engine of every browser on iPhones and of Safari.
    { name: 'webkit-phone', use: { ...devices['iPhone 15'] } },
    // Android: Chromium, the engine of Chrome on Android.
    { name: 'chromium-phone', use: { ...devices['Pixel 7'] } },
    // Desktop: Chromium, the engine of Chrome, Edge and most desktop browsers.
    {
      name: 'chromium-desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: `npm run showcase:preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
})
