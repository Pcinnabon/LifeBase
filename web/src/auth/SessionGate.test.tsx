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
    expect(screen.getByRole('status')).toHaveTextContent('Your session expired')
    expect(client.getQueryData(getGetCurrentUserQueryKey())).toBeUndefined()
    expect(client.getQueryData(getGetWorkoutsTodayQueryKey())).toBeUndefined()
    expect(localStorage.getItem(draft)).toBeNull()
  })

  it('does not speak of a session to a new visitor', async () => {
    fakeApi(null)
    renderRoute('/')
    await screen.findByRole('link', { name: 'Sign in with Google' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says once that signing in has cancelled the deletion', async () => {
    fakeApi(demoUser())
    const { router } = renderRoute('/?deletion_cancelled=1')
    expect(
      await screen.findByText('Account deletion cancelled'),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
  })

  it('ends a session of an account that is being deleted', async () => {
    const calls = fakeApi(
      demoUser({ deletion_scheduled_at: '2026-02-01T12:00:00Z' }),
    )
    renderRoute('/workouts')
    expect(
      await screen.findByText(
        'Your account will be deleted on February 1, 2026. Sign in before then and the deletion is cancelled.',
      ),
    ).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Sign in with Google' }),
    ).toBeInTheDocument()
    expect(calls).toContainEqual(
      expect.objectContaining({ method: 'POST', path: '/api/v1/auth/logout' }),
    )
  })
})
