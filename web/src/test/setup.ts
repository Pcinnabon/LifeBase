// Adds DOM matchers such as toBeInTheDocument() to expect().
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeAll, vi } from 'vitest'
import i18n, { initI18n } from '../i18n'

// jsdom lacks a few browser APIs that UI components (Radix menus) use.
Object.assign(Element.prototype, {
  hasPointerCapture: () => false,
  releasePointerCapture: () => {},
  scrollIntoView: () => {},
})
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// The service worker exists only in the build: tests see no new version unless a
// test says otherwise (src/pwa/UpdateBanner.test.tsx).
vi.mock('@/pwa/register', () => ({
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
  localStorage.clear()
  document.documentElement.className = ''
  await i18n.changeLanguage('en')
})
