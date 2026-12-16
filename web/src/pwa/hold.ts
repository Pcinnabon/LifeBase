import { useEffect, useSyncExternalStore } from 'react'

// Reasons not to offer a new version right now (an open workout; later, offline
// changes waiting to be sent). Kept outside React state, so any page can add one.
const holds = new Set<symbol>()
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function isHeld(): boolean {
  return holds.size > 0
}

/** While `active`, the "new version" banner stays hidden: reloading would interrupt
 * the member (a running timer, ticks on their way). */
export function useHoldAppUpdate(active: boolean): void {
  useEffect(() => {
    const hold = Symbol('hold')
    if (active) {
      holds.add(hold)
      emit()
    }
    return () => {
      if (holds.delete(hold)) emit()
    }
  }, [active])
}

/** Whether something asks to keep the current version for now. */
export function useAppUpdateHeld(): boolean {
  return useSyncExternalStore(subscribe, isHeld)
}
