import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { configDefaults, defineConfig } from 'vitest/config'
import { pwaOptions } from './src/pwa/options.ts'

// The backend the development server forwards /api requests to.
// 127.0.0.1 rather than localhost: Node may resolve localhost to IPv6 (::1),
// while uvicorn listens on IPv4 by default.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000'

// Data saved on the device in the shape of an older API client is discarded
// (src/api/persist.ts), so the build carries a fingerprint of the generated client.
const apiClientHash = createHash('sha256')
  .update(
    readFileSync(
      new URL('./src/api/generated.ts', import.meta.url),
      'utf8',
    ).replaceAll('\r\n', '\n'),
  )
  .digest('hex')
  .slice(0, 16)

// The release's version, kept by release-please in version.txt at the repository root
// (copied next to web/ in the web image).
const appVersion = readFileSync(
  new URL('../version.txt', import.meta.url),
  'utf8',
).trim()

// https://vite.dev/config/ and https://vitest.dev/config/
export default defineConfig({
  // VitePWA builds the manifest and the service worker (only in the build, not in
  // the development server).
  plugins: [react(), tailwindcss(), VitePWA(pwaOptions)],
  define: {
    API_CLIENT_HASH: JSON.stringify(apiClientHash),
    APP_VERSION: JSON.stringify(appVersion),
  },
  resolve: {
    // "@/components/..." instead of long relative paths (also in tsconfig.app.json).
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // Small files go into the CSS as data: addresses, but never a font: the
    // Content-Security-Policy allows fonts from the website's own files only (#336).
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    // Fixed port: PUBLIC_URL and the Google client's redirect URL point to it.
    port: 5173,
    strictPort: true,
    // The browser sees the website and the API on one origin (no CORS), so
    // cookies and the CSRF Origin check work as in production. The Host and
    // Origin headers are passed through unchanged.
    proxy: {
      '/api': { target: apiTarget },
      // Assistants of members: addresses set by their protocols (MCP, OAuth).
      '/mcp': { target: apiTarget },
      '/oauth': { target: apiTarget },
      '/.well-known/oauth': { target: apiTarget },
    },
  },
  test: {
    // A simulated browser (DOM) for component tests.
    environment: 'jsdom',
    // Concurrent local suites can otherwise start dozens of jsdom workers
    // and starve the tests that load charts on demand.
    maxWorkers: Math.min(8, availableParallelism()),
    setupFiles: ['./src/test/setup.ts'],
    // Browser tests in e2e/ and e2e-showcase/ run with Playwright, not Vitest.
    exclude: [...configDefaults.exclude, 'e2e/**', 'e2e-showcase/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/test/**',
        'src/**/*.test.{ts,tsx}',
        // Generated from the OpenAPI schema; our code that wraps it is tested.
        'src/api/generated.ts',
        // shadcn/ui components copied from the library; our pages using them are tested.
        'src/components/ui/**',
        // Only wraps the plugin's virtual module, which exists in the build alone.
        'src/pwa/register.ts',
        // The design system showcase: a separate site checked by screenshot tests
        // (e2e-showcase/), not part of the website.
        'src/showcase/**',
      ],
      reporter: ['text', 'html'],
      // CI fails when coverage drops below these values.
      thresholds: {
        lines: 90,
        statements: 90,
        functions: 90,
        branches: 85,
      },
    },
  },
})
