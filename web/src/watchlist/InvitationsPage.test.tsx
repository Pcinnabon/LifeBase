import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { demoWatchlist } from '@/test/fakeWatchlists'
import { bodies, openWatchlist } from '@/test/openWatchlist'

afterEach(() => {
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
      expect(screen.queryByText('Active')).not.toBeInTheDocument(),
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
    expect(share).toHaveBeenCalledWith({ title: 'Invitation', url: LINK })

    const download = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    await events.click(ready.getByRole('button', { name: 'Save QR code' }))
    await waitFor(() => expect(download).toHaveBeenCalled())
    expect(fill).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:picture')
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
