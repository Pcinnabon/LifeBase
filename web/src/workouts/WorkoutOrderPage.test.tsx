import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { demoToday, demoPractice, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('persists the order of active programs only and appends unranked programs', async () => {
  const first = demoToday()
  const second = demoToday({ program_id: crypto.randomUUID(), name: 'Balance' })
  const calls = fakeApi(
    demoUser({
      workout_program_order: [crypto.randomUUID(), second.program_id],
    }),
    fakeWorkouts([first, second, demoPractice()]),
  )
  const events = userEvent.setup()
  renderRoute('/workouts/order')
  await events.click(
    await screen.findByRole('button', { name: 'Move up · Home basics' }),
  )
  await waitFor(() =>
    expect(calls).toContainEqual({
      method: 'PATCH',
      path: '/api/v1/auth/me',
      body: { workout_program_order: [first.program_id, second.program_id] },
    }),
  )
  expect(
    await screen.findByRole('button', { name: 'Move up · Balance' }),
  ).toBeVisible()
})
