import { onlineManager } from '@tanstack/react-query'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hideToast } from '@/components/toastStore'
import { shrinkPhoto } from '@/lib/photo'
import { demoUser, fakeApi, json } from '@/test/fakeApi'
import { renderRoute } from '@/test/render'

vi.mock('@/lib/photo', { spy: true })

const revoked = vi.fn()

beforeEach(() => {
  let number = 0
  URL.createObjectURL = vi.fn(() => `blob:photo-${++number}`)
  revoked.mockClear()
  URL.revokeObjectURL = revoked
  // jsdom draws nothing: a picture "shrinks" to its name.
  vi.mocked(shrinkPhoto).mockImplementation((file) =>
    file.type.startsWith('image/')
      ? Promise.resolve(new Blob([file.name], { type: 'image/jpeg' }))
      : Promise.reject(new Error('Not a picture')),
  )
})
afterEach(() => {
  onlineManager.setOnline(true)
  localStorage.clear()
  for (let id = 0; id < 50; id += 1) hideToast(id)
  vi.unstubAllGlobals()
})

const receipt = { id: 'one', created_at: '2026-01-01T00:00:00Z' }
const FEEDBACK = '/api/v1/feedback'
const picture = (name: string, type = 'image/png') =>
  new File(['x'], name, { type })

async function open(
  answer: () => Response = () => json(201, receipt),
  path = '/profile/feedback',
) {
  const calls = fakeApi(demoUser(), (call) =>
    call.path === FEEDBACK ? answer() : undefined,
  )
  const events = userEvent.setup({ applyAccept: false })
  const view = renderRoute(path)
  const attach = (...files: File[]) =>
    events.upload(screen.getByTestId('photo-files'), files)
  /** The forms that were sent. */
  const sent = () =>
    vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => url === FEEDBACK)
      .map(([, init]) => {
        if (!(init?.body instanceof FormData)) throw new Error('Not a form')
        return init.body
      })
  return { ...view, calls, events, attach, sent }
}
const text = () => screen.findByRole('textbox', { name: 'What happened' })
const send = () => screen.getByRole('button', { name: 'Send' })
const crosses = () => screen.queryAllByRole('button', { name: /Remove photo/ })

