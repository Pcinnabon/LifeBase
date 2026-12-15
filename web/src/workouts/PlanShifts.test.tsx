import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PlanShiftResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { fakeShifts } from '@/test/fakeShifts'
import { demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

function breakShift(workouts: number): PlanShiftResponse {
  return {
    id: 'shift-old',
    program_id: 'p',
    date: '2026-02-20',
    kind: 'break',
    workouts,
    break_days: 12,
    undoable: true,
    created_at: '2026-02-20T10:00:00Z',
  }
}

describe('the break offer', () => {
  it.each([
    ['Go back', 'accept_break'],
    ['Keep the plan', 'decline_break'],
  ])('is answered with "%s"', async (button, action) => {
    const calls = fakeApi(
      demoUser(),
      combine(
        fakeWorkouts([
          demoToday({ break_offer: { days: 12, weeks: 1, workouts: 3 } }),
        ]),
        fakePrograms([demoProgram()]),
      ),
    )
    const events = userEvent.setup()
    renderRoute('/workouts')

    const offer = await screen.findByRole('group', { name: 'After a break' })
    expect(
      within(offer).getByText(
        'Your last counted workout was 12 days ago. Go back 1 week in the plan (3 workouts) to get into shape again?',
      ),
    ).toBeInTheDocument()
    await events.click(within(offer).getByRole('button', { name: button }))

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('group', { name: 'After a break' }),
    ).not.toBeInTheDocument()
    expect(
      calls.some(
        (call) =>
          call.method === 'POST' &&
          call.path ===
            '/api/v1/programs/00000000-0000-4000-9000-000000000001/shifts' &&
          JSON.stringify(call.body) === JSON.stringify({ action }),
      ),
    ).toBe(true)
  })
})

describe('plan shifts on the program page', () => {
  function open(shifts: PlanShiftResponse[] = [], sequence = 4) {
    const program = demoProgram()
    if (program.position !== null) {
      program.position = { ...program.position, sequence }
    }
    const calls = fakeApi(
      demoUser(),
      combine(fakeShifts(shifts), fakePrograms([program])),
    )
    const events = userEvent.setup()
    renderRoute(`/workouts/programs/${program.id}`)
    return { calls, events, program }
  }

  it('moves the plan and undoes the latest move', async () => {
    const { calls, events } = open([breakShift(0)])

    const history = await screen.findByRole('list', { name: 'Shift history' })
    expect(
      within(history).getByText('After a 12-day break: plan kept'),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'A week back' }))
    expect(
      await within(history).findByText('Back 3 workouts'),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'A week forward' }))
    expect(
      await within(history).findByText('Forward 3 workouts'),
    ).toBeInTheDocument()

    // Only the latest shift can be undone.
    expect(
      within(history).getAllByRole('button', { name: 'Undo' }),
    ).toHaveLength(1)
    await events.click(within(history).getByRole('button', { name: 'Undo' }))

    await screen.findByText('Back 3 workouts')
    expect(screen.queryByText('Forward 3 workouts')).not.toBeInTheDocument()
    expect(
      calls.some(
        (call) =>
          call.method === 'DELETE' && call.path.endsWith('/shifts/shift-3'),
      ),
    ).toBe(true)
  })

  it('shows a break answered by going back', async () => {
    open([breakShift(-3)])

    expect(
      await screen.findByText('After a 12-day break: back 3 workouts'),
    ).toBeInTheDocument()
  })

  it('cannot go back from the first workout', async () => {
    open([], 0)

    expect(
      await screen.findByRole('button', { name: 'A week back' }),
    ).toBeDisabled()
    expect(
      screen.queryByRole('list', { name: 'Shift history' }),
    ).not.toBeInTheDocument()
  })

  it('is not offered for an archived program', async () => {
    const program = demoProgram({
      status: 'archived',
      archived_at: '2026-03-03T10:00:00Z',
    })
    fakeApi(demoUser(), combine(fakeShifts(), fakePrograms([program])))
    renderRoute(`/workouts/programs/${program.id}`)

    await screen.findByRole('heading', { name: program.definition.name })
    expect(
      screen.queryByRole('heading', { name: 'Plan shift' }),
    ).not.toBeInTheDocument()
  })
})
