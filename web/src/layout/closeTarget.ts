import { createContext, use } from 'react'

/** Where the cross of a section leads: the shared screen it was opened from. */
export const CloseTargetContext = createContext('/')

export function useCloseTarget(): string {
  return use(CloseTargetContext)
}
