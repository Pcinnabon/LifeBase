import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { hideToast } from '@/components/toastStore'
import { json, type FakeRoutes } from '@/test/fakeApi'
import { demoPerson, demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, openWatchlist } from '@/test/openWatchlist'

afterEach(() => {
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.restoreAllMocks()
})

const list = demoWatchlist('Movie night')
const LINK = 'http://localhost:3000/invite/token1'

async function createLink() {
  const page = openWatchlist(`/watchlist/${list.id}/invite`, [list])
  await page.events.click(
    await screen.findByRole('button', { name: 'Create link' }),
  )
  const dialog = await screen.findByRole('dialog', { name: 'Link ready' })
  return { ...page, dialog, ready: within(dialog) }
}

/** user-event brings a clipboard of its own: replace it after the page has opened. */
function clipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })
}

describe('invitations to a watchlist', () => {
  it('gives the owner a link with a QR code to copy, and revokes it', async () => {
    const { calls, events, dialog, ready } = await createLink()
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => {})
    clipboard(writeText)
    // The window has the focus: the keyboard of a phone stays closed.
    expect(dialog).toHaveFocus()
    expect(ready.getByLabelText('Link')).toHaveValue(LINK)
    expect(dialog).toHaveTextContent('Until January 8')
    expect(
      ready.getByRole('img', { name: 'QR code of the invitation link' }),
    ).toBeVisible()
    await events.click(ready.getAllByRole('button', { name: 'Copy link' })[0])
    expect(writeText).toHaveBeenCalledWith(LINK)
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
    await events.click(ready.getByRole('button', { name: 'Done' }))

    await events.click(await screen.findByRole('button', { name: /Revoke/ }))
    const question = within(await screen.findByRole('alertdialog'))
    await events.click(question.getByRole('button', { name: 'Revoke' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /Revoke/ }),
      ).not.toBeInTheDocument(),
    )
    expect(bodies(calls, 'DELETE', /\/invites\//)).toHaveLength(1)
  })

  it('copies the old way when the clipboard is refused, and says when that fails too', async () => {
    const { events, ready } = await createLink()
    clipboard(async () => {
      throw new DOMException('Write permission denied.', 'NotAllowedError')
    })
    const execCommand = vi.fn<(command: string) => boolean>(() => true)
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
    })
    const [copy] = ready.getAllByRole('button', { name: 'Copy link' })
    await events.click(copy)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(ready.queryByText(/Could not copy/)).not.toBeInTheDocument()

    execCommand.mockReturnValue(false)
    await events.click(copy)
    expect(await ready.findByText(/Could not copy here/)).toBeVisible()
    expect(ready.getByLabelText('Link')).toHaveFocus()
  })

  it('shares the link and saves the QR code as a picture', async () => {
    const share = vi.fn<typeof navigator.share>(async () => {})
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    })
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'share')
    })
    const fill = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test double: only the drawing calls the page uses
      { fillRect: fill, fillStyle: '' } as unknown as CanvasRenderingContext2D,
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
      done(new Blob(['png'], { type: 'image/png' })),
    )
    URL.createObjectURL = vi.fn(() => 'blob:picture')
    const revoke = vi.fn<(address: string) => void>()
    URL.revokeObjectURL = revoke

    const { events, ready } = await createLink()
    await events.click(ready.getByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith({
      title: 'Invitation to a watchlist',
      url: LINK,
    })

    const download = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    await events.click(ready.getByRole('button', { name: 'Save QR code' }))
    await waitFor(() => expect(download).toHaveBeenCalled())
    expect(fill).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:picture')
  })

  it('stops at the limit and says why', async () => {
    const { events } = openWatchlist(`/watchlist/${list.id}/invite`, [list], {
      before: ({ method, path }) =>
        method === 'POST' && path.endsWith('/invites')
          ? json(409, { error: { code: 'invite_limit_reached' } })
          : undefined,
    })
    await events.click(
      await screen.findByRole('button', { name: 'Create link' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many invitations are open',
    )
  })

  it('sends a member who is not the owner to the settings', async () => {
    const theirs = demoWatchlist('Anime club', {
      my_role: 'member',
      member_count: 2,
    })
    const { router } = openWatchlist(`/watchlist/${theirs.id}/invite`, [theirs])
    await screen.findByRole('heading', { name: 'Watchlist settings' })
    expect(router.state.location.pathname).toBe(
      `/watchlist/${theirs.id}/settings`,
    )
  })
})

const leo = demoPerson()
const owen = demoPerson({
  user_id: '00000000-0000-4000-8000-000000000004',
  display_name: 'Owen Peters',
  username: 'owen_demo',
  is_known: false,
})
const mia = demoPerson({
  user_id: '00000000-0000-4000-8000-000000000005',
  display_name: 'Mia',
  username: 'mia_demo',
  is_member: true,
})

