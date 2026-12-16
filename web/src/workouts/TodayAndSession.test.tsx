import { renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramResponse, TodayProgram } from '@/api/generated'
import { useAppUpdateHeld } from '@/pwa/hold'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { combine, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { demoPlanned, demoToday, fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(
  path: string,
  today: TodayProgram[],
  programs: ProgramResponse[] = [demoProgram()],
) {
  const calls = fakeApi(
    demoUser(),
    combine(fakeWorkouts(today), fakePrograms(programs)),
  )
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

function setCell(exercise: string, number: number, total: number) {
  return within(
    screen.getByRole('group', { name: `Sets of ${exercise}` }),
  ).getByRole('button', { name: `Set ${number} of ${total}` })
}

describe("today's workout", () => {
  it('starts on a scheduled day, ticks sets and finishes', async () => {
    const { calls, events } = open('/workouts', [demoToday()])

    const today = await screen.findByRole('region', { name: 'Today' })
    expect(within(today).getByText('Day A · Push-ups')).toBeInTheDocument()
    expect(
      within(today).getByText('Week 1, workout 1 · Learning'),
    ).toBeInTheDocument()
    await events.click(
      within(today).getByRole('button', { name: 'Start workout' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Day A · Push-ups' }),
    ).toBeInTheDocument()
    const start = calls.find((call) => call.method === 'POST')
    expect(start?.body).toMatchObject({
      program_id: '00000000-0000-4000-9000-000000000001',
    })
    expect(screen.getByText('0 of 5 sets')).toBeInTheDocument()

    await events.click(setCell('Push-ups', 1, 3))
    expect(setCell('Push-ups', 1, 3)).toHaveAttribute('aria-pressed', 'true')
    for (const [name, number, total] of [
      ['Push-ups', 2, 3],
      ['Push-ups', 3, 3],
      ['Plank', 1, 2],
    ] as const) {
      await events.click(setCell(name, number, total))
    }
    await waitFor(() =>
      expect(screen.getByText('4 of 5 sets')).toBeInTheDocument(),
    )
    await events.click(
      screen.getByRole('button', { name: 'Done: Arm circles' }),
    )
    expect(
      calls.some(
        (call) =>
          call.method === 'PATCH' &&
          JSON.stringify(call.body) === '{"warmup_done":[0]}',
      ),
    ).toBe(true)

    // 4 of 5 sets is over 70%: finishing needs no confirmation.
    await events.click(screen.getByRole('button', { name: 'Finish' }))

    expect(
      await screen.findByRole('region', { name: 'Today' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Counted')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open' })).toBeInTheDocument()
  })

  it('asks before finishing with fewer than 70% of sets', async () => {
    const { calls, events } = open('/workouts', [demoToday()])
    await events.click(
      await screen.findByRole('button', { name: 'Start workout' }),
    )
    await events.click(await screen.findByRole('button', { name: 'Finish' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(
      within(dialog).getByText(
        'The workout will not count and comes again next time.',
      ),
    ).toBeInTheDocument()
    await events.click(within(dialog).getByRole('button', { name: 'Finish' }))

    // The workout screen shows the result too before it leaves for the section, and
    // the section shows it once its data is read again.
    const today = await screen.findByRole('region', { name: 'Today' })
    expect(await within(today).findByText('Comes again')).toBeInTheDocument()
    expect(
      calls.some(
        (call) =>
          call.method === 'PATCH' &&
          JSON.stringify(call.body) === '{"finished":true}',
      ),
    ).toBe(true)
  })

  it('offers a workout on a rest day', async () => {
    const { events } = open('/workouts', [demoToday({ scheduled: false })])

    expect(await screen.findByText('Rest day')).toBeInTheDocument()
    expect(screen.getByText('Next workout March 6, 2026')).toBeInTheDocument()
    await events.click(
      screen.getByRole('button', { name: 'Train today anyway' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Day A · Push-ups' }),
    ).toBeInTheDocument()
  })

  it('reopens a finished workout and discards an open one', async () => {
    const { events } = open('/workouts', [demoToday()])
    await events.click(
      await screen.findByRole('button', { name: 'Start workout' }),
    )
    await events.click(await screen.findByRole('button', { name: 'Finish' }))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Finish',
      }),
    )
    await events.click(await screen.findByRole('link', { name: 'Open' }))

    // The "new version" banner waits only while the workout is open.
    const held = renderHook(useAppUpdateHeld)
    expect(setCell('Push-ups', 1, 3)).toBeDisabled()
    expect(held.result.current).toBe(false)
    await events.click(screen.getByRole('button', { name: 'Reopen' }))
    await waitFor(() => expect(setCell('Push-ups', 1, 3)).toBeEnabled())
    expect(held.result.current).toBe(true)

    await events.click(screen.getByRole('button', { name: 'Discard' }))
    await events.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Discard',
      }),
    )

    expect(
      await screen.findByRole('button', { name: 'Start workout' }),
    ).toBeInTheDocument()
    expect(held.result.current).toBe(false)
  })

  it('says when a workout is missing', async () => {
    open('/workouts/sessions/unknown', [])

    expect(
      await screen.findByText('This workout was not found.'),
    ).toBeInTheDocument()
  })
})

describe('the plan on other pages', () => {
  it("shows the program's position and coming workouts", async () => {
    const program = demoProgram({
      position: {
        completed_workouts: 4,
        sequence: 4,
        week: 2,
        workout_in_week: 2,
        phase_index: 1,
        phase_name: 'Building',
      },
      upcoming: [
        { ...demoPlanned({ sequence: 4 }), date: '2026-03-06' },
        {
          ...demoPlanned({
            sequence: 5,
            day_type_name: 'Day B',
            variant_name: 'Day B',
          }),
          date: '2026-03-09',
        },
      ],
    })
    open(`/workouts/programs/${program.id}`, [], [program])

    expect(
      await screen.findByText('Now: week 2, workout 2, phase “Building”'),
    ).toBeInTheDocument()
    expect(screen.getByText('4 workouts counted so far.')).toBeInTheDocument()
    const coming = screen.getByRole('region', { name: 'Coming workouts' })
    expect(within(coming).getAllByRole('listitem')).toHaveLength(2)
    expect(within(coming).getByText('Day B')).toBeInTheDocument()
    expect(within(coming).getByText('Fri, March 6')).toBeInTheDocument()
    // The current phase is picked.
    expect(screen.getByRole('button', { name: /Building/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it("puts today's workouts on the home page card", async () => {
    open('/', [
      demoToday(),
      demoToday({
        program_id: 'drills',
        name: 'Drills',
        scheduled: false,
      }),
    ])

    expect(
      await screen.findByText('Today: Day A · Push-ups'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Rest day, next workout March 6, 2026'),
    ).toBeInTheDocument()
  })
})