describe('feedback', () => {
  it('is in the profile, sends a problem with photos and leads back', async () => {
    const { events, attach, sent, router } = await open(undefined, '/profile')
    await events.click(await screen.findByRole('link', { name: 'Feedback' }))
    expect(send()).toBeDisabled()
    await events.type(await text(), 'The timer stops')
    await attach(picture('one.png'), picture('two.png'))
    expect(crosses()).toHaveLength(2)
    await events.click(send())

    expect(
      await screen.findByText('Thank you, your message is sent'),
    ).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
    const [form] = sent()
    expect(form.get('kind')).toBe('problem')
    expect(form.get('text')).toBe('The timer stops')
    expect(form.get('app_version')).toBe(APP_VERSION)
    expect(form.get('device')).toMatch(/screen \d+×\d+/)
    expect(form.getAll('photos')).toHaveLength(2)
    // Nothing keeps the thumbnails in memory. The address changes before the form is
    // taken off the page, and only then are they given back.
    await waitFor(() => expect(revoked).toHaveBeenCalledTimes(2))
  })

  it('takes an idea, and a text of spaces is not one', async () => {
    const { events, sent } = await open()
    await events.click(await screen.findByRole('button', { name: 'Idea' }))
    const idea = screen.getByRole('textbox', { name: 'Your idea' })
    expect(idea).toHaveAccessibleDescription(
      'What is missing or could be easier.',
    )
    await events.type(idea, '   ')
    expect(send()).toBeDisabled()
    await events.type(idea, 'A dark icon')
    await events.click(send())
    await waitFor(() => expect(sent()).toHaveLength(1))
    expect(sent()[0].get('kind')).toBe('idea')
    expect(sent()[0].getAll('photos')).toEqual([])
  })

  it('takes three photos at most, and one can be replaced', async () => {
    const { events, attach } = await open()
    await text()
    await attach(...['1', '2', '3', '4'].map((name) => picture(name)))
    expect(crosses()).toHaveLength(3)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Up to 3 photos fit in one message.',
    )
    expect(screen.queryByRole('button', { name: 'Add a photo' })).toBeNull()

    await events.click(screen.getByRole('button', { name: 'Remove photo 2' }))
    expect(crosses()).toHaveLength(2)
    expect(revoked).toHaveBeenCalledWith('blob:photo-2')
    expect(screen.queryByRole('alert')).toBeNull()
    await attach(picture('5'))
    expect(crosses()).toHaveLength(3)
  })

  it('refuses a file that is not a picture and keeps the others', async () => {
    const { attach } = await open()
    await text()
    await attach(picture('notes.pdf', 'application/pdf'), picture('fine.png'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This file is not a supported picture.',
    )
    expect(crosses()).toHaveLength(1)
    fireEvent.change(screen.getByTestId('photo-files'), {
      target: { files: [] },
    })
    expect(crosses()).toHaveLength(1)
  })

  it.each([
    [500, 'internal_error', 'Couldn’t send. Your text and photos are still'],
    [429, 'rate_limited', 'That is enough messages for today.'],
  ])('keeps everything after the answer %i', async (status, code, message) => {
    let answer = json(status, { error: { code } })
    const { events, attach, sent } = await open(() => answer)
    await events.type(await text(), 'The timer stops')
    await attach(picture('one.png'))
    await events.click(send())
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(await text()).toHaveValue('The timer stops')
    expect(crosses()).toHaveLength(1)

    answer = json(201, receipt)
    await events.click(send())
    await waitFor(() => expect(sent()).toHaveLength(2))
    expect(await screen.findByText(/Thank you/)).toBeInTheDocument()
  })

  it('needs a network', async () => {
    const { events } = await open()
    await events.type(await text(), 'The timer stops')
    expect(send()).toBeEnabled()
    onlineManager.setOnline(false)
    await waitFor(() => expect(send()).toBeDisabled())
  })

  it('asks before an unsent message is lost, and can send it', async () => {
    const { events, router, sent } = await open()
    await events.type(await text(), 'The timer stops')
    await events.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('dialog', { name: 'Send the message?' })
    await events.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent()).toEqual([])
    expect(await text()).toHaveValue('The timer stops')

    await events.click(screen.getByRole('link', { name: 'Back' }))
    const again = within(await screen.findByRole('dialog'))
    expect(again.getByRole('button', { name: 'Don’t send' })).toBeEnabled()
    await events.click(again.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
    expect(sent()).toHaveLength(1)
  })

  it('keeps the words on the device once the limit of the day is reached', async () => {
    let answer = json(429, { error: { code: 'rate_limited' } })
    const { events, router, attach } = await open(() => answer)
    await events.click(await screen.findByRole('button', { name: 'Idea' }))
    const idea = () => screen.findByRole('textbox', { name: 'Your idea' })
    await events.type(await idea(), 'A dark icon')
    await attach(picture('one.png'))
    // From the question of the page that is left, as well as from the button.
    await events.click(screen.getByRole('link', { name: 'Back' }))
    const asked = within(await screen.findByRole('dialog'))
    await events.click(asked.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your text is kept on this device',
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Asking again would never end: nothing more can be sent today.
    await events.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))

    await events.click(await screen.findByRole('link', { name: 'Feedback' }))
    expect(await idea()).toHaveValue('A dark icon')
    answer = json(201, receipt)
    await events.click(send())
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
    await events.click(await screen.findByRole('link', { name: 'Feedback' }))
    expect(await text()).toHaveValue('')
  })

  it('is left without a question while nothing is written', async () => {
    const { events, router } = await open()
    await text()
    await events.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
  })
})
