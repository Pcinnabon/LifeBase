import { useEffect } from 'react'

/**
 * While `active`, asks the device to keep the screen on (Screen Wake Lock). The
 * browser drops the lock whenever the page leaves the screen, so it is asked for
 * again each time the page becomes visible. Where the device has no wake lock or
 * refuses it (battery saver), the screen simply goes off as usual.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) {
      return undefined
    }
    let lock: WakeLockSentinel | null = null
    let asking = false
    let stopped = false
    const request = async () => {
      if (
        asking ||
        document.visibilityState !== 'visible' ||
        (lock !== null && !lock.released)
      ) {
        return
      }
      asking = true
      try {
        const next = await navigator.wakeLock.request('screen')
        if (stopped) {
          void next.release()
        } else {
          lock = next
        }
      } catch {
        // Refused (battery saver, page hidden meanwhile): nothing to do.
      } finally {
        asking = false
      }
    }
    const onVisibility = () => {
      void request()
    }
    void request()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (lock !== null && !lock.released) {
        void lock.release()
      }
    }
  }, [active])
}
