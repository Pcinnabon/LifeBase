import { createLucideIcon } from 'lucide-react'

/** "+1", one more episode. Lucide has no such icon, so it is drawn on its grid with its
 * line: it takes the same sizes and the same colour as the icons next to it. */
export const PlusOneIcon = createLucideIcon('plus-one', [
  ['path', { d: 'M2 12h10', key: 'across' }],
  ['path', { d: 'M7 7v10', key: 'down' }],
  ['path', { d: 'm16 7 5-3.5v17', key: 'one' }],
])
