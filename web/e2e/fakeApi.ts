import type { BrowserContext, Route } from '@playwright/test'

/** A made-up signed-in user who finished onboarding and enabled no sections, so the
 * home page needs no other data. */
export const demoUser = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'demo@example.test',
  display_name: 'Demo User',
  username: 'demo_user',
  username_change_available_at: null,
  locale: 'en',
  timezone: 'Europe/Berlin',
  role: 'user',
  theme: 'system',
  default_avatar: null,
  avatar_url: null,
  enabled_sections: [],
  completed_section_setups: [],
  onboarding_completed_at: '2026-01-01T00:00:00Z',
  deletion_scheduled_at: null,
  updated_at: '2026-01-01T00:00:00Z',
}

const notAuthenticated = { error: { code: 'not_authenticated', details: [] } }

export interface FakeApi {
  /** Every API request is refused as if the network were down (TypeError in fetch). */
  goOffline(): void
}

/** Answers the website's API requests in the browser instead of a backend: the user
 * is signed in or not, and everything else answers 404. */
export async function fakeApi(
  context: BrowserContext,
  { signedIn }: { signedIn: boolean },
): Promise<FakeApi> {
  let offline = false
  const handle = async (route: Route) => {
    if (offline) return route.abort('internetdisconnected')
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/health')
      return route.fulfill({ json: { status: 'ok' } })
    if (path === '/api/v1/auth/me') {
      return signedIn
        ? route.fulfill({ json: demoUser })
        : route.fulfill({ status: 401, json: notAuthenticated })
    }
    if (path === '/api/v1/auth/refresh') {
      return route.fulfill({ status: 401, json: notAuthenticated })
    }
    return route.fulfill({
      status: 404,
      json: { error: { code: 'not_found', details: [] } },
    })
  }
  // On the context rather than the page, so requests that pass through the service
  // worker are answered too.
  await context.route('**/api/**', handle)
  return {
    goOffline() {
      offline = true
    },
  }
}
