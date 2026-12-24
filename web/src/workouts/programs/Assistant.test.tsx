import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProgramCheck, ProgramResponse } from '@/api/generated'
import i18n from '@/i18n'
import { demoUser, fakeApi } from '@/test/fakeApi'
import {
  combine,
  demoDocument,
  demoProgram,
  fakePrograms,
  REQUEST_TEXT,
  UPDATE_TEXT,
  WRONG_PROGRAM,
} from '@/test/fakePrograms'
import { fakeWorkouts } from '@/test/fakeWorkouts'
import { renderRoute } from '@/test/render'
import { mistakesRequest, mistakeText, problemText } from './mistakes'

const download = vi.fn<(name: string, text: string, type: string) => void>()
vi.mock('@/lib/download', () => ({
  downloadText: (name: string, text: string, type: string) =>
    download(name, text, type),
}))

let copied: string[] = []
/** The browser that refuses to copy. */
let refuses = false

beforeEach(() => {
  copied = []
  refuses = false
  download.mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function open(
  path: string,
  check: Partial<ProgramCheck> = {},
  programs: ProgramResponse[] = [],
) {
  const calls = fakeApi(
    demoUser(),
    combine(fakePrograms(programs, check), fakeWorkouts([])),
  )
  const events = userEvent.setup()
  // user-event has its own clipboard; this one only remembers.
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => {
    copied.push(text)
    return refuses ? Promise.reject(new Error('no')) : Promise.resolve()
  })
  return { calls, events, ...renderRoute(path) }
}

const NEW = '/workouts/new/assistant'
const dialog = async (name: string) =>
  within(await screen.findByRole('dialog', { name }))

async function paste(events: ReturnType<typeof userEvent.setup>, text: string) {
  await events.click(await screen.findByRole('button', { name: 'Paste JSON' }))
  const sheet = await dialog('Paste JSON')
  fireEvent.change(sheet.getByLabelText('Program as JSON'), {
    target: { value: text },
  })
  await events.click(sheet.getByRole('button', { name: 'Check' }))
}

const MISTAKES: ProgramCheck['mistakes'] = [
  {
    code: 'wrong_value',
    field: 'reps',
    value: 'many',
    workout: 0,
    workout_name: 'Upper body',
    variant: 0,
    stage: 1,
    stage_name: 'Main part',
    exercise: 0,
    exercise_name: 'Push-ups',
  },
  {
    code: 'no_required_stage',
    workout: 1,
    workout_name: '',
    variant: 0,
  },
]

describe('a program from an assistant', () => {
  it('gives the request away as a text or as a file', async () => {
    const { events } = open(NEW)
    await events.click(
      await screen.findByRole('button', { name: 'What’s inside' }),
    )
    const inside = await dialog('What’s inside')
    expect(inside.getByText('Goal, experience, time, injuries')).toBeVisible()
    await events.click(inside.getByRole('button', { name: 'Close' }))
    await events.click(screen.getByRole('button', { name: 'Copy the text' }))
    expect(
      await screen.findByRole('button', { name: 'Copied' }),
    ).toBeInTheDocument()
    expect(copied).toEqual([REQUEST_TEXT])
    await events.click(
      screen.getByRole('button', { name: 'Download as a file' }),
    )
    expect(download).toHaveBeenCalledWith(
      'lifebase-request.txt',
      REQUEST_TEXT,
      'text/plain',
    )
  })

  it('offers the file when the browser does not copy', async () => {
    const { events } = open(NEW)
    refuses = true
    await events.click(
      await screen.findByRole('button', { name: 'Copy the text' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not copy. Download the request as a file.',
    )
  })

  it('takes the answer from a file and shows it before it starts', async () => {
    const { calls, router } = open(NEW, {
      document: demoDocument(),
      unknown_fields: ['mood'],
      converted: true,
    })
    await screen.findByText('Load the program')
    const field = document.querySelector<HTMLInputElement>('input[type=file]')!
    fireEvent.change(field, {
      target: { files: [new File(['{"program": 1}'], 'answer.json')] },
    })
    expect(
      await screen.findByRole('heading', { name: 'Preview' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/workouts/new/preview')
    expect(
      calls.find(({ path }) => path === '/api/v1/programs/check')?.body,
    ).toEqual({ text: '{"program": 1}' })
    expect(screen.getByText('Unknown fields left out: mood.')).toBeVisible()
    expect(
      screen.getByText(
        'This is an older file. Only its first phase is taken over.',
      ),
    ).toBeVisible()
  })

  it('says what is wrong with an answer that is no program', async () => {
    const { events } = open(NEW, { problem: 'cut', near: 'Push-ups' })
    await paste(events, '{"workouts": [')
    const text =
      'The JSON breaks off at Push-ups. Ask the assistant to send all of it, best as a file.'
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    await events.click(
      screen.getByRole('button', { name: 'Copy the error for the assistant' }),
    )
    expect(copied).toEqual([text])
  })

  it('refuses a text that is too long before sending it', async () => {
    const { calls, events } = open(NEW)
    await paste(events, 'x'.repeat(300_001))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The file is too big for a program.',
    )
    expect(calls.some(({ path }) => path.endsWith('/check'))).toBe(false)
  })

  it('lists the mistakes and lets the member correct them', async () => {
    const wrong = demoDocument()
    // The API gives back what it read, whatever is wrong in it.
    const data: Record<string, unknown> = {
      ...wrong,
      workouts: [wrong.workouts[0], { ...wrong.workouts[1], name: '' }],
    }
    const { calls, events } = open(NEW, {
      problem: 'invalid',
      mistakes: MISTAKES,
      data,
    })
    await paste(events, WRONG_PROGRAM)
    const list = await screen.findByRole('alert')
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Upper body, variant A, Push-ups: reps is “many”, a number is needed.',
      'Workout 2, variant A: at least one stage has to count.',
    ])
    await events.click(
      screen.getByRole('button', { name: 'Copy the errors for the assistant' }),
    )
    expect(copied[0]).toContain('Push-ups: reps is “many”')

    await events.click(screen.getByRole('link', { name: 'Fix it myself' }))
    expect(
      await screen.findByText('Give every workout a name.'),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: /^New workout/ }))
    await events.type(
      await screen.findByLabelText('Name of the workout'),
      'Legs',
    )
    await waitFor(() =>
      expect(
        screen.queryByText('Give every workout a name.'),
      ).not.toBeInTheDocument(),
    )
    await events.click(screen.getByRole('button', { name: 'Save' }))
    const sheet = await dialog('Schedule')
    await events.click(
      sheet.getByRole('button', { name: 'Add to the schedule' }),
    )
    await waitFor(() =>
      expect(
        calls.find(
          ({ method, path }) =>
            method === 'POST' && path === '/api/v1/programs',
        )?.body,
      ).toMatchObject({
        document: { workouts: [{ name: 'Upper body' }, { name: 'Legs' }] },
      }),
    )
  })
})

describe('the next version of a program', () => {
  const path = (program: ProgramResponse) =>
    `/workouts/programs/${program.id}/assistant`

  it('is asked for with the results of the present one', async () => {
    const program = demoProgram({
      progress: { done: 8, total: 12, number: 9, over: false },
    })
    const { events } = open(path(program), {}, [program])
    expect(
      await screen.findByRole('heading', { name: 'Update Home basics' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'It holds the program and the results of 8 workouts. No name or email.',
      ),
    ).toBeInTheDocument()
    await events.click(screen.getByRole('button', { name: 'What’s inside' }))
    const inside = await dialog('What’s inside')
    expect(inside.getByText('8 workouts')).toBeInTheDocument()
    expect(inside.getByText('1, with reasons')).toBeInTheDocument()
    await events.click(inside.getByRole('button', { name: 'Close' }))
    await events.click(screen.getByRole('button', { name: 'Copy the text' }))
    expect(copied).toEqual([UPDATE_TEXT])
  })

  it('replaces the program and starts its count over', async () => {
    const program = demoProgram()
    const next = demoDocument({ description: 'Heavier' })
    const { calls, events, router } = open(path(program), { document: next }, [
      program,
    ])
    await paste(events, '{}')
    expect(
      await screen.findByRole('heading', { name: 'New version' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Starts over')).toBeInTheDocument()
    expect(await screen.findByText('Mon, Wed, Fri')).toBeInTheDocument()
    await events.click(
      screen.getByRole('button', { name: 'Update the program' }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/workouts/programs/${program.id}`,
      ),
    )
    expect(calls.find(({ method }) => method === 'PATCH')).toMatchObject({
      path: `/api/v1/programs/${program.id}`,
      body: { document: next, starts_over: true },
    })
  })
})

describe('the words of the mistakes', () => {
  const texts = i18n.getFixedT('en', 'workouts')
  const day = i18n.getFixedT('en', 'today')

  it('name the place and the limit', () => {
    expect(
      mistakeText(texts, day, {
        code: 'too_big',
        field: 'weight_kg',
        value: '5000',
        limit: 1000,
        exercise: 3,
      }),
    ).toBe('Exercise 4: weight is 5000, at most 1000 is possible.')
    expect(
      mistakeText(texts, day, { code: 'missing', field: 'workouts' }),
    ).toBe('No workouts.')
    expect(
      mistakeText(texts, day, {
        code: 'stage_name_missing',
        workout: 0,
        workout_name: 'Legs',
        stage: 1,
      }),
    ).toBe('Legs, stage 2: a stage has no name.')
  })

  it('ask the assistant for the whole program again', () => {
    expect(mistakesRequest(texts, day, MISTAKES ?? [])).toBe(
      [
        'The program has mistakes. Correct them and send the whole program again as JSON:',
        '- Upper body, variant A, Push-ups: reps is “many”, a number is needed.',
        '- Workout 2, variant A: at least one stage has to count.',
      ].join('\n'),
    )
  })

  it('explain a text that is no program', () => {
    expect(problemText(texts, { problem: 'no_json' })).toMatch(/^There is no/)
    expect(problemText(texts, { problem: 'broken', line: 7 })).toContain(
      'line 7',
    )
    expect(problemText(texts, { problem: 'foreign' })).toContain(
      'not a LifeBase program',
    )
  })
})
