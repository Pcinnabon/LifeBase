import type { LucideIcon } from 'lucide-react'
import { useSyncExternalStore } from 'react'

export interface ToastMessage {
  id: number
  text: string
  /** The section whose colour the glyph takes. */
  section?: string
  /** Instead of the tick. */
  icon?: LucideIcon
  /** Something did not work: another glyph, read out at once. */
  failed?: boolean
  action?: { label: string; onSelect: () => void }
  /** The id of the record it is about, to take it away once it is not true any more. */
  about?: string
}

let current: ToastMessage | null = null
let lastId = 0
const listeners = new Set<() => void>()

function set(next: ToastMessage | null): void {
  current = next
  for (const listener of listeners) listener()
}

/** A short message over the page. A new one takes the place of the one on the screen. */
export function showToast(message: Omit<ToastMessage, 'id'>): void {
  lastId += 1
  set({ ...message, id: lastId })
}

/** Removes a message; one that has already been replaced stays. */
export function hideToast(id: number): void {
  if (current?.id === id) set(null)
}

/** Removes the message about a record that has changed since. */
export function hideToastAbout(about: string): void {
  if (current?.about === about) set(null)
}

export function useToastMessage(): ToastMessage | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => current,
  )
}
