import {
  IsRestoringProvider,
  onlineManager,
  QueryClientProvider,
} from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lazy, useState } from 'react'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getGetCurrentUserQueryKey } from '@/api/generated'
import { SessionGate } from '@/auth/SessionGate'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Toaster, TOAST_ACTION_TIME, TOAST_TIME } from '@/components/Toaster'
import { showToast } from '@/components/toastStore'
import { workouts } from '@/sections'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute, testQueryClient } from '@/test/render'
import { BarSave } from './BarSave'
import { BarTabs } from './BarTabs'
import { NetworkStrip } from './NetworkStrip'
import { SectionFrame } from './SectionFrame'
import { syncStatusBar } from './statusBar'

afterEach(() => {
  onlineManager.setOnline(true)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the offline strip', () => {
  it('appears without a network and goes when it is back', () => {
    render(<NetworkStrip />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    act(() => onlineManager.setOnline(false))
    expect(screen.getByRole('status')).toHaveTextContent(
      'You’re offlineReconnect to make changes',
    )
    act(() => onlineManager.setOnline(true))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says what being offline means on the page', () => {
    onlineManager.setOnline(false)
    render(<NetworkStrip detail="Reconnect to enable this section" />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Reconnect to enable this section',
    )
  })

  it('asks the server again on "Refresh"', async () => {
    onlineManager.setOnline(false)
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response('{}')),
    )
    render(<NetworkStrip />)
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() =>
      expect(screen.queryByRole('status')).not.toBeInTheDocument(),
    )
  })

  it('shows the saved profile and pages without a network', async () => {
    const calls = fakeApi(demoUser())
    onlineManager.setOnline(false)
    const client = testQueryClient()
    client.setQueryData(getGetCurrentUserQueryKey(), demoUser())
    renderRoute('/profile', client)
    expect(
      await screen.findByRole('heading', { name: 'Profile' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'You’re offlineReconnect to make changes',
    )
    // Nothing was asked of the server while offline.
    expect(calls).toHaveLength(0)
  })

  it('says nothing about the device while the code and the saved data load', () => {
    onlineManager.setOnline(false)
    const Never = lazy(() => new Promise<never>(() => {}))
    const router = createMemoryRouter([
      {
        element: <SectionFrame section={workouts} shape="cards" />,
        children: [{ path: '/', element: <Never /> }],
      },
    ])
    const { unmount } = render(<RouterProvider router={router} />)
    expect(screen.queryByText(/not on the device/)).toBeNull()
    unmount()

    fakeApi(null)
    render(
      <QueryClientProvider client={testQueryClient()}>
        <IsRestoringProvider value>
          <RouterProvider
            router={createMemoryRouter([
              { path: '/', element: <SessionGate /> },
            ])}
          />
        </IsRestoringProvider>
      </QueryClientProvider>,
    )
    expect(
      screen.getByRole('status', { name: 'Opening LifeBase' }),
    ).toBeInTheDocument()
  })

  it('opens a page of its own when nothing is saved', async () => {
    fakeApi(demoUser())
    onlineManager.setOnline(false)
    renderRoute('/')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You’re offlineNothing is saved on this device yet.',
    )
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
  })
})

