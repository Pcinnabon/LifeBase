/**
 * Installing the website as an app. Chrome and Edge announce that they can show their own
 * installation window (`beforeinstallprompt`); the profile opens it (InstallRow.tsx).
 * Safari and Firefox never announce anything: there the member follows a guide.
 *
 * The browser announces it once, soon after the start, so this file listens from the
 * moment the app is loaded, not from the moment the profile is opened.
 */
import { useSyncExternalStore } from 'react'
import { showToast } from '@/components/toastStore'
import i18n from '@/i18n'

/** Not in TypeScript's DOM types: only Chromium browsers have it. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

interface InstallState {
  /** The browser's own installation window; it opens once per announcement. */
  offer: InstallPromptEvent | null
  /** The app was installed while this page was open. */
  installed: boolean
}

let state: InstallState = { offer: null, installed: false }
const listeners = new Set<() => void>()

function set(next: InstallState): void {
  state = next
  for (const listener of listeners) listener()
}

const isInstallPrompt = (event: Event): event is InstallPromptEvent =>
  'prompt' in event && typeof event.prompt === 'function'

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!isInstallPrompt(event)) return
    // Chrome on Android would cover the page with a bar of its own.
    event.preventDefault()
    set({ offer: event, installed: false })
  })
  window.addEventListener('appinstalled', () => {
    set({ offer: null, installed: true })
    showToast({ text: i18n.t('member:install.done') })
  })
}

/** For tests: as after a new launch. */
export function resetInstall(): void {
  set({ offer: null, installed: false })
}

export function useInstall(): InstallState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => state,
  )
}

/** Opens the browser's installation window. False when it has none (any more), so the
 * member needs the guide. */
export async function openInstallWindow(): Promise<boolean> {
  const { offer } = state
  if (!offer) return false
  // It cannot be opened twice. After "Cancel" the browser may announce it again.
  set({ ...state, offer: null })
  try {
    await offer.prompt()
    return true
  } catch {
    return false
  }
}

export type Device = 'ios' | 'android' | 'computer'

/** Whose guide to show. */
export function deviceOf({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): Device {
  if (/android/i.test(userAgent)) return 'android'
  // An iPad says that it is a Mac, but no Mac has a touch screen.
  const iPad = /macintosh/i.test(userAgent) && maxTouchPoints > 1
  return iPad || /iphone|ipad|ipod/i.test(userAgent) ? 'ios' : 'computer'
}
