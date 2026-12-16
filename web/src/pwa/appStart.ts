/** How long after the app starts a new version found by the service worker is applied
 * at once, without the "Reload" banner (#187). Pulling to refresh loads the old version
 * from the service worker, which finds the new one only then: within this window the
 * member has not started using the page yet, so switching costs them nothing. */
export const START_WINDOW_MS = 10_000

let startedAt = Date.now()
let touched = false

function markTouched() {
  touched = true
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', markTouched, { capture: true })
  window.addEventListener('keydown', markTouched, { capture: true })
}

/** Whether the app has just started and the member has not tapped or typed yet. */
export function isAppStarting(): boolean {
  return !touched && Date.now() - startedAt < START_WINDOW_MS
}

/** Starts the window again, as if the app had just been launched (tests). */
export function resetAppStart(): void {
  startedAt = Date.now()
  touched = false
}
