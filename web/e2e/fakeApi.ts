import type { BrowserContext } from '@playwright/test'
import { SIGNED_IN_COOKIE } from './fakeData.ts'

/** Signs the browser in to the fake backend (fakeApiServer.ts), or leaves it signed
 * out: the backend answers the website's API requests for this browser accordingly. */
export async function fakeApi(
  context: BrowserContext,
  { signedIn }: { signedIn: boolean },
): Promise<void> {
  if (!signedIn) return
  await context.addCookies([
    { name: SIGNED_IN_COOKIE, value: '1', url: 'http://localhost:4173' },
  ])
}
