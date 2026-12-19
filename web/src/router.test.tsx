import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { fakePrograms } from '@/test/fakePrograms'
import { fakeWatchlists } from '@/test/fakeWatchlists'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function navigations() {
  return screen.findAllByRole('navigation', { name: 'Main navigation' })
}

describe('pages and navigation of a signed-in user', () => {
  it('keeps the profile on the avatar and just two shortcuts in the bottom bar', async () => {
    fakeApi(demoUser({ enabled_sections: ['workouts'] }))
    renderRoute('/')
    const [side, tabs] = await navigations()
    expect(
      within(side)
        .getAllByRole('link')
        .map((l) => l.getAttribute('href')),
    ).toEqual(['/', '/workouts', '/sections'])
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((l) => l.getAttribute('aria-label')),
    ).toEqual(['Home', 'Sections'])
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute(
      'href',
      '/profile',
    )
  })
  it('suggests enabling sections when none are on', async () => {
    fakeApi(demoUser({ enabled_sections: [] }))
    renderRoute('/')
    expect(await screen.findByText('No sections yet')).toBeInTheDocument()
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: /sections/i }),
    ).toHaveAttribute('href', '/sections')
  })
  it('confirms disabling and opens a newly enabled section', async () => {
    const user = userEvent.setup()
    const calls = fakeApi(demoUser(), fakeWatchlists([]))
    renderRoute('/sections')
    await user.click(
      await screen.findByRole('button', { name: 'Movies options' }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Disable' }))
    const dialog = await screen.findByRole('dialog')
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }))
    await user.click(
      await screen.findByRole('button', { name: /Movies.*Enable/ }),
    )
    expect(await screen.findByText('No watchlists yet')).toBeVisible()
    expect(
      calls.filter((c) => c.method === 'PATCH').map((c) => c.body),
    ).toEqual([
      { enabled_sections: ['workouts'] },
      { enabled_sections: ['workouts', 'watchlist'] },
    ])
  })
  it('moves between pages and marks the current one', async () => {
    fakeApi(demoUser(), fakePrograms([]))
    const user = userEvent.setup()
    renderRoute('/')
    const [side] = await navigations()

    await user.click(within(side).getByRole('link', { name: 'Workouts' }))

    expect(
      await screen.findByRole('heading', { name: 'Workouts' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('No programs yet')).toBeInTheDocument()
    expect(
      within(side).getByRole('link', { name: 'Workouts' }),
    ).toHaveAttribute('aria-current', 'page')
  })

  it('closes a section back to its catalogue', async () => {
    fakeApi(demoUser(), fakeWatchlists([]))
    const user = userEvent.setup()
    renderRoute('/sections')
    await user.click(
      await screen.findByText('Movies, series and anime to watch together.'),
    )
    expect(
      await screen.findByRole('heading', { name: 'Movies' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    await user.click(screen.getByRole('link', { name: 'Close section' }))
    expect(
      await screen.findByRole('heading', { name: 'Sections' }),
    ).toBeVisible()
  })

  it('opens the profile page', async () => {
    fakeApi(demoUser())
    renderRoute('/profile')
    expect(
      await screen.findByRole('heading', { name: 'Profile' }),
    ).toBeInTheDocument()
  })

  it('answers unknown addresses with a page that leads home', async () => {
    fakeApi(demoUser())
    const user = userEvent.setup()
    renderRoute('/no-such-page')
    await user.click(
      await screen.findByRole('link', { name: 'Go to the home page' }),
    )
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
  })

  it('saves the theme chosen in the header to the profile', async () => {
    const calls = fakeApi(demoUser())
    const user = userEvent.setup()
    renderRoute('/')
    const [toggle] = await screen.findAllByRole('button', { name: 'Theme' })
    await user.click(toggle)
    await user.click(await screen.findByRole('menuitemradio', { name: 'Dark' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(calls).toContainEqual({
      method: 'PATCH',
      path: '/api/v1/auth/me',
      body: { theme: 'dark' },
    })
  })

  it('uses the theme from the profile', async () => {
    fakeApi(demoUser({ theme: 'dark' }))
    renderRoute('/')
    await screen.findByRole('heading', { name: 'Today' })
    expect(document.documentElement).toHaveClass('dark')
  })

  it('is translated', async () => {
    fakeApi(demoUser({ locale: 'ru' }))
    await i18n.changeLanguage('ru')
    renderRoute('/')
    const [side] = await screen.findAllByRole('navigation')
    expect(within(side).getAllByRole('link')).toHaveLength(4)
    expect(document.documentElement.lang).toBe('ru')
  })
})

describe('the session gate', () => {
  it('sends visitors to the welcome screen', async () => {
    fakeApi(null)
    renderRoute('/workouts')
    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toHaveAttribute('href', '/api/v1/auth/google/start')
  })

  it('shows why Google sign-in failed after the redirect home', async () => {
    fakeApi(null)
    renderRoute('/?sign_in_error=registration_closed&other=x')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.registration_closed'),
    )
  })

  it('sends new users to onboarding', async () => {
    fakeApi(demoUser({ onboarding_completed_at: null }))
    renderRoute('/')
    expect(await screen.findByText('Step 1 of 3')).toBeInTheDocument()
  })

  it('shows only the cancel page when the account is pending deletion', async () => {
    fakeApi(demoUser({ deletion_scheduled_at: '2026-02-01T00:00:00Z' }))
    renderRoute('/workouts')
    expect(
      await screen.findByRole('heading', {
        name: 'Your account is scheduled for deletion',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('offers to retry when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('offline'))),
    )
    const user = userEvent.setup()
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      resourcesNetwork(),
    )
    fakeApi(demoUser())
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { name: 'Today' }),
    ).toBeInTheDocument()
  })
})

function resourcesNetwork(): string {
  return i18n.t('errors.network')
}
