import type { ReactNode } from 'react'

/** The title of a choice, itself what to do: "Choose the bank". The display face tells it
 * from the options under it. */
export function PickTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-heading text-[1.0625rem]/6 font-bold">{children}</h2>
  )
}
