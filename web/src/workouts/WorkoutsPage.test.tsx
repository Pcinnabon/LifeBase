import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramResponse } from '@/api/generated'
import { demoUser, fakeApi } from '@/test/fakeApi'
import { demoDefinition, demoProgram, fakePrograms } from '@/test/fakePrograms'
import { renderRoute } from '@/test/render'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(path: string, programs: ProgramResponse[]) {
  const calls = fakeApi(demoUser(), fakePrograms(programs))
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

describe('the workouts section', () => {
  it('without programs says where they will be', async () => {
    open('/workouts', [])

    expect(await screen.findByText('No programs yet')).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Archive/ }),
    ).not.toBeInTheDocument()
  })

  it('shows the active programs as cards and links the archive', async () => {
    const drills = demoProgram({
      definition: demoDefinition({ name: 'Drills', workouts_per_week: 2 }),
      weekdays: [2, 4],
    })
    open('/workouts', [
      demoProgram(),
      drills,
      demoProgram({ status: 'archived', archived_at: '2026-02-01T10:00:00Z' }),
    ])

    const cards = await screen.findAllByRole('listitem')
    expect(cards).toHaveLength(2)
    expect(within(cards[0]).getByText('Home basics')).toBeInTheDocument()
    expect(within(cards[0]).getByText('Mon, Wed, Fri')).toBeInTheDocument()
    expect(
      within(cards[0]).getByText('Since March 2, 2026'),
    ).toBeInTheDocument()
    expect(within(cards[1]).getByRole('link')).toHaveAttribute(
      'href',
      `/workouts/programs/${drills.id}`,
    )
    expect(
      await screen.findByRole('link', { name: 'Archive (1 program)' }),
    ).toHaveAttribute('href', '/workouts/archive')
  })

  it('lists the archive', async () => {
    open('/workouts/archive', [
      demoProgram({
        definition: demoDefinition({ name: 'Old one' }),
        status: 'archived',
        archived_at: '2026-02-01T10:00:00Z',
      }),
    ])

    expect(await screen.findByText('Old one')).toBeInTheDocument()
    expect(screen.getByText('Archived on February 1, 2026')).toBeInTheDocument()
  })

  it('shows an empty archive', async () => {
    open('/workouts/archive', [])
    expect(await screen.findByText('The archive is empty.')).toBeInTheDocument()
  })
})

