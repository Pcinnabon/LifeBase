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
import {
  createMemoryRouter,
  Link,
  MemoryRouter,
  RouterProvider,
} from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getGetCurrentUserQueryKey } from '@/api/generated'
import { SessionGate } from '@/auth/SessionGate'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Toaster, TOAST_ACTION_TIME, TOAST_TIME } from '@/components/Toaster'
import { showToast } from '@/components/toastStore'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { workouts } from '@/sections'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute, testQueryClient } from '@/test/render'
import { BarSave } from './BarSave'
import { BarTabs } from './BarTabs'
import { NetworkStrip } from './NetworkStrip'
import { PageBar } from './PageBar'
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

  describe('with a line under the open one', () => {
    /** The places the line was put in at once, without a slide. */
    let drawn: string[] = []
    const frame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve)
      })
    beforeEach(async () => {
      // The bar of the test before hands its line on until the next frame.
      await frame()
      drawn = []
      // Every tab is 80 px wide with 16 px between them.
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: Element) {
          if (this instanceof HTMLSpanElement && this.ariaHidden === 'true') {
            drawn.push(this.style.translate)
          }
          const index = [...(this.parentElement?.children ?? [])].indexOf(this)
          return this.matches('nav > a')
            ? new DOMRect(20 + index * 96, 0, 80, 46)
            : new DOMRect(0, 0, 400, 46)
        },
      )
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    const bar = (current: string, label = 'Section') => (
      <BarTabs
        label={label}
        current={current}
        tabs={[
          { id: 'today', label: 'Today', to: '/' },
          { id: 'stats', label: 'Statistics', to: '/stats' },
        ]}
      />
    )
    const line = () =>
      screen
        .getByRole('navigation')
        .querySelector<HTMLElement>('span[aria-hidden]')!.style

    it('goes on from the last page to the next one', async () => {
      const router = createMemoryRouter([
        { path: '/', element: <div>{bar('today')}</div> },
        { path: '/stats', element: <section>{bar('stats')}</section> },
      ])
      render(<RouterProvider router={router} />)
      expect(line().translate).toBe('20px')
      expect(line().scale).toBe('0.8 1')
      expect(drawn).toEqual(['20px'])
      await userEvent.click(screen.getByRole('link', { name: 'Statistics' }))
      expect(line().translate).toBe('116px')
      // The new page has the line where it was, and it slides from there.
      expect(drawn).toEqual(['20px', '20px'])
    })

    it('starts anew in another section and after a while', async () => {
      const view = render(<MemoryRouter>{bar('stats')}</MemoryRouter>)
      view.rerender(
        <MemoryRouter key="other">{bar('today', 'Other')}</MemoryRouter>,
      )
      expect(drawn).toEqual(['116px', '20px'])
      view.unmount()
      await frame()
      render(<MemoryRouter>{bar('stats', 'Other')}</MemoryRouter>)
      expect(drawn).toEqual(['116px', '20px', '116px'])
    })
  })
})

describe('the way out of a page', () => {
  /** A page inside Workouts, opened by a link from the given address. */
  function openFrom(from: string) {
    const router = createMemoryRouter(
      [
        { path: from, element: <Link {...inner(from)}>Open</Link> },
        {
          path: '/workouts/programs/1',
          element: <PageBar title="Program" back="/workouts/programs" />,
        },
        { path: '/workouts/programs', element: <p>All programs</p> },
      ],
      { initialEntries: [from] },
    )
    render(<RouterProvider router={router} />)
    return router
  }
  const inner = (from: string) => ({
    to: '/workouts/programs/1',
    state: { from },
  })

  it('is one level up from a page inside a section', async () => {
    const router = openFrom('/workouts/calendar')
    await userEvent.click(screen.getByRole('link', { name: 'Open' }))
    expect(screen.getAllByRole('link')).toHaveLength(1)
    await userEvent.click(screen.getByRole('link', { name: 'Back' }))
    expect(router.state.location.pathname).toBe('/workouts/programs')
  })

  it('is Today for a page that was opened from it', async () => {
    const router = openFrom('/')
    await userEvent.click(screen.getByRole('link', { name: 'Open' }))
    await userEvent.click(screen.getByRole('link', { name: 'Back' }))
    expect(router.state.location.pathname).toBe('/')
    // It goes back in the history: Back of the phone does not open the page again.
    expect(router.state.historyAction).toBe('POP')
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

  it('are pushed away with a finger, but not by a small or a wrong move', () => {
    // jsdom knows no fingers to hold.
    vi.spyOn(Element.prototype, 'setPointerCapture').mockReturnValue()
    const undo = vi.fn()
    render(<Toaster />)
    act(() =>
      showToast({
        text: 'Workout skipped',
        action: { label: 'Undo', onSelect: undo },
      }),
    )
    const button = screen.getByRole('button', { name: 'Undo' })
    const push = (x: number, y: number) => {
      const at = (clientX: number, clientY: number) => ({
        clientX,
        clientY,
        isPrimary: true,
        button: 0,
      })
      fireEvent.pointerDown(button, at(100, 100))
      fireEvent.pointerMove(button, at(100 + x / 2, 100 + y / 2))
      // Slow enough not to be a throw.
      wait(500)
      fireEvent.pointerMove(button, at(100 + x, 100 + y))
      fireEvent.pointerUp(button, at(100 + x, 100 + y))
      fireEvent.click(button)
      wait(250)
    }
    push(20, 0)
    // Up on a phone is away from its edge.
    push(0, -200)
    expect(screen.getByText('Workout skipped')).toBeInTheDocument()
    push(0, 80)
    expect(screen.queryByText('Workout skipped')).not.toBeInTheDocument()
    // The finger began on the button and moved: that is no tap.
    expect(undo).not.toHaveBeenCalled()

    act(() => showToast({ text: 'Saved' }))
    const message = screen.getByText('Saved')
    fireEvent.pointerDown(message, { clientX: 200, isPrimary: true })
    fireEvent.pointerMove(message, { clientX: 100, isPrimary: true })
    fireEvent.pointerUp(message, { clientX: 100, isPrimary: true })
    wait(250)
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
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

  it('goes dark under a window and under a window over it, and light again', async () => {
    document.head.innerHTML = '<meta name="theme-color" content="#ffffff">'
    const colour = () => document.querySelector('meta')?.content
    const windows = (form: boolean, question: boolean) => (
      <>
        <header className="page-bar" style={{ '--bar': '#1f4fff' }} />
        <Dialog open={form}>
          <DialogContent sheet aria-describedby={undefined}>
            <DialogTitle>Goal</DialogTitle>
          </DialogContent>
        </Dialog>
        <AlertDialog open={question}>
          <AlertDialogContent aria-describedby={undefined}>
            <AlertDialogTitle>Delete?</AlertDialogTitle>
          </AlertDialogContent>
        </AlertDialog>
      </>
    )
    const { rerender, unmount } = render(windows(true, false))
    expect(colour()).toBe('#102a87')
    rerender(windows(true, true))
    expect(colour()).toBe('#091648')
    rerender(windows(true, false))
    await waitFor(() => expect(colour()).toBe('#102a87'))
    rerender(windows(false, false))
    await waitFor(() => expect(colour()).toBe('#1f4fff'))
    unmount()
    document.head.innerHTML = ''
  })
})
