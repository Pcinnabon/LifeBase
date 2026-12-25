import { createContext, useContext } from 'react'

/** Opens the settings of a kind over Today. */
export const AdjustContext = createContext<(kind: string) => void>(() => {})

export const useAdjust = () => useContext(AdjustContext)