describe('a program page', () => {
  it('shows the phases, day types, variants, warmup and loads', async () => {
    const program = demoProgram()
    const { events } = open(`/workouts/programs/${program.id}`, [program])

    expect(
      await screen.findByRole('heading', { name: 'Home basics', level: 1 }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Mon, Wed, Fri · since March 2, 2026'),
    ).toBeInTheDocument()
    expect(screen.getByText('Weeks 1–2')).toBeInTheDocument()
    expect(screen.getByText('Weeks 3–6')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Variant 2: Rows' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('2 variants, one per week in turn.'),
    ).toBeInTheDocument()
    // The day type's warmup comes first, then the variant's own.
    const rows = screen
      .getByRole('heading', { name: 'Variant 2: Rows' })
      .closest('[data-slot="card"]')
    if (!(rows instanceof HTMLElement)) {
      throw new Error('the variant card is missing')
    }
    const warmup = within(rows)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(warmup.slice(0, 2)).toEqual([
      'Arm circles — 10 · each side',
      'Wrist rolls — 10',
    ])
    // The first phase's loads.
    expect(screen.getByText('2 × 6–8')).toBeInTheDocument()
    expect(screen.getByText('from the knees')).toBeInTheDocument()
    expect(screen.getAllByText('5 kg')).toHaveLength(1)

    await events.click(screen.getByRole('button', { name: /Building/ }))

    expect(screen.getByRole('button', { name: /Building/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('3 × 8–12')).toBeInTheDocument()
    expect(screen.getByText('rest 1 min 15 s')).toBeInTheDocument()
    expect(screen.getByText('3 × 1 min 30 s')).toBeInTheDocument()
    expect(screen.getByText('7.5 kg')).toBeInTheDocument()
  })

  it('changes the days of the week', async () => {
    const program = demoProgram()
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])

    await events.click(
      await screen.findByRole('button', { name: 'Change days' }),
    )
    const dialog = await screen.findByRole('dialog')
    const save = within(dialog).getByRole('button', { name: 'Save' })
    await events.click(within(dialog).getByRole('button', { name: 'Fri' }))
    expect(
      within(dialog).getByText('Choose 3 days (2 chosen).'),
    ).toBeInTheDocument()
    expect(save).toBeDisabled()
    await events.click(within(dialog).getByRole('button', { name: 'Sat' }))
    await events.click(save)

    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: `/api/v1/programs/${program.id}`,
        body: { weekdays: [1, 3, 6], start_date: '2026-03-02' },
      }),
    )
    expect(
      await screen.findByText('Mon, Wed, Sat · since March 2, 2026'),
    ).toBeInTheDocument()
  })

  it('downloads the program file', async () => {
    const program = demoProgram()
    const { events } = open(`/workouts/programs/${program.id}`, [program])
    const created = vi.fn<(blob: Blob) => string>(() => 'blob:program')
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: created,
        revokeObjectURL: vi.fn(),
      }),
    )
    const names: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download)
    })

    await events.click(
      await screen.findByRole('button', { name: 'Download file' }),
    )

    expect(names).toEqual(['home-basics.json'])
    const saved: unknown = JSON.parse(await created.mock.calls[0][0].text())
    expect(saved).toEqual(program.definition)
  })

  it('archives a program after a confirmation', async () => {
    const program = demoProgram()
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])

    await events.click(await screen.findByRole('button', { name: 'Archive' }))
    const dialog = await screen.findByRole('alertdialog')
    await events.click(within(dialog).getByRole('button', { name: 'Archive' }))

    expect(
      await screen.findByRole('button', { name: 'Bring back' }),
    ).toBeInTheDocument()
    expect(calls).toContainEqual({
      method: 'POST',
      path: `/api/v1/programs/${program.id}/archive`,
      body: null,
    })
    expect(screen.getByText('Archived')).toBeInTheDocument()
  })

  it('brings an archived program back on other days', async () => {
    const program = demoProgram({
      status: 'archived',
      archived_at: '2026-02-01T10:00:00Z',
    })
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])

    await events.click(
      await screen.findByRole('button', { name: 'Bring back' }),
    )
    const dialog = await screen.findByRole('dialog')
    await events.click(within(dialog).getByRole('button', { name: 'Mon' }))
    await events.click(within(dialog).getByRole('button', { name: 'Tue' }))
    await events.click(
      within(dialog).getByRole('button', { name: 'Bring back' }),
    )

    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'POST',
        path: `/api/v1/programs/${program.id}/restore`,
        body: { weekdays: [2, 3, 5], start_date: '2026-03-02' },
      }),
    )
    expect(
      await screen.findByRole('button', { name: 'Change days' }),
    ).toBeInTheDocument()
  })

  it('starts an archived program over as a new copy', async () => {
    const program = demoProgram({
      status: 'archived',
      archived_at: '2026-02-01T10:00:00Z',
    })
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])

    await events.click(
      await screen.findByRole('button', { name: 'Start over' }),
    )
    const dialog = await screen.findByRole('dialog')
    const date = within(dialog).getByLabelText('Start date')
    expect(date).toHaveValue(new Date().toLocaleDateString('sv'))
    await events.clear(date)
    await events.type(date, '2026-05-04')
    await events.click(
      within(dialog).getByRole('button', { name: 'Start over' }),
    )

    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/v1/programs',
        body: {
          definition: program.definition,
          weekdays: [1, 3, 5],
          start_date: '2026-05-04',
        },
      }),
    )
    expect(
      await screen.findByText('Mon, Wed, Fri · since May 4, 2026'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Archived')).not.toBeInTheDocument()
  })

  it('deletes an archived program after a confirmation', async () => {
    const program = demoProgram({
      status: 'archived',
      archived_at: '2026-02-01T10:00:00Z',
    })
    const { calls, events } = open(`/workouts/programs/${program.id}`, [
      program,
    ])

    await events.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/cannot be undone/)).toBeInTheDocument()
    await events.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('The archive is empty.')).toBeInTheDocument()
    expect(calls).toContainEqual({
      method: 'DELETE',
      path: `/api/v1/programs/${program.id}`,
      body: null,
    })
  })

  it('shows an error for a missing program', async () => {
    open('/workouts/programs/00000000-0000-4000-9000-999999999999', [])

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No such workout program.',
    )
  })
})