describe('tabs of the bar', () => {
  it('mark the open one and show counts', async () => {
    const select = vi.fn()
    render(
      <BarTabs
        label="Status"
        current="all"
        tabs={[
          { id: 'all', label: 'All', count: 9, onSelect: select },
          { id: 'done', label: 'Watched', count: 3, onSelect: select },
        ]}
      />,
    )
    const tabs = within(screen.getByRole('navigation', { name: 'Status' }))
    expect(tabs.getByRole('button', { name: 'All 9' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await userEvent.click(tabs.getByRole('button', { name: 'Watched 3' }))
    expect(select).toHaveBeenCalledOnce()
  })
})

describe('saving in the bar', () => {
  it('appears with the first change and waits for a valid value', () => {
    const { rerender } = render(<BarSave changed={false} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    rerender(<BarSave changed valid={false} />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    rerender(<BarSave changed />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    rerender(<BarSave changed pending />)
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  })
})

describe('leaving a page with changes', () => {
  function Editor({ onSave }: { onSave: () => Promise<unknown> }) {
    const [text, setText] = useState('')
    return (
      <>
        <input
          aria-label="Name"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Link to="/away">Leave</Link>
        <LeaveGuard
          changed={text !== ''}
          text="The name was changed."
          onSave={onSave}
        />
      </>
    )
  }

  function open(onSave: () => Promise<unknown> = async () => undefined) {
    const router = createMemoryRouter(
      [
        { path: '/', element: <Editor onSave={onSave} /> },
        { path: '/away', element: <p>Another page</p> },
      ],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)
    return userEvent.setup()
  }

  async function changeAndLeave(events: ReturnType<typeof userEvent.setup>) {
    await events.type(screen.getByLabelText('Name'), 'New')
    await events.click(screen.getByRole('link', { name: 'Leave' }))
    return within(await screen.findByRole('dialog', { name: 'Save changes?' }))
  }

  it('lets go at once when nothing has changed', async () => {
    const events = open()
    await events.click(screen.getByRole('link', { name: 'Leave' }))
    expect(await screen.findByText('Another page')).toBeInTheDocument()
  })

  it('saves and goes on', async () => {
    const save = vi.fn(async () => undefined)
    const events = open(save)
    const dialog = await changeAndLeave(events)
    await events.click(dialog.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(save).toHaveBeenCalledOnce()
  })

  it('goes on without saving', async () => {
    const save = vi.fn(async () => undefined)
    const events = open(save)
    const dialog = await changeAndLeave(events)
    await events.click(dialog.getByRole('button', { name: 'Don’t save' }))
    expect(await screen.findByText('Another page')).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('stays with the input after Escape and after a failed save', async () => {
    const events = open(() => Promise.reject(new Error('refused')))
    await changeAndLeave(events)
    await events.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    await events.click(screen.getByRole('link', { name: 'Leave' }))
    await events.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    expect(screen.getByLabelText('Name')).toHaveValue('New')
  })
})

describe('short messages', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  const wait = (time: number) => {
    act(() => {
      vi.advanceTimersByTime(time)
    })
  }

  it('come, stay for a moment and leave', () => {
    render(<Toaster />)
    act(() => showToast({ text: 'Time zone updated' }))
    expect(screen.getByText('Time zone updated')).toBeInTheDocument()
    wait(TOAST_TIME - 100)
    expect(screen.getByText('Time zone updated')).toBeInTheDocument()
    wait(100)
    wait(250)
    expect(screen.queryByText('Time zone updated')).not.toBeInTheDocument()
  })

  it('offer an action for longer, and a new one replaces the old one', () => {
    const undo = vi.fn()
    render(<Toaster />)
    act(() => showToast({ text: 'First' }))
    act(() =>
      showToast({
        text: 'Workout skipped',
        section: 'workouts',
        action: { label: 'Undo', onSelect: undo },
      }),
    )
    expect(screen.queryByText('First')).not.toBeInTheDocument()
    wait(TOAST_ACTION_TIME - 100)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledOnce()
    expect(screen.queryByText('Workout skipped')).not.toBeInTheDocument()
  })
})

describe('a page that did not load', () => {
  it('says why and tries again', async () => {
    const retry = vi.fn()
    render(<LoadFailed error={new Error('x')} onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})

describe('a page that is loading', () => {
  it('has the shape of its content', () => {
    render(<PageLoading />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  })

  it('says that it is not on the device when there is no network', async () => {
    onlineManager.setOnline(false)
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => new Response('{}')),
    )
    render(<PageLoading />)
    expect(
      screen.getByRole('heading', { name: 'You’re offline' }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Loading…')).toBeInTheDocument()
  })
})

describe('the status bar of a phone', () => {
  it('takes the colour of the top bar', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#ffffff">'
    document.body.innerHTML =
      '<header class="page-bar" style="--bar: #1f4fff"></header>'
    syncStatusBar()
    expect(document.querySelector('meta')?.content).toBe('#1f4fff')
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })
})
