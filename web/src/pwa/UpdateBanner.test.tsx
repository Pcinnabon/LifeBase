import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as outbox from '@/workouts/outbox'
import { resetAppStart } from './appStart'
import { useHoldAppUpdate } from './hold'
import * as register from './register'
import { UpdateBanner } from './UpdateBanner'

beforeEach(() => {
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
    render(<UpdateBanner />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('offers a new version and reloads into it', async () => {
    const apply = newVersion()
    render(<UpdateBanner />)
    expect(
      screen.getByText('A new version of LifeBase is ready.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(apply).toHaveBeenCalledOnce()
  })

  it('goes away with "Later" until the next launch', async () => {
    const apply = newVersion()
    render(<UpdateBanner />)
    await userEvent.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(apply).not.toHaveBeenCalled()
  })

  it('waits while a page holds the update and comes back after it', () => {
    newVersion()
    const { rerender } = render(
      <>
        <Hold active />
        <UpdateBanner />
      </>,
    )
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    rerender(
      <>
        <Hold active={false} />
        <UpdateBanner />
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
      render(<UpdateBanner />)
      await waitFor(() => expect(apply).toHaveBeenCalledOnce())
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('offers it instead while workout changes wait to be sent', async () => {
      const waiting = vi.spyOn(outbox, 'changesWaiting').mockResolvedValue(true)
      const apply = newVersion()
      render(<UpdateBanner />)
      await waitFor(() => expect(waiting).toHaveBeenCalled())
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(apply).not.toHaveBeenCalled()
    })

    it('waits while a page holds the update', async () => {
      vi.spyOn(outbox, 'changesWaiting').mockResolvedValue(false)
      const apply = newVersion()
      render(
        <>
          <Hold active />
          <UpdateBanner />
        </>,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(apply).not.toHaveBeenCalled()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('offers it once the member has tapped something', () => {
      fireEvent.pointerDown(window)
      const apply = newVersion()
      render(<UpdateBanner />)
      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(apply).not.toHaveBeenCalled()
    })
  })
})
