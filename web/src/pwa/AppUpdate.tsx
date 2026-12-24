import { useEffect } from 'react'
import { changesWaiting } from '@/workouts/outbox'
import { isAppStarting } from './appStart'
import { useAppUpdateHeld } from './hold'
import { useAppUpdate } from './register'
import { offerUpdate } from './updateOffer'

/**
 * Looks after new versions of the website: one instance for the whole app. A version found
 * right after the app starts, before the member tapped anything, with nothing holding it
 * and no workout changes waiting to be sent, is applied at once. Any other is offered on
 * Today (UpdateBanner) and otherwise starts the next time the app is launched.
 */
export function AppUpdate() {
  const { available, apply } = useAppUpdate()
  const held = useAppUpdateHeld()
  useEffect(() => {
    if (!available || held) {
      offerUpdate(null)
      return undefined
    }
    if (!isAppStarting()) {
      offerUpdate(apply)
      return undefined
    }
    let cancelled = false
    void changesWaiting().then((waiting) => {
      if (cancelled) return
      if (waiting || !isAppStarting()) offerUpdate(apply)
      else apply()
    })
    return () => {
      cancelled = true
    }
  }, [available, held, apply])
  return null
}
