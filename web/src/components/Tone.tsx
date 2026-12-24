import type { ReactNode } from 'react'
import { ToneContext } from './useTone'

/**
 * Says which section's colour the content takes. The colour itself comes from
 * `data-section` on an element around it (web/src/styles/tokens.css), but a dialog or a
 * menu is drawn at the end of the page, outside that element: it reads the section with
 * `useTone` and sets `data-section` on itself.
 */
export function Tone({
  section,
  children,
}: {
  section: string | undefined
  children: ReactNode
}) {
  return <ToneContext value={section}>{children}</ToneContext>
}
