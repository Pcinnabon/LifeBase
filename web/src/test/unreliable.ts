import { it } from 'vitest'

/**
 * Use instead of `it` for a test that sometimes fails although nothing is broken, next
 * to the link to its issue. It is skipped, so it does not count for the result, until
 * the issue is solved. `npm run test:unreliable` runs these tests too.
 */
export const unreliable = it.runIf(import.meta.env.MODE === 'unreliable')
