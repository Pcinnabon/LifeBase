import { screen, waitFor, within } from '@testing-library/react'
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
    ).toEqual(['/', '/workouts', '/sections', '/profile'])
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((l) => l.getAttribute('aria-label')),
    ).toEqual(['Today', 'Sections'])
    // One in the side menu, one on the member's picture.
    expect(
      screen
        .getAllByRole('link', { name: 'Profile' })
        .map((l) => l.getAttribute('href')),
    ).toEqual(['/profile', '/profile'])
  })
  it('suggests enabling sections when none are on', async () => {
    fakeApi(demoUser({ enabled_sections: [] }))
    renderRoute('/')
    expect(await screen.findByText('Choose your sections')).toBeInTheDocument()
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: /sections/i }),
    ).toHaveAttribute('href', '/sections')
  })
  it('confirms disabling and opens a newly enabled section', async () => {
    const user = userEvent.setup()
    const calls = fakeApi(demoUser(), fakeWatchlists([]))
    renderRoute('/sections')
    await user.click(
      await screen.findByRole('button', { name: 'Disable Watchlists' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('You will remain a member of shared lists')
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }))
    await user.click(
      await screen.findByRole('button', { name: 'Enable: Watchlists' }),
    )
    expect(await screen.findByText('Create your first watchlist')).toBeVisible()
    expect(
      calls.filter((c) => c.method === 'PATCH').map((c) => c.body),
    ).toEqual([
      { enabled_sections: ['workouts'] },
      { enabled_sections: ['workouts', 'watchlist'] },
    ])
  })
  it('says which section could not be enabled or disabled', async () => {
    const user = userEvent.setup()
    fakeApi(demoUser({ enabled_sections: ['workouts'] }), ({ method }) =>
      method === 'PATCH' ? new Response(null, { status: 503 }) : undefined,
    )
    renderRoute('/sections')
    await user.click(
      await screen.findByRole('button', { name: 'Enable: Watchlists' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not enable Watchlists.',
    )
    await user.click(screen.getByRole('button', { name: 'Disable Workouts' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: 'Disable' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Could not disable section.',
    )
    expect(dialog.getByRole('button', { name: 'Try again' })).toBeEnabled()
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
      await screen.findByText('Movies and shows for you and friends'),
    )
    expect(
      await screen.findByRole('heading', { name: 'Watchlists' }),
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
    await user.click(await screen.findByRole('link', { name: 'Go to Today' }))
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
  })

  it('uses the theme from the profile', async () => {
    fakeApi(demoUser({ theme: 'dark' }))
    renderRoute('/')
    await screen.findByRole('heading', { name: 'Today' })
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
  })

  it('is translated', async () => {
    fakeApi(demoUser({ locale: 'ru' }))
    await i18n.changeLanguage('ru')
    renderRoute('/')
    const [side] = await screen.findAllByRole('navigation')
    expect(within(side).getAllByRole('link')).toHaveLength(5)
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

  it('offers to retry when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('offline'))),
    )
    const user = userEvent.setup()
    renderRoute('/')
    // Nothing is saved on the device yet, so there is nothing to show.
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You’re offlineNothing is saved on this device yet.',
    )
    fakeApi(demoUser())
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { name: 'Today' }),
    ).toBeInTheDocument()
  })
})
