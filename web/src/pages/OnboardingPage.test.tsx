import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n, { resources } from '@/i18n'
import { demoUser, fakeApi, type ApiCall } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'
import { unreliable } from '@/test/unreliable'

afterEach(() => {
  onlineManager.setOnline(true)
  localStorage.clear()
  vi.unstubAllGlobals()
})

function newUser() {
  return demoUser({
    display_name: 'Name From Google',
    enabled_sections: [],
    onboarding_completed_at: null,
  })
}

function saved(calls: ApiCall[]): unknown {
  return calls.find((call) => call.method === 'PATCH')?.body
}

describe('OnboardingPage', () => {
  it('walks through three steps and saves everything at the end', async () => {
    const calls = fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')

    const name = await screen.findByLabelText('Display name')
    expect(name).toHaveValue('Name From Google')
    await user.clear(name)
    await user.type(name, '  New Name ')
    expect(screen.queryByRole('button', { name: 'Avatar 3' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    await user.click(
      screen.getByRole('button', {
        name: resources.ru.translation.language.native,
      }),
    )
    expect(i18n.language).toBe('ru')
    await user.click(
      screen.getByRole('button', {
        name: resources.ru.translation.common.next,
      }),
    )

    // Every section is offered, nothing is preselected.
    expect(
      screen.getByRole('checkbox', {
        name: new RegExp(resources.ru.translation.sections.health.title),
      }),
    ).not.toBeChecked()
    const workouts = screen.getByRole('checkbox', {
      name: new RegExp(resources.ru.translation.sections.workouts.title),
    })
    expect(workouts).not.toBeChecked()
    await user.click(workouts)
    await user.click(
      screen.getByRole('button', {
        name: resources.ru.translation.onboarding.finish,
      }),
    )

    await waitFor(() => {
      expect(saved(calls)).toEqual({
        display_name: 'New Name',
        default_avatar: expect.stringMatching(/^avatar_\d+$/),
        locale: 'ru',
        theme: 'dark',
        enabled_sections: ['workouts'],
        onboarding_completed: true,
      })
    })
    // A last page, then Today.
    expect(
      await screen.findByRole('heading', {
        name: resources.ru.translation.onboarding.done,
      }),
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole('link', { name: resources.ru.translation.nav.today }),
    )
    expect(
      await screen.findByRole('heading', {
        name: resources.ru.translation.nav.today,
      }),
    ).toBeInTheDocument()
    expect(localStorage.getItem('lifebase:setup-draft')).toBeNull()
  })

  /** Goes through the steps without changing anything else. */
  async function toTheEnd(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Finish' }))
  }

  it('goes back a step and keeps the name from Google when it is emptied', async () => {
    const calls = fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')

    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Display name'))
    await toTheEnd(user)

    await waitFor(() => {
      expect(saved(calls)).toEqual({
        display_name: 'Name From Google',
        default_avatar: expect.stringMatching(/^avatar_\d+$/),
        locale: 'en',
        theme: 'system',
        enabled_sections: [],
        onboarding_completed: true,
      })
    })
    await user.click(await screen.findByRole('link', { name: 'Today' }))
    // No sections chosen: the home page suggests turning some on.
    expect(await screen.findByText('Choose your sections')).toBeInTheDocument()
  })

  it('saves a free nickname chosen on the first step', async () => {
    const calls = fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')

    const field = await screen.findByLabelText('Username')
    expect(field).toHaveValue('demo_user')
    expect(
      screen.getByText(/Others can identify you by your username/),
    ).toBeVisible()
    await user.clear(field)
    await user.type(field, 'My_Nick')
    expect(await screen.findByText('This username is available.')).toBeVisible()
    await toTheEnd(user)

    await waitFor(() => {
      expect(saved(calls)).toMatchObject({ username: 'my_nick' })
    })
  })

  it('does not go on with a nickname that is taken', async () => {
    fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')

    const field = await screen.findByLabelText('Username')
    await user.clear(field)
    await user.type(field, 'taken_name')
    expect(await screen.findByText(/This username is taken/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  // https://github.com/Pcinnabon/LifeBase/issues/372
  unreliable(
    'asks for another nickname when someone took it meanwhile',
    async () => {
      let patches = 0
      fakeApi(newUser())
      const original = globalThis.fetch
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>((input, init) => {
          if (init?.method !== 'PATCH' || patches++ > 0) {
            return original(input, init)
          }
          return Promise.resolve(
            Response.json(
              { error: { code: 'username_taken' } },
              { status: 409 },
            ),
          )
        }),
      )
      const user = userEvent.setup()
      renderRoute('/onboarding')
      const field = await screen.findByLabelText('Username')
      await user.clear(field)
      await user.type(field, 'my_nick')
      await screen.findByText('This username is available.')
      await toTheEnd(user)

      expect(await screen.findByText('Step 1 of 3')).toBeInTheDocument()
      expect(screen.getByText(/Someone just took this username/)).toBeVisible()
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()

      await user.type(screen.getByLabelText('Username'), '_2')
      await screen.findByText('This username is available.')
      await toTheEnd(user)
      expect(
        await screen.findByRole('heading', { name: 'Profile ready' }),
      ).toBeInTheDocument()
    },
  )

  it('checks the nickname again after a time without a network', async () => {
    fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')
    const field = await screen.findByLabelText('Username')
    act(() => onlineManager.setOnline(false))
    await user.clear(field)
    await user.type(field, 'my_nick')
    expect(
      await screen.findByText('Offline. Could not check your username.'),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('This username is available.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
  })

  it('goes on from where it stopped, only for the same person', async () => {
    fakeApi(newUser())
    const user = userEvent.setup()
    const first = renderRoute('/onboarding')
    const name = await screen.findByLabelText('Display name')
    await user.clear(name)
    await user.type(name, 'New Name')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('checkbox', { name: /Workouts/ }))
    first.unmount()

    const second = renderRoute('/onboarding')
    expect(
      await screen.findByText('Step 3 of 3 · Picking up where you left off'),
    ).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Workouts/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText('Display name')).toHaveValue('New Name')
    second.unmount()

    fakeApi({ ...newUser(), id: '00000000-0000-4000-8000-000000000002' })
    renderRoute('/onboarding')
    expect(await screen.findByText('Step 1 of 3')).toBeInTheDocument()
    expect(screen.getByLabelText('Display name')).toHaveValue(
      'Name From Google',
    )
  })

  it('asks before signing out and takes the draft along', async () => {
    fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')
    await user.type(await screen.findByLabelText('Display name'), '!')
    expect(localStorage.getItem('lifebase:setup-draft')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await user.click(await screen.findByRole('button', { name: 'Stay' }))
    expect(screen.getByLabelText('Display name')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const question = await screen.findByRole('alertdialog')
    await user.click(within(question).getByRole('button', { name: 'Sign out' }))
    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
    expect(localStorage.getItem('lifebase:setup-draft')).toBeNull()
  })

  it('unchecks a section again', async () => {
    const calls = fakeApi(newUser())
    const user = userEvent.setup()
    renderRoute('/onboarding')
    await user.click(await screen.findByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    const watchlist = screen.getByRole('checkbox', { name: /Watchlist/ })
    await user.click(watchlist)
    await user.click(watchlist)
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    await waitFor(() => {
      expect(saved(calls)).toMatchObject({ enabled_sections: [] })
    })
  })

  it('keeps an uploaded avatar instead of sending a default one', async () => {
    const calls = fakeApi({ ...newUser(), avatar_url: '/api/v1/avatars/x' })
    const user = userEvent.setup()
    renderRoute('/onboarding')
    await toTheEnd(user)
    await waitFor(() => {
      expect(saved(calls)).toBeDefined()
    })
    expect(saved(calls)).not.toHaveProperty('default_avatar')
  })

  it('keeps the answers when saving fails and tries again', async () => {
    let broken = true
    fakeApi(newUser())
    const original = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input, init) =>
        broken && init?.method === 'PATCH'
          ? Promise.reject(new TypeError('offline'))
          : original(input, init),
      ),
    )
    const user = userEvent.setup()
    renderRoute('/onboarding')
    await toTheEnd(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your draft is on this device',
    )
    broken = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { name: 'Profile ready' }),
    ).toBeInTheDocument()
  })

  it('is only for signed-in users who have not finished it', async () => {
    fakeApi(null)
    renderRoute('/onboarding')
    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
  })

  it('sends users who finished it to the portal', async () => {
    fakeApi(demoUser())
    renderRoute('/onboarding')
    expect(
      await screen.findByRole('heading', { name: 'Today' }),
    ).toBeInTheDocument()
  })
})
