/** The port of the fake backend (fakeApiServer.ts). */
export const FAKE_API_PORT = 4174

/** The cookie that tells the fake backend (fakeApiServer.ts) the visitor is signed in. */
export const SIGNED_IN_COOKIE = 'e2e_signed_in'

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
  workout_program_order: [],
  enabled_sections: [],
  completed_section_setups: [],
  onboarding_completed_at: '2026-01-01T00:00:00Z',
  deletion_scheduled_at: null,
  updated_at: '2026-01-01T00:00:00Z',
}
