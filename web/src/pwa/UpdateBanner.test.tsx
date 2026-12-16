import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useHoldAppUpdate } from './hold'
import * as register from './register'
import { UpdateBanner } from './UpdateBanner'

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
})
