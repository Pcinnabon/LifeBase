import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoUser, fakeApi, json } from '@/test/fakeApi'
import { combine } from '@/test/fakePrograms'
import { demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

const TODAY = '/api/v1/workouts/today'

/** A finger that comes down on `from` and goes through the points. */
function pull(from: Element, ...ways: [right: number, down: number][]) {
  const at = (right: number, down: number) => ({
    touches: [
      {
        identifier: 0,
        target: from,
        clientX: 200 + right,
        clientY: 100 + down,
      },
    ],
  })
  fireEvent.touchStart(from, at(0, 0))
  for (const way of ways) fireEvent.touchMove(from, at(...way))
  fireEvent.touchEnd(from, { touches: [] })
}

const circle = () => document.querySelector<HTMLElement>('.pull-circle')!

describe('pulling a page down', () => {
  beforeEach(() => {
    onlineManager.setOnline(true)
  })
  afterEach(() => {
    onlineManager.setOnline(true)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  async function openToday(answer?: () => Response | undefined) {
    const calls = fakeApi(
      demoUser({ enabled_sections: ['workouts'] }),
      combine(
        ({ path }) => (path === TODAY ? answer?.() : undefined),
        fakeWorkouts([demoToday()]),
      ),
    )
    renderRoute('/workouts')
    const asked = () =>
      calls.filter(({ path }) => path === '/api/v1/auth/me').length
    expect(await screen.findByText('Home basics')).toBeInTheDocument()
    expect(asked()).toBe(1)
    return { page: screen.getByRole('main'), asked }
  }

  it('asks for the data again and leaves the page as it is', async () => {
    const { page, asked } = await openToday()
    // The gesture of the browser would load the whole website again.
    expect(document.documentElement.style.overscrollBehaviorY).toBe('none')
    pull(page, [0, 10], [0, 160])
    expect(circle()).toHaveAttribute('data-state', 'busy')
    expect(screen.getByText('Refreshing…')).toBeInTheDocument()
    await waitFor(() => expect(asked()).toBe(2))
    expect(page).toBeInTheDocument()
    await waitFor(() => expect(circle()).not.toHaveAttribute('data-state'), {
      timeout: 3000,
    })
    expect(screen.queryByText('Refreshing…')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does nothing after a short pull, sideways, or below the top', async () => {
    const { page, asked } = await openToday()
    pull(page, [0, 10], [0, 80])
    expect(circle()).toHaveAttribute('data-state', 'back')
    pull(page, [30, 10], [30, 200])
    pull(page, [0, 10], [0, 200], [0, 20])
    vi.stubGlobal('scrollY', 40)
    pull(page, [0, 10], [0, 200])
    vi.stubGlobal('scrollY', 0)
    // Something of its own follows the finger here.
    const own = document.createElement('div')
    own.style.touchAction = 'none'
    page.append(own)
    pull(own, [0, 10], [0, 200])
    // A window lies outside the portal.
    pull(document.body, [0, 10], [0, 200])
    expect(circle()).not.toHaveAttribute('data-state', 'busy')
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(asked()).toBe(1)
  })

  it('stops turning when the network is gone', async () => {
    const { page, asked } = await openToday()
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('no network')))
    act(() => onlineManager.setOnline(false))
    pull(page, [0, 10], [0, 160])
    expect(circle()).toHaveAttribute('data-state', 'busy')
    await waitFor(() => expect(circle()).not.toHaveAttribute('data-state'), {
      timeout: 3000,
    })
    expect(asked()).toBe(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says when something was not refreshed', async () => {
    let broken = false
    const { page } = await openToday(() =>
      broken ? json(403, { error: { code: 'forbidden' } }) : undefined,
    )
    broken = true
    pull(page, [0, 10], [0, 160])
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Some of it was not refreshed. Try again.',
    )
    // What was there stays.
    expect(screen.getByText('Home basics')).toBeInTheDocument()
  })
})
