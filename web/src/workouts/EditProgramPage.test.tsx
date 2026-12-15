import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProgramResponse } from '@/api/generated'
import { demoUser, fakeApi, json, type FakeRoutes } from '@/test/fakeApi'
import {
  combine,
  demoDefinition,
  demoPracticeProgram,
  demoProgram,
  fakePrograms,
  fakeSamplesAndWeights,
} from '@/test/fakePrograms'
import { renderRoute } from '@/test/render'
import { draftFromDefinition } from './editor/draft'
import { draftKey, saveDraft } from './editor/storage'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

function open(program: ProgramResponse, path: string, extra?: FakeRoutes) {
  const routes = combine(fakePrograms([program]), fakeSamplesAndWeights())
  const calls = fakeApi(
    demoUser({ completed_section_setups: ['workouts'] }),
    extra ? combine(extra, routes) : routes,
  )
  // jsdom does not scroll.
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const events = userEvent.setup()
  renderRoute(path)
  return { calls, events }
}

/** The body of the request that replaced the document. */
function sent(calls: ReturnType<typeof fakeApi>): unknown {
  return calls.find(
    (call) => call.method === 'PUT' && call.path.endsWith('/definition'),
  )?.body
}

function drafts(): string[] {
  return Object.keys(localStorage).filter((key) =>
    key.startsWith('lifebase:program-draft:'),
  )
}

describe('editing a running program', () => {
  it('opens from the program page and saves a change at once', async () => {
    const program = demoProgram()
    const { calls, events } = open(program, `/workouts/programs/${program.id}`)

    await events.click(await screen.findByRole('link', { name: 'Edit' }))
    expect(
      await screen.findByRole('heading', { name: 'Edit the program' }),
    ).toBeInTheDocument()
    const name = screen.getByLabelText('Name')
    expect(name).toHaveValue('Home basics')
    await events.clear(name)
    await events.type(name, 'Home basics 2')
    // Unsaved changes stay in the browser.
    expect(drafts()).toHaveLength(1)

    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByRole('heading', { name: 'Home basics 2' }),
    ).toBeInTheDocument()
    expect(sent(calls)).toEqual({
      definition: expect.objectContaining({ name: 'Home basics 2' }),
    })
    expect(drafts()).toHaveLength(0)
  })

  it('warns when the next workout changes', async () => {
    const program = demoProgram()
    const { calls, events } = open(
      program,
      `/workouts/programs/${program.id}/edit`,
    )

    await events.click(
      await screen.findByRole('button', { name: 'Move “Day B” up' }),
    )
    await events.click(screen.getByRole('button', { name: 'Save' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      'it was “Day A · Push-ups” (Learning), it becomes “Day B · Legs” (Learning)',
    )
    // Cancelling saves nothing.
    await events.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(sent(calls)).toBeUndefined()

    await events.click(screen.getByRole('button', { name: 'Save' }))
    await events.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Save',
      }),
    )
    await waitFor(() =>
      expect(sent(calls)).toEqual({
        definition: expect.objectContaining({
          day_types: [
            expect.objectContaining({ name: 'Day B' }),
            expect.objectContaining({ name: 'Day A' }),
          ],
        }),
      }),
    )
  })

  it('asks for new days when the workouts a week change', async () => {
    const program = demoProgram()
    const { calls, events } = open(
      program,
      `/workouts/programs/${program.id}/edit`,
    )

    await events.selectOptions(
      await screen.findByLabelText('Workouts a week'),
      '2',
    )
    await events.click(screen.getByRole('button', { name: 'Save' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      'The program now has 2 workouts a week: pick their days.',
    )
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    const chosen = within(dialog).getAllByRole('button', { pressed: true })
    expect(chosen).toHaveLength(3)
    await events.click(chosen[2])
    expect(save).toBeEnabled()
    await events.click(save)

    await waitFor(() =>
      expect(sent(calls)).toEqual({
        definition: expect.objectContaining({ workouts_per_week: 2 }),
        weekdays: [1, 3],
      }),
    )
  })

  it('marks problems before saving and the ones the API finds', async () => {
    const program = demoProgram()
    const rejected: FakeRoutes = ({ method, path }) =>
      method === 'PUT' && path.endsWith('/definition')
        ? json(422, {
            error: {
              code: 'validation_error',
              details: [
                {
                  loc: ['body', 'definition', 'lifebase.program', 'name'],
                  type: 'string_too_long',
                },
              ],
            },
          })
        : undefined
    const { events } = open(
      program,
      `/workouts/programs/${program.id}/edit`,
      rejected,
    )

    const name = await screen.findByLabelText('Name')
    await events.clear(name)
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Fix the marked field to go on.',
    )
    expect(name).toHaveAccessibleDescription('Fill this in.')

    await events.type(name, 'Too long for the server')
    // The problem is checked again as the member types.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Check this value.', {}, { timeout: 3000 }),
    ).toBeInTheDocument()
  })

  it('offers the unsaved draft again', async () => {
    const program = demoProgram()
    saveDraft(
      draftKey(demoUser().id, program.id),
      draftFromDefinition(demoDefinition({ name: 'Draft name' })),
    )
    const { events } = open(program, `/workouts/programs/${program.id}/edit`)

    expect(
      await screen.findByRole('button', { name: 'Go on with it' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await events.click(screen.getByRole('button', { name: 'Go on with it' }))
    expect(screen.getByLabelText('Name')).toHaveValue('Draft name')
  })

  it('drops the draft on request', async () => {
    const program = demoProgram()
    saveDraft(
      draftKey(demoUser().id, program.id),
      draftFromDefinition(demoDefinition({ name: 'Draft name' })),
    )
    const { events } = open(program, `/workouts/programs/${program.id}/edit`)

    await events.click(
      await screen.findByRole('button', { name: 'Start over' }),
    )
    expect(screen.getByLabelText('Name')).toHaveValue('Home basics')
    expect(drafts()).toHaveLength(0)
  })

  it('does not edit an archived program', async () => {
    const program = demoProgram({
      status: 'archived',
      archived_at: '2026-04-01T10:00:00Z',
    })
    open(program, `/workouts/programs/${program.id}/edit`)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Save' }),
    ).not.toBeInTheDocument()
  })
})

