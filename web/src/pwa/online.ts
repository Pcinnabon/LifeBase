import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

function subscribe(listener: () => void): () => void {
  return onlineManager.subscribe(listener)
}

function isOnline(): boolean {
  return onlineManager.isOnline()
}

/** Whether the device has a network, as TanStack Query sees it (the browser's online
 * and offline events), so the page and the requests agree. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline)
}