function openPeople(people = [leo, owen, mia], before?: FakeRoutes) {
  return openWatchlist(`/watchlist/${list.id}/invite`, [list], {
    people,
    before,
  })
}

const block = async (name: string) =>
  within(await screen.findByRole('region', { name }))

describe('inviting a member', () => {
  it('invites a person the owner knows and takes the invitation back', async () => {
    const { calls, events } = openPeople()
    const known = await block('People you know')
    // Only those who may be invited.
    expect(known.getByText('@leo_demo')).toBeInTheDocument()
    expect(known.queryByText('Mia')).not.toBeInTheDocument()

    await events.click(known.getByRole('button', { name: 'Invite Leo' }))
    expect(await screen.findByText('Invitation sent')).toBeInTheDocument()
    expect(known.getByText('Waiting')).toBeInTheDocument()
    expect(bodies(calls, 'POST', /\/invitations$/)).toEqual([
      { user_id: leo.user_id },
    ])

    await events.click(
      known.getByRole('button', { name: 'Revoke the invitation: Leo' }),
    )
    expect(
      await known.findByRole('button', { name: 'Invite Leo' }),
    ).toBeInTheDocument()
    expect(bodies(calls, 'DELETE', /\/invitations\//)).toHaveLength(1)
  })

  it('finds a person by the whole username and invites them', async () => {
    const { calls, events } = openPeople()
    const search = await block('By username')
    const field = search.getByRole('textbox', { name: 'Username' })
    await events.click(field)
    await events.paste(' @Owen_Demo')
    expect(field).toHaveValue('Owen_Demo')
    await events.keyboard('{Enter}')
    await events.click(
      await search.findByRole('button', { name: 'Invite Owen Peters' }),
    )
    expect(await screen.findByText('Invitation sent')).toBeInTheDocument()
    expect(field).toHaveValue('')
    // They stay here: the owner does not know them, but can take the invitation back.
    expect(search.getByText('Waiting')).toBeInTheDocument()
    expect(calls.filter(({ path }) => path.includes('/search?'))).toEqual([
      expect.objectContaining({
        path: `/api/v1/watchlists/${list.id}/people-to-invite/search?username=owen_demo`,
      }),
    ])
  })

  it('says when nobody has the username, and does not ask about an impossible one', async () => {
    const { calls, events } = openPeople()
    const search = await block('By username')
    const field = search.getByRole('textbox', { name: 'Username' })
    const nobody = 'Nobody has this username. Check every letter.'
    await events.type(field, 'no')
    await events.click(search.getByRole('button', { name: 'Find' }))
    expect(search.getByText(nobody)).toBeInTheDocument()
    expect(calls.filter(({ path }) => path.includes('/search?'))).toEqual([])
    await events.type(field, 'body')
    expect(search.queryByText(nobody)).not.toBeInTheDocument()
    await events.type(field, '{Enter}')
    expect(await search.findByText(nobody)).toBeInTheDocument()
  })

  it('does not invite a member again', async () => {
    const { events } = openPeople()
    const search = await block('By username')
    await events.type(
      search.getByRole('textbox', { name: 'Username' }),
      'mia_demo{Enter}',
    )
    expect(await search.findByText('Already a member')).toBeInTheDocument()
    expect(
      search.queryByRole('button', { name: 'Invite Mia' }),
    ).not.toBeInTheDocument()
  })

  it('says why a person cannot be invited now', async () => {
    const { events } = openPeople([leo], ({ method, path }) =>
      method === 'POST' && path.endsWith('/invitations')
        ? json(409, { error: { code: 'person_invited_too_often' } })
        : undefined,
    )
    const known = await block('People you know')
    await events.click(known.getByRole('button', { name: 'Invite Leo' }))
    expect(
      await screen.findByText(/already invited this person several times/),
    ).toBeInTheDocument()
    expect(known.getByRole('button', { name: 'Invite Leo' })).toBeEnabled()
  })

  it('shows what became of an invitation that was answered meanwhile', async () => {
    let answered = false
    const waiting = {
      ...leo,
      invitation: {
        id: 'sent',
        created_at: '2026-01-01T00:00:00Z',
        expires_at: '2026-01-08T00:00:00Z',
      },
    }
    const { events } = openPeople([waiting], ({ method, path }) => {
      if (method === 'DELETE') {
        answered = true
        return json(404, { error: { code: 'invitation_not_found' } })
      }
      return answered && path.includes('/people-to-invite')
        ? json(200, { total: 0, limit: 100, offset: 0, items: [] })
        : undefined
    })
    const known = await block('People you know')
    await events.click(
      known.getByRole('button', { name: 'Revoke the invitation: Leo' }),
    )
    expect(await known.findByText(/will appear here/)).toBeInTheDocument()
    expect(screen.queryByText(/no longer open/)).not.toBeInTheDocument()
  })
})
