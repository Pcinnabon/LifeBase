import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { demoDefinition } from '@/test/fakePrograms'
import {
  definitionFromDraft,
  draftFromDefinition,
  type Issue,
  type ProgramDraft,
} from './draft'
import { ProgramEditor } from './ProgramEditor'

/** The editor with its draft in state; `latest` reads what it reported last. */
function renderEditor(start: ProgramDraft, issues: Issue[] = []) {
  let latest = start
  function Harness() {
    const [draft, setDraft] = useState(start)
    return (
      <ProgramEditor
        draft={draft}
        issues={issues}
        onChange={(next) => {
          latest = next
          setDraft(next)
        }}
      />
    )
  }
  render(<Harness />)
  return {
    events: userEvent.setup(),
    document: () => definitionFromDraft(latest),
    latest: () => latest,
  }
}

/** An item of a list that must be there. */
function at<T>(items: T[], index: number): T {
  const item = items.at(index)
  if (item === undefined) {
    throw new Error(`no item ${index}`)
  }
  return item
}

function demoDraft() {
  return draftFromDefinition(demoDefinition())
}

describe('the program editor blocks', () => {
  it('edits the program and its phases', async () => {
    const { events, document } = renderEditor(demoDraft())

    await events.type(screen.getByLabelText('Description'), ' More.')
    await events.type(at(screen.getAllByLabelText('Phase name'), 1), '!')
    const weeks = at(screen.getAllByLabelText('Weeks'), 1)
    await events.clear(weeks)
    await events.type(weeks, '6')
    await events.type(
      at(screen.getAllByLabelText('Goal of the phase'), 1),
      'Grow',
    )
    expect(screen.getByText(/Together: 8 weeks/)).toBeInTheDocument()

    await events.click(
      screen.getByRole('button', { name: 'Move “Building!” up' }),
    )
    expect(document().definition?.phases).toEqual([
      { name: 'Building!', note: 'Grow', weeks: 6 },
      { name: 'Learning', note: 'Learn the moves.', weeks: 2 },
    ])
    expect(document().definition?.description).toBe(
      'Made-up program for tests. More.',
    )
    // The loads moved with their phases.
    const loads = () =>
      document().definition?.day_types[0]?.variants[0]?.exercises[0]?.loads
    const before = loads()
    await events.click(
      screen.getByRole('button', { name: 'Move “Building!” down' }),
    )
    expect(loads()).toEqual(before?.toReversed())

    await events.click(
      screen.getByRole('button', { name: 'Remove “Learning”' }),
    )
    expect(document().definition?.phases).toHaveLength(1)
    expect(loads()).toHaveLength(1)
    expect(
      screen.getByRole('button', { name: 'Remove “Building!”' }),
    ).toBeDisabled()
  })

  it('edits day types and variants', async () => {
    const { events, document, latest } = renderEditor(demoDraft())

    await events.click(screen.getByRole('button', { name: 'Add a day type' }))
    const names = screen.getAllByLabelText('Day type name')
    expect(names.at(-1)).toHaveValue('Day C')
    await events.type(
      at(screen.getAllByLabelText('What the day trains'), -1),
      'jumps',
    )
    await events.click(screen.getByRole('button', { name: 'Move “Day C” up' }))
    await events.click(screen.getByRole('button', { name: 'Remove “Day B”' }))
    expect(
      screen.getByRole('button', { name: 'Move “Day C” down' }),
    ).toBeDisabled()
    expect(latest().dayTypes.map((day) => day.name)).toEqual(['Day A', 'Day C'])
    expect(latest().dayTypes[1]?.focus).toBe('jumps')
    // The new day type has no exercises yet, so the program is not complete.
    expect(document().definition).toBeNull()

    const dayA = within(at(screen.getAllByRole('listitem'), 2))
    await events.click(dayA.getByRole('button', { name: 'Add a variant' }))
    await events.type(at(dayA.getAllByLabelText('Variant name'), -1), ' (hard)')
    await events.click(
      dayA.getByRole('button', { name: 'Move “Variant 3 (hard)” up' }),
    )
    await events.click(
      dayA.getByRole('button', { name: 'Remove “Variant 3 (hard)”' }),
    )
    await events.click(dayA.getByRole('button', { name: 'Move “Rows” up' }))
    expect(
      latest().dayTypes[0]?.variants.map((variant) => variant.name),
    ).toEqual(['Rows', 'Push-ups'])
  })

  it('edits warmups', async () => {
    const { events, latest } = renderEditor(demoDraft())
    const dayA = within(at(screen.getAllByRole('listitem'), 2))
    const addWarmup = () =>
      dayA.getAllByRole('button', { name: 'Add a warmup item' })

    await events.click(at(addWarmup(), 0))
    const added = at(dayA.getAllByLabelText('Warmup item'), 1).closest('li')
    if (!added) {
      throw new Error('no warmup item')
    }
    const item = within(added)
    await events.type(item.getByLabelText('Warmup item'), 'Jumping jacks')
    await events.type(item.getByLabelText('Reps'), '20')
    await events.type(item.getByLabelText('Up to'), '30')
    await events.type(item.getByLabelText('Seconds'), '40')
    await events.type(item.getByLabelText('Weight, kg'), '1,5')
    await events.click(item.getByLabelText('Per side'))
    await events.type(item.getByLabelText('Note'), 'easy')
    await events.type(item.getByLabelText('Tip'), 'Breathe')
    await events.click(
      dayA.getByRole('button', { name: 'Move “Jumping jacks” up' }),
    )
    expect(latest().dayTypes[0]?.warmup[0]).toEqual({
      name: 'Jumping jacks',
      tip: 'Breathe',
      dose: {
        repsMin: '20',
        repsMax: '30',
        seconds: '40',
        weight: '1,5',
        perSide: true,
        note: 'easy',
      },
    })
    await events.click(
      dayA.getByRole('button', { name: 'Move “Jumping jacks” down' }),
    )
    await events.click(
      dayA.getByRole('button', { name: 'Remove “Jumping jacks”' }),
    )
    expect(latest().dayTypes[0]?.warmup.map((one) => one.name)).toEqual([
      'Arm circles',
    ])

    // A variant has its own warmup.
    await events.click(at(addWarmup(), 1))
    expect(latest().dayTypes[0]?.variants[0]?.warmup).toHaveLength(1)
  })

  it('edits, moves and removes exercises', async () => {
    const { events, latest } = renderEditor(demoDraft())
    const exercises = () =>
      latest().dayTypes[0]?.variants[0]?.exercises.map((one) => one.name)

    await events.click(
      screen.getByRole('button', { name: 'Edit the exercise “Push-ups”' }),
    )
    const dialog = within(screen.getByRole('dialog'))
    await events.type(dialog.getByLabelText('Tip'), ' Slowly.')
    const first = within(at(dialog.getAllByRole('group'), 0))
    const second = within(at(dialog.getAllByRole('group'), 1))
    await events.clear(second.getByLabelText('Sets'))
    await events.type(second.getByLabelText('Sets'), '5')
    await events.type(first.getByLabelText('Seconds'), '30')
    await events.type(first.getByLabelText('Weight, kg'), '2')
    await events.type(first.getByLabelText('Rest, s'), '60')
    await events.click(first.getByLabelText('Per side'))
    await events.type(first.getByLabelText('Note'), '!')
    await events.click(
      second.getByRole('button', { name: 'Same as the previous phase' }),
    )
    await events.click(dialog.getByRole('button', { name: 'Done' }))

    const pushUps = latest().dayTypes[0]?.variants[0]?.exercises[0]
    expect(pushUps?.tip).toBe('Body in one straight line. Slowly.')
    expect(pushUps?.loads[1]).toEqual(pushUps?.loads[0])
    expect(pushUps?.loads[0]).toMatchObject({
      seconds: '30',
      weight: '2',
      rest: '60',
      perSide: true,
    })

    // Cancel drops the changes.
    await events.click(
      screen.getByRole('button', { name: 'Edit the exercise “Push-ups”' }),
    )
    await events.type(
      within(screen.getByRole('dialog')).getByLabelText('Exercise name'),
      ' x',
    )
    await events.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(exercises()?.[0]).toBe('Push-ups')

    await events.click(screen.getByRole('button', { name: 'Move “Plank” up' }))
    expect(exercises()).toEqual(['Plank', 'Push-ups'])
    await events.click(screen.getByRole('button', { name: 'Remove “Plank”' }))
    expect(exercises()).toEqual(['Push-ups'])
  })

  it('marks the blocks and fields with problems', () => {
    renderEditor(demoDraft(), [
      { path: 'workouts_per_week', problem: 'number' },
      { path: 'phases', problem: 'tooManyWeeks' },
      {
        path: 'day_types.1.variants.0.exercises.0.loads.0.sets',
        problem: 'invalid',
      },
    ])

    expect(screen.getByLabelText('Workouts a week')).toBeInvalid()
    expect(
      screen.getByText('Enter a number within the allowed range.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Phases can last 104 weeks together at most.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Edit the exercise “Squats”/ }),
    ).toHaveTextContent('Needs a fix')
  })
})
