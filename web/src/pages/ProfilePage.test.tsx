import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n, { resources } from '@/i18n'
import { AVATAR_MAX_BYTES } from '@/profile/limits'
import { demoUser, fakeApi, TAKEN_USERNAME, type ApiCall } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function changes(calls: ApiCall[], method = 'PATCH'): unknown[] {
  return calls
    .filter(
      (call) =>
        call.method === method && call.path.startsWith('/api/v1/auth/me'),
    )
    .map((call) => call.body)
}

async function openProfile(user = demoUser()) {
  const calls = fakeApi(user)
  const events = userEvent.setup()
  renderRoute('/profile')
  await screen.findByRole('button', { name: 'Sign out' })
  return { calls, events }
}

function picture(name: string, size: number): File {
  const file = new File(['x'], name, { type: 'image/png' })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('ProfilePage', () => {
  it('credits TMDB as the source of movie data', async () => {
    const { events } = await openProfile()
    await events.click(screen.getByRole('button', { name: 'About the app' }))
    expect(screen.getByRole('img', { name: 'TMDB' })).toBeInTheDocument()
    expect(
      screen.getByText(/uses TMDB and the TMDB APIs but is not endorsed/),
    ).toBeInTheDocument()
  })

  it('saves a time zone chosen from the list', async () => {
    const { calls, events } = await openProfile(
      demoUser({ timezone: 'Asia/Calcutta' }),
    )
    await events.click(
      screen.getByRole('button', { name: /Interface settings/ }),
    )
    const field = screen.getByLabelText('Select time zone')
    expect(field).toHaveTextContent('Asia/Calcutta')
    await events.click(field)
    await events.type(screen.getByLabelText('Search by city'), 'Karachi')
    await events.click(screen.getByRole('button', { name: /Asia\/Karachi/ }))
    await waitFor(() => expect(field).toHaveTextContent('Asia/Karachi'))
    expect(changes(calls)).toEqual([{ timezone: 'Asia/Karachi' }])
  })
  it('saves a new name with its button', async () => {
    const { calls, events } = await openProfile()
    expect(screen.queryByLabelText('Save name')).toBeNull()

    const name = screen.getByLabelText('Display name')
    await events.clear(name)
    const save = screen.getByLabelText('Save name')
    expect(save).toBeDisabled()
    await events.type(name, ' New Name ')
    await events.click(save)

    await waitFor(() => {
      expect(changes(calls)).toEqual([{ display_name: 'New Name' }])
    })
    await waitFor(() => {
      expect(save).not.toBeInTheDocument()
    })
  })

  it('saves a free nickname and then waits 30 days', async () => {
    const { calls, events } = await openProfile()
    const field = screen.getByLabelText('Username')
    expect(field).toHaveValue('demo_user')
    expect(screen.queryByLabelText('Save username')).toBeNull()

    await events.clear(field)
    await events.type(field, ' New_Nick ')
    expect(await screen.findByText('This username is available.')).toBeVisible()
    await events.click(screen.getByLabelText('Save username'))
    expect(changes(calls)).toEqual([])
    await events.click(screen.getByRole('button', { name: 'Change username' }))
    await waitFor(() => {
      expect(changes(calls)).toEqual([{ username: 'new_nick' }])
    })
    expect(
      await screen.findByText(
        'You can change your username again on February 1, 2026.',
      ),
    ).toBeVisible()
    expect(screen.getByLabelText('Username')).toBeDisabled()
  })

  it('does not save a nickname that is taken or badly formed', async () => {
    const { calls, events } = await openProfile()
    const field = screen.getByLabelText('Username')

    await events.clear(field)
    await events.type(field, 'no-dashes')
    expect(
      screen.getByText('Use 3–30 letters A–Z, numbers or underscores.'),
    ).toBeVisible()
    expect(field).toHaveAttribute('aria-invalid', 'true')

    await events.clear(field)
    await events.type(field, TAKEN_USERNAME)
    expect(
      await screen.findByText('This username is taken. Try another.'),
    ).toBeVisible()
    expect(screen.getByLabelText('Save username')).toBeDisabled()
    expect(changes(calls)).toEqual([])
  })

  it('shows when a recently changed nickname can change again', async () => {
    await openProfile(
      demoUser({ username_change_available_at: '2026-03-05T00:00:00Z' }),
    )

    expect(screen.getByLabelText('Username')).toBeDisabled()
    expect(
      screen.getByText('You can change your username again on March 5, 2026.'),
    ).toBeVisible()
  })

  it('previews a default before replacing an uploaded picture', async () => {
    const { calls, events } = await openProfile(
      demoUser({ avatar_url: '/api/v1/avatars/uploaded' }),
    )
    await events.click(screen.getByLabelText('Change picture'))
    await events.click(screen.getByRole('button', { name: 'Remove picture' }))
    await events.click(screen.getByRole('button', { name: 'Avatar 5' }))
    expect(
      screen.getByRole('button', { name: 'Avatar 5', pressed: true }),
    ).toBeInTheDocument()
    expect(changes(calls)).toEqual([])
    await events.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(changes(calls)).toEqual([{ default_avatar: 'avatar_05' }]),
    )
  })
  it('uploads the cropped photo only after confirmation', async () => {
    const { calls, events } = await openProfile()
    await events.click(screen.getByLabelText('Change picture'))
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 500
        naturalHeight = 300
        decode() {
          return Promise.resolve()
        }
      },
    )
    const drawImage = vi.fn()
    vi.mocked(vi.spyOn(HTMLCanvasElement.prototype, 'getContext'), {
      partial: true,
    }).mockReturnValue({
      drawImage,
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['x'], { type: 'image/png' })),
    )
    await events.upload(
      screen.getByTestId('avatar-file'),
      picture('me.png', 1000),
    )
    fireEvent.change(await screen.findByRole('slider'), {
      target: { value: '1.5' },
    })
    expect(changes(calls, 'PUT')).toEqual([])
    await events.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(changes(calls, 'PUT')).toHaveLength(1))
    expect(drawImage).toHaveBeenCalledWith(
      expect.anything(),
      -384,
      -128,
      1280,
      768,
    )
  })
  it('refuses a picture over the size limit before sending it', async () => {
    const { calls, events } = await openProfile()
    await events.click(screen.getByLabelText('Change picture'))
    fireEvent.change(screen.getByTestId('avatar-file'), {
      target: { files: [picture('big.png', AVATAR_MAX_BYTES + 1)] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.file_too_large'),
    )
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('ignores an empty file choice', async () => {
    const { calls, events } = await openProfile()
    await events.click(screen.getByLabelText('Change picture'))
    fireEvent.change(screen.getByTestId('avatar-file'), {
      target: { files: [] },
    })
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('switches the language and theme and saves them', async () => {
    const { calls, events } = await openProfile()
    await events.click(
      screen.getByRole('button', { name: /Interface settings/ }),
    )
    await events.click(screen.getByRole('button', { name: 'Dark' }))
    expect(document.documentElement).toHaveClass('dark')
    await events.click(
      screen.getByRole('button', {
        name: resources.ru.translation.language.native,
      }),
    )
    expect(i18n.language).toBe('ru')
    await waitFor(() => {
      expect(changes(calls)).toEqual([{ theme: 'dark' }, { locale: 'ru' }])
    })
  })

  it('shows an error when saving fails', async () => {
    const { events } = await openProfile()
    const original = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input, init) =>
        init?.method === 'PATCH'
          ? Promise.reject(new TypeError('offline'))
          : original(input, init),
      ),
    )
    await events.type(screen.getByLabelText('Display name'), 'x')
    await events.click(screen.getByLabelText('Save name'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.network'),
    )
  })
  it('restores the theme on a failed save', async () => {
    const { events } = await openProfile()
    await events.click(
      screen.getByRole('button', { name: /Interface settings/ }),
    )
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await events.click(screen.getByRole('button', { name: 'Dark' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.network'),
    )
    expect(document.documentElement).not.toHaveClass('dark')
  })
  it('signs out to the welcome screen', async () => {
    const { events } = await openProfile()
    await events.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent('demo@example.test')
    await events.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
  })

  it('deletes the account only after the email is typed', async () => {
    const { calls, events } = await openProfile()
    await events.click(screen.getByRole('button', { name: 'Account' }))
    await events.click(screen.getByRole('button', { name: 'Delete account' }))

    const confirm = screen.getAllByRole('button', { name: 'Delete account' })[1]
    expect(confirm).toBeDisabled()
    await events.type(
      screen.getByLabelText('Type your email to confirm'),
      'other@example.test',
    )
    expect(confirm).toBeDisabled()
    await events.clear(screen.getByLabelText('Type your email to confirm'))
    await events.type(
      screen.getByLabelText('Type your email to confirm'),
      ' Demo@Example.test ',
    )
    await events.click(confirm)

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your account will be deleted on February 1, 2026',
    )
    expect(changes(calls, 'POST')).toEqual([
      { confirm_email: 'Demo@Example.test' },
    ])
  })

  it('can cancel the deletion form', async () => {
    const { events } = await openProfile()
    await events.click(screen.getByRole('button', { name: 'Account' }))
    await events.click(screen.getByRole('button', { name: 'Delete account' }))
    await events.type(
      screen.getByLabelText('Type your email to confirm'),
      'demo@example.test',
    )
    await events.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByLabelText('Type your email to confirm'),
    ).not.toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(screen.getByLabelText('Type your email to confirm')).toHaveValue('')
  })
})
