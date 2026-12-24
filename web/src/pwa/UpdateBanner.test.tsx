import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as outbox from '@/workouts/outbox'
import { AppUpdate } from './AppUpdate'
import { resetAppStart } from './appStart'
import { useHoldAppUpdate } from './hold'
import * as register from './register'
import { UpdateBanner } from './UpdateBanner'
import { resetUpdateOffer } from './updateOffer'

/** The app looks after new versions, Today offers them. */
function App() {
  return (
    <>
      <AppUpdate />
      <UpdateBanner />
    </>
  )
}

beforeEach(() => {
  resetUpdateOffer()
  resetAppStart()
  // The member is already using the app: a new version is offered, not applied.
  fireEvent.pointerDown(window)
})

afterEach(() => {
  vi.restoreAllMocks()
})

function newVersion() {
  const apply = vi.fn()
  vi.spyOn(register, 'useAppUpdate').mockReturnValue({ available: true, apply })
  return apply
}

function Hold({ active }: { active: boolean }) {
  useHoldAppUpdate(active)
  return null
}

describe('UpdateBanner', () => {
  it('stays hidden without a new version', () => {
    render(<App />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers a new version and reloads into it', async () => {
    const apply = newVersion()
    render(<App />)
    expect(screen.getByText('A new version is ready')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(apply).toHaveBeenCalledOnce()
  })

  it('stays away after it is closed, also when Today opens again', async () => {
    const apply = newVersion()
    const { rerender } = render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    rerender(<AppUpdate />)
    rerender(<App />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(apply).not.toHaveBeenCalled()
  })

  it('waits while a page holds the update and comes back after it', () => {
    newVersion()
    const { rerender } = render(
      <>
        <Hold active />
        <App />
      </>,
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    rerender(
      <>
        <Hold active={false} />
        <App />
      </>,
    )
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  describe('right after the app starts', () => {
    beforeEach(() => {
      resetAppStart()
    })

    it('applies a new version at once, without the banner', async () => {
      vi.spyOn(outbox, 'changesWaiting').mockResolvedValue(false)
      const apply = newVersion()
      render(<App />)
      await waitFor(() => expect(apply).toHaveBeenCalledOnce())
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('offers it instead while workout changes wait to be sent', async () => {
      const waiting = vi.spyOn(outbox, 'changesWaiting').mockResolvedValue(true)
      const apply = newVersion()
      render(<App />)
      await waitFor(() => expect(waiting).toHaveBeenCalled())
      expect(await screen.findByRole('status')).toBeInTheDocument()
      expect(apply).not.toHaveBeenCalled()
    })

    it('waits while a page holds the update', async () => {
      vi.spyOn(outbox, 'changesWaiting').mockResolvedValue(false)
      const apply = newVersion()
      render(
        <>
          <Hold active />
          <App />
        </>,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(apply).not.toHaveBeenCalled()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('offers it once the member has tapped something', () => {
      fireEvent.pointerDown(window)
      const apply = newVersion()
      render(<App />)
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(apply).not.toHaveBeenCalled()
    })
  })
})
