// Adds DOM matchers such as toBeInTheDocument() to expect().
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeAll, vi } from 'vitest'
import { reportConnection } from '../api/connection'
import i18n, { initI18n } from '../i18n'
import { clearTicks } from '../storage/ticks'
import { clearOutbox } from '../workouts/outbox'

// jsdom lacks a few browser APIs that UI components (Radix menus) use.
Object.assign(Element.prototype, {
  hasPointerCapture: () => false,
  releasePointerCapture: () => {},
  scrollIntoView: () => {},
  scrollTo: () => {},
})
// jsdom has no layout to scroll and only complains.
window.scrollTo = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Tests never reach a real network. A request still on its way after a test ended (its
// fake fetch removed) gets a server error rather than a failed fetch, which would switch
// the app offline (src/api/connection.ts) in the next test.
globalThis.fetch = () => Promise.resolve(new Response(null, { status: 503 }))

// The service worker exists only in the build: tests see no new version unless a
// test says otherwise (src/pwa/UpdateBanner.test.tsx).
vi.mock('@/pwa/register', () => ({
  checkForUpdate: () => {},
  useAppUpdate: () => ({ available: false, apply: () => {} }),
}))

// Pages with charts are loaded on demand; when every test file runs in parallel (as in
// CI), loading one can take longer than the default second of findBy* and waitFor.
configure({ asyncUtilTimeout: 3000 })

// Tests run in English unless a test switches the language.
beforeAll(async () => {
  await initI18n(['en'])
})

afterEach(async () => {
  // Unmount rendered components so tests do not affect each other.
  cleanup()
  clearTicks()
  localStorage.clear()
  // Workout changes a test left waiting are not sent in the next one.
  await clearOutbox()
  // A test that went offline leaves the next one online.
  reportConnection()
  document.documentElement.className = ''
  await i18n.changeLanguage('en')
})
