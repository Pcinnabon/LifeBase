import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n, { resources } from '@/i18n'
import { AVATAR_MAX_BYTES } from '@/profile/limits'
import {
  demoUser,
  fakeApi,
  TAKEN_USERNAME,
  type ApiCall,
  type FakeRoutes,
} from '@/test/fakeApi'
import { renderRoute } from '@/test/render'
import * as timeZones from '@/timezone/timeZones'

beforeEach(() => screenIs(false))

afterEach(() => {
  onlineManager.setOnline(true)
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

async function openProfile(path = '', user = demoUser(), routes?: FakeRoutes) {
  const calls = fakeApi(user, routes)
  const events = userEvent.setup()
  renderRoute(`/profile${path}`)
  await screen.findByRole('main')
  return { calls, events }
}

const refuse: FakeRoutes = ({ method }) =>
  method === 'PATCH' ? new Response(null, { status: 503 }) : undefined

function picture(name: string, size: number): File {
  const file = new File(['x'], name, { type: 'image/png' })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

/** The tests see a phone's screen unless they say otherwise. */
function screenIs(wide: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: wide,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

const heading = (name: string) => screen.findByRole('heading', { name })

describe('the profile', () => {
  it('opens one panel at a time on a phone and leads back', async () => {
    const { events } = await openProfile()
    expect(await heading('Profile')).toBeVisible()
    expect(screen.queryByLabelText('Display name')).toBeNull()

    await events.click(screen.getByRole('link', { name: /@demo_user/ }))
    expect(await heading('Personal details')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()

    await events.click(screen.getByRole('link', { name: 'Change avatar' }))
    expect(await heading('Avatar')).toBeVisible()
    await events.click(screen.getByRole('link', { name: 'Back' }))
    expect(await heading('Personal details')).toBeVisible()
    await events.click(screen.getByRole('link', { name: 'Back' }))
    expect(await heading('Profile')).toBeVisible()
  })

  it('shows the menu and the details side by side on a wide screen', async () => {
    screenIs(true)
    const { events } = await openProfile()
    expect(await heading('Profile')).toBeVisible()
    expect(screen.getByLabelText('Display name')).toBeVisible()
    await events.click(screen.getByRole('link', { name: 'Account' }))
    expect(await heading('Account')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('leads from an unknown panel to the menu', async () => {
    await openProfile('/no-such-panel')
    expect(await heading('Profile')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible()
  })

  it('signs out after a question', async () => {
    const { events } = await openProfile()
    await events.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = within(screen.getByRole('alertdialog'))
    expect(
      dialog.getByText('Sign back in to access your data.'),
    ).toBeInTheDocument()
    await events.click(dialog.getByRole('button', { name: 'Sign out' }))
    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
  })
})

describe('personal details', () => {
  it('saves a new name with the check in the bar', async () => {
    const { calls, events } = await openProfile('/details')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()

    const name = screen.getByLabelText('Display name')
    await events.clear(name)
    expect(screen.getByText('Enter a name.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.type(name, ' New Name ')
    await events.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull(),
    )
    expect(name).toHaveValue('New Name')
    expect(changes(calls)).toEqual([{ display_name: 'New Name' }])
  })

  it('confirms a free nickname, saves it with the name and then waits', async () => {
    const { calls, events } = await openProfile('/details')
    await events.type(screen.getByLabelText('Display name'), '!')
    const field = screen.getByLabelText('Username')
    await events.clear(field)
    await events.type(field, ' New_Nick ')
    expect(await screen.findByText('This username is available.')).toBeVisible()
    await events.click(screen.getByRole('button', { name: 'Save' }))
    const dialog = within(await screen.findByRole('alertdialog'))
    expect(dialog.getByText(/will be @new_nick/)).toBeInTheDocument()
    expect(changes(calls)).toEqual([])
    await events.click(dialog.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('You can change it again on February 1, 2026'),
    ).toBeVisible()
    expect(screen.getByText('@new_nick', { selector: 'dd' })).toBeVisible()
    expect(screen.queryByLabelText('Username')).toBeNull()
    expect(changes(calls)).toEqual([
      { display_name: `${demoUser().display_name}!`, username: 'new_nick' },
    ])
  })

  it('does not save a nickname that is taken or badly formed', async () => {
    const { calls, events } = await openProfile('/details')
    const field = screen.getByLabelText('Username')
    const save = () => screen.getByRole('button', { name: 'Save' })

    await events.clear(field)
    await events.type(field, 'no-dashes')
    expect(
      screen.getByText('Use 3–30 letters A–Z, numbers or underscores.'),
    ).toBeVisible()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(save()).toBeDisabled()

    await events.clear(field)
    await events.type(field, TAKEN_USERNAME)
    expect(
      await screen.findByText('This username is taken. Try another.'),
    ).toBeVisible()
    expect(save()).toBeDisabled()
    expect(changes(calls)).toEqual([])
  })

  it('shows when a recently changed nickname can change again', async () => {
    await openProfile(
      '/details',
      demoUser({ username_change_available_at: '2026-03-05T00:00:00Z' }),
    )
    expect(screen.queryByLabelText('Username')).toBeNull()
    expect(
      screen.getByText('You can change it again on March 5, 2026'),
    ).toBeVisible()
  })

  it('asks before unsaved changes are left', async () => {
    const { calls, events } = await openProfile('/details')
    const name = screen.getByLabelText('Display name')
    await events.clear(name)
    await events.type(name, 'Mira')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText('Your new name will be Mira.')).toBeVisible()
    await events.click(dialog.getByRole('button', { name: 'Save' }))
    expect(await heading('Profile')).toBeVisible()
    expect(changes(calls)).toEqual([{ display_name: 'Mira' }])
  })

  it('keeps what was typed when saving fails', async () => {
    const { events } = await openProfile('/details', demoUser(), refuse)
    const name = screen.getByLabelText('Display name')
    await events.clear(name)
    await events.type(name, 'Mira')
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(name).toHaveValue('Mira')
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  })

  it('only shows the details without a network', async () => {
    await openProfile('/details')
    act(() => onlineManager.setOnline(false))
    expect(screen.queryByLabelText('Display name')).toBeNull()
    expect(
      screen.getByText(demoUser().display_name, { selector: 'dd' }),
    ).toBeVisible()
  })
})

describe('the avatar', () => {
  const save = () => screen.getByRole('button', { name: 'Save' })

  it('previews a default before replacing an uploaded picture', async () => {
    const { calls, events } = await openProfile(
      '/avatar',
      demoUser({
        avatar_url: '/api/v1/avatars/uploaded',
        default_avatar: null,
      }),
    )
    await events.click(screen.getByRole('button', { name: 'Remove photo' }))
    await events.click(screen.getByRole('button', { name: 'Avatar 5' }))
    expect(
      screen.getByRole('button', { name: 'Avatar 5', pressed: true }),
    ).toBeInTheDocument()
    expect(changes(calls)).toEqual([])
    await events.click(save())
    expect(await heading('Profile')).toBeVisible()
    expect(changes(calls)).toEqual([{ default_avatar: 'avatar_05' }])
  })

  it('uploads the cropped photo only after confirmation', async () => {
    const { calls, events } = await openProfile('/avatar')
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
    await events.click(save())
    expect(await heading('Profile')).toBeVisible()
    expect(changes(calls, 'PUT')).toHaveLength(1)
    expect(drawImage).toHaveBeenCalledWith(
      expect.anything(),
      -384,
      -128,
      1280,
      768,
    )
  })

  it('refuses a picture over the size limit before sending it', async () => {
    const { calls } = await openProfile('/avatar')
    fireEvent.change(screen.getByTestId('avatar-file'), {
      target: { files: [picture('big.png', AVATAR_MAX_BYTES + 1)] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('errors.file_too_large'),
    )
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('ignores an empty file choice', async () => {
    const { calls } = await openProfile('/avatar')
    fireEvent.change(screen.getByTestId('avatar-file'), {
      target: { files: [] },
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })
})

describe('interface settings', () => {
  it('switches the language and theme and saves them', async () => {
    const { calls, events } = await openProfile('/interface')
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

  it('restores what the server did not save', async () => {
    const { events } = await openProfile('/interface', demoUser(), refuse)
    await events.click(screen.getByRole('button', { name: 'Dark' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Previous setting restored.',
    )
    expect(document.documentElement).not.toHaveClass('dark')
  })

  it('saves a time zone found by its city', async () => {
    const { calls, events } = await openProfile(
      '/interface',
      demoUser({ timezone: 'Europe/London' }),
    )
    await events.click(screen.getByRole('button', { name: /^London/ }))
    const dialog = within(await screen.findByRole('dialog'))
    await events.type(dialog.getByLabelText('Find a city'), 'zzz')
    expect(dialog.getByText(/No cities found/)).toBeVisible()
    await events.clear(dialog.getByLabelText('Find a city'))
    await events.type(dialog.getByLabelText('Find a city'), 'karach')
    await events.click(dialog.getByRole('button', { name: /^Karachi/ }))
    expect(await screen.findByText('Time zone updated')).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /^Karachi.*UTC\+5$/ }),
    ).toBeVisible()
    expect(changes(calls)).toEqual([{ timezone: 'Asia/Karachi' }])
  })

  it('saves nothing when the list of time zones is cancelled', async () => {
    vi.spyOn(timeZones, 'browserTimeZone').mockReturnValue('Asia/Tokyo')
    // The server refuses the zone the website saves by itself, so there is none.
    const { calls, events } = await openProfile(
      '/interface',
      demoUser({ timezone: null }),
      refuse,
    )
    await events.click(screen.getByRole('button', { name: /^Tokyo/ }))
    const dialog = await screen.findByRole('dialog')
    const before = changes(calls).length
    await events.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(changes(calls)).toHaveLength(before)
  })

  it("compares the clocks before taking the device's zone", async () => {
    vi.spyOn(timeZones, 'browserTimeZone').mockReturnValue('Asia/Tokyo')
    const { calls, events } = await openProfile(
      '/interface',
      demoUser({ timezone: 'Europe/London' }),
    )
    await events.click(screen.getByRole('button', { name: /^London/ }))
    await events.click(
      await screen.findByRole('button', { name: 'Use device time zone' }),
    )
    const dialog = within(await screen.findByRole('alertdialog'))
    expect(
      dialog.getByText(/On this device: Tokyo, .* In your profile: London, /),
    ).toBeInTheDocument()
    await events.click(dialog.getByRole('button', { name: 'Apply' }))
    await waitFor(() =>
      expect(changes(calls)).toEqual([{ timezone: 'Asia/Tokyo' }]),
    )
  })
})

describe('deleting the account', () => {
  it('needs the email and then signs out', async () => {
    const { calls, events } = await openProfile('/account')
    const [toggle] = screen.getAllByRole('button', { name: 'Delete account' })
    await events.click(toggle)
    const confirm = screen.getAllByRole('button', { name: 'Delete account' })[1]
    const email = screen.getByLabelText('Email')
    expect(confirm).toBeDisabled()
    await events.type(email, 'other@example.test')
    expect(screen.queryByText('Email doesn’t match')).toBeNull()
    await events.tab()
    expect(screen.getByText('Email doesn’t match')).toBeVisible()
    expect(confirm).toBeDisabled()
    await events.clear(email)
    await events.type(email, ' Demo@Example.test ')
    await events.click(confirm)

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your account will be deleted on February 1, 2026',
    )
    expect(changes(calls, 'POST')).toEqual([
      { confirm_email: 'Demo@Example.test' },
    ])
  })

  it('forgets the typed email when it is closed', async () => {
    const { events } = await openProfile('/account')
    const [toggle] = screen.getAllByRole('button', { name: 'Delete account' })
    await events.click(toggle)
    await events.type(screen.getByLabelText('Email'), 'demo@example.test')
    await events.click(toggle)
    expect(screen.getByLabelText('Email')).not.toBeVisible()
    await events.click(toggle)
    expect(screen.getByLabelText('Email')).toHaveValue('')
  })
})
