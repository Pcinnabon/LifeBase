import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getGetCurrentUserQueryKey,
  getGetWorkoutsTodayQueryKey,
} from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { renderRoute, testQueryClient } from '@/test/render'
import { draftKey } from '@/workouts/editor/storage'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SessionGate', () => {
  it('erases the saved data when the session has ended', async () => {
    const user = demoUser()
    // The server no longer knows the session (it expired or was revoked).
    fakeApi(null)
    const client = testQueryClient()
    // A profile and a page's data still in memory, as restored from the device.
    client.setQueryData(getGetCurrentUserQueryKey(), user, {
      updatedAt: Date.now() - 10 * 60_000,
    })
    client.setQueryData(getGetWorkoutsTodayQueryKey(), {
      date: '2026-01-05',
      programs: [],
    })
    const draft = draftKey(user.id, 'new')
    localStorage.setItem(draft, '{}')

    renderRoute('/', client)

    expect(
      await screen.findByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
    expect(client.getQueryData(getGetCurrentUserQueryKey())).toBeUndefined()
    expect(client.getQueryData(getGetWorkoutsTodayQueryKey())).toBeUndefined()
    expect(localStorage.getItem(draft)).toBeNull()
  })
})
