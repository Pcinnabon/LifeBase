import { createContext, use } from 'react'

export const ToneContext = createContext<string | undefined>(undefined)

/** The section whose colour a dialog or a menu opened from here takes (Tone.tsx). */
export function useTone(): string | undefined {
  return use(ToneContext)
}
