import { useState } from 'react'

/**
 * A notification at every moment a workout timer signals (a rest ends, a timed set or
 * practice item starts, switches sides or ends) while the app is off the screen
 * (phone locked, another app in front). An experiment of stage 8: the page itself shows it from its
 * own timer, with no server and no push, so it appears only if the browser still runs
 * the page in the background (Android Chrome may freeze it). The choice is kept on
 * this device only, like the browser's permission it depends on.
 */

const STORAGE_KEY = 'lifebase.restNotifications'
/** One notification at a time: a new one replaces the previous. */
const TAG = 'lifebase-timer'

/** Whether this browser can show notifications from a web page at all. */
export function notificationsSupported(): boolean {
  return (
    typeof Notification !== 'undefined' &&
    typeof navigator.serviceWorker !== 'undefined'
  )
}

function enabled(): boolean {
  return (
    notificationsSupported() &&
    Notification.permission === 'granted' &&
    localStorage.getItem(STORAGE_KEY) === 'on'
  )
}

/** The member's choice and whether the browser blocks notifications. */
export function useTimerNotifications(): {
  on: boolean
  blocked: boolean
  toggle: () => Promise<void>
} {
  const [on, setOn] = useState(enabled)
  const [blocked, setBlocked] = useState(
    () => notificationsSupported() && Notification.permission === 'denied',
  )
  const toggle = async () => {
    if (on) {
      localStorage.removeItem(STORAGE_KEY)
      setOn(false)
      return
    }
    // Browsers ask only from a tap, so the permission is asked for here.
    const permission =
      Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission
    if (permission !== 'granted') {
      setBlocked(permission === 'denied')
      return
    }
    localStorage.setItem(STORAGE_KEY, 'on')
    setBlocked(false)
    setOn(true)
  }
  return { on, blocked, toggle }
}

/** Options TypeScript's NotificationOptions lacks, being supported by Chromium only. */
interface AlertOptions extends NotificationOptions {
  renotify: boolean
  vibrate: number[]
}

/** Makes the notification felt: without `renotify` one that replaces an earlier one
 * with the same tag (still in the shade) arrives silently, and Android vibrates only
 * when asked to. The sound follows the phone's notification settings. */
const ALERT: AlertOptions = { renotify: true, vibrate: [200, 100, 200] }

/** Shows a timer's signal, if the member asked for it and the app is off the screen. */
export function notifyTimer(title: string, body: string): void {
  if (!enabled() || document.visibilityState !== 'hidden') {
    return
  }
  // Android allows notifications only through the service worker.
  void navigator.serviceWorker.ready
    .then((registration) =>
      registration.showNotification(title, {
        body,
        tag: TAG,
        icon: '/pwa-192x192.png',
        ...ALERT,
      }),
    )
    .catch(() => undefined)
}

/** Removes a shown timer notification once the member is back in the app. */
export function closeTimerNotification(): void {
  if (!notificationsSupported()) {
    return
  }
  void navigator.serviceWorker.ready
    .then((registration) => registration.getNotifications({ tag: TAG }))
    .then((shown) => {
      for (const notification of shown) notification.close()
    })
    .catch(() => undefined)
}