describe('editing a running practice', () => {
  it('changes both versions and saves them', async () => {
    const practice = demoPracticeProgram()
    const { calls, events } = open(
      practice,
      `/workouts/programs/${practice.id}`,
    )

    await events.click(await screen.findByRole('link', { name: 'Edit' }))
    expect(
      await screen.findByRole('heading', { name: 'Edit the practice' }),
    ).toBeInTheDocument()

    // The short version gets an item of its own; it must have a name.
    const buttons = screen.getAllByRole('button', { name: 'Add an item' })
    await events.click(buttons[1])
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    const names = screen.getAllByLabelText('What to do')
    await events.type(names[names.length - 1], 'Breathing')
    const amounts = screen.getAllByLabelText('Reps')
    await events.type(amounts[amounts.length - 1], '5')
    await events.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByRole('heading', { name: 'Sample stretching' }),
    ).toBeInTheDocument()
    expect(sent(calls)).toEqual({
      definition: expect.objectContaining({
        format: 'lifebase.practice',
        items: [
          expect.objectContaining({ name: 'Forward fold' }),
          expect.objectContaining({ name: 'Twist' }),
        ],
        short_items: [
          expect.objectContaining({ name: 'Forward fold' }),
          expect.objectContaining({ name: 'Breathing' }),
        ],
      }),
    })
  })

  it('needs at least one item in the full version', async () => {
    const practice = demoPracticeProgram()
    const { calls, events } = open(
      practice,
      `/workouts/programs/${practice.id}/edit`,
    )

    for (const name of ['Forward fold', 'Twist']) {
      await events.click(
        (await screen.findAllByRole('button', { name: `Remove “${name}”` }))[0],
      )
    }
    await events.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Add at least one item.')).toBeInTheDocument()
    expect(sent(calls)).toBeUndefined()
  })
})
