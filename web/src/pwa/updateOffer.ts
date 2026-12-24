import { useSyncExternalStore } from 'react'

/** Starts the new version, or null when there is nothing to offer. */
export type UpdateOffer = (() => void) | null

let offer: UpdateOffer = null
// "Later" holds until the next launch: a new version starts then by itself.
let declined = false
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function offerUpdate(apply: UpdateOffer): void {
  offer = apply
  emit()
}

export function declineUpdate(): void {
  declined = true
  emit()
}

/** For tests: as after a new launch. */
export function resetUpdateOffer(): void {
  offer = null
  declined = false
  emit()
}

export function useUpdateOffer(): UpdateOffer {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => (declined ? null : offer),
  )
}
