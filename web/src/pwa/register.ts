import { useCallback } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** How often a long-open app asks the server whether a new version was released. */
const UPDATE_CHECK_MS = 60 * 60 * 1000

/** Asks now, when the member asks for fresh data. A new version is then offered as usual. */
export function checkForUpdate(): void {
  void navigator.serviceWorker
    ?.getRegistration()
    .then((registration) => registration?.update())
    .catch(() => undefined)
}

/** Registers the service worker and reports a downloaded new version of the website.
 * `apply` switches to it and reloads the page. */
export function useAppUpdate(): { available: boolean; apply: () => void } {
  const {
    needRefresh: [available],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => {
        // Offline the check fails; the next one tries again.
        registration.update().catch(() => undefined)
      }, UPDATE_CHECK_MS)
    },
  })
  const apply = useCallback(
    () => void updateServiceWorker(true),
    [updateServiceWorker],
  )
  return { available, apply }
}
