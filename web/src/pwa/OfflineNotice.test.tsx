import { onlineManager } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getGetCurrentUserQueryKey } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute, testQueryClient } from '@/test/render'
import { OfflineNotice } from './OfflineNotice'

afterEach(() => {
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

describe('OfflineNotice', () => {
  it('appears without a network and goes when it is back', () => {
    render(<OfflineNotice />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    act(() => onlineManager.setOnline(false))
    expect(screen.getByRole('status')).toHaveTextContent(
      'No network: showing the data loaded last',
    )
    act(() => onlineManager.setOnline(true))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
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
    expect(screen.getByText(/No network: showing/)).toBeInTheDocument()
    // Nothing was asked of the server while offline.
    expect(calls).toHaveLength(0)
  })

  it('says there is no connection when nothing is saved', async () => {
    fakeApi(demoUser())
    onlineManager.setOnline(false)
    renderRoute('/')
    expect(
      await screen.findByText(
        'No connection to the server. Check your internet connection.',
      ),
    ).toBeInTheDocument()
  })
})
