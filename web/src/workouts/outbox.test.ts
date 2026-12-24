import { onlineManager, QueryClient } from '@tanstack/react-query'
import { IDBKeyRange, indexedDB } from 'fake-indexeddb'
import { get } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportConnection, reportNoConnection } from '@/api/connection'
import {
  getGetWorkoutSessionQueryKey,
  getGetWorkoutsTodayQueryKey,
  type TodayResponse,
  type WorkoutSessionResponse,
} from '@/api/generated'
import { forgetSavedData } from '@/api/persist'
import { json } from '@/test/fakeApi'
import { demoToday } from '@/test/fakeWorkouts'
import {
  clearOutbox,
  dropUnsentWorkout,
  loadOutbox,
  OUTBOX_KEY,
  sendWaitingChanges,
  startedHere,
  storeWorkout,
  submitWorkoutChange,
  type OutboxState,
  type WorkoutChange,
} from './outbox'

// IndexedDB for jsdom, so the outbox is written and read for real.
vi.stubGlobal('indexedDB', indexedDB)
vi.stubGlobal('IDBKeyRange', IDBKeyRange)

const DAY = '2026-03-04'

function session(id: string): WorkoutSessionResponse {
  return startedHere(id, demoToday(), demoToday().choices[0], DAY)
}

function start(id: string): WorkoutChange {
  return {
    kind: 'start',
    workoutId: id,
    body: { id, program_id: demoToday().program_id },
  }
}

function tick(id: string): WorkoutChange {
  return {
    kind: 'sets',
    workoutId: id,
    body: { sets: [{ stage: 1, exercise: 0, set: 0, done: true }] },
  }
}

/** A server answering with `status` for the listed paths, the workout otherwise. */
function server(answers: Record<string, number> = {}) {
  const calls: { method: string; path: string; body: unknown }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init) => {
      const path = typeof input === 'string' ? input : 'unknown'
      const body: unknown =
        typeof init?.body === 'string' ? JSON.parse(init.body) : null
      calls.push({ method: init?.method ?? 'GET', path, body })
      const status = answers[path]
      if (status) {
        return Promise.resolve(
          json(status, { error: { code: 'workout_exists' } }),
        )
      }
      const id = /sessions\/([^/]+)/.exec(path)?.[1]
      const startId =
        typeof body === 'object' && body !== null && 'id' in body
          ? String(body.id)
          : 'unknown'
      return Promise.resolve(json(200, session(id ?? startId)))
    }),
  )
  return calls
}

async function saved(): Promise<OutboxState | undefined> {
  return get<OutboxState>(OUTBOX_KEY)
}

beforeEach(async () => {
  await clearOutbox()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.stubGlobal('indexedDB', indexedDB)
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
})

describe('the workout outbox', () => {
  it('sends a change at once while the server is reachable', async () => {
    const calls = server()

    const answer = await submitWorkoutChange(start('w1'), DAY)

    expect(answer?.id).toBe('w1')
    expect(calls).toHaveLength(1)
    expect(calls[0].body).not.toHaveProperty('made_at')
    expect((await saved())?.changes ?? []).toHaveLength(0)
  })

  it('keeps changes made offline on the device with their moment', async () => {
    const calls = server()
    reportNoConnection()

    expect(await submitWorkoutChange(start('w1'), DAY)).toBeNull()
    expect(await submitWorkoutChange(tick('w1'), DAY)).toBeNull()

    expect(calls).toHaveLength(0)
    const changes = (await saved())?.changes ?? []
    expect(changes.map((item) => item.change.kind)).toEqual(['start', 'sets'])
    expect(changes[0].change.body).toHaveProperty('made_at')
    expect(changes[0].day).toBe(DAY)
  })

  it('queues behind waiting changes even online, then sends them in order', async () => {
    const calls = server()
    reportNoConnection()
    await submitWorkoutChange(start('w1'), DAY)
    reportConnection()
    // Sent now, it would reach the server before the start it belongs to.
    expect(await submitWorkoutChange(tick('w1'), DAY)).toBeNull()
    const queryClient = new QueryClient()
    queryClient.setQueryData<TodayResponse>(getGetWorkoutsTodayQueryKey(), {
      date: DAY,
      programs: [demoToday()],
    })
    storeWorkout(queryClient, session('w1'), { asToday: true })

    await sendWaitingChanges(queryClient)

    expect(calls.map((call) => call.method)).toEqual(['POST', 'PUT'])
    expect(calls.every((call) => call.body !== null)).toBe(true)
    expect((await saved())?.changes).toEqual([])
    expect(
      queryClient.getQueryData(getGetWorkoutSessionQueryKey('w1')),
    ).toMatchObject({ id: 'w1' })
  })

  it('queues a change whose request cannot reach the server', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    )

    expect(await submitWorkoutChange(start('w1'), DAY)).toBeNull()

    expect(onlineManager.isOnline()).toBe(false)
    expect((await saved())?.changes).toHaveLength(1)
    reportConnection()
  })

  it('queues a change while the server is down behind the proxy', async () => {
    server({ '/api/v1/sessions': 502 })

    expect(await submitWorkoutChange(start('w1'), DAY)).toBeNull()

    expect((await saved())?.changes).toHaveLength(1)
  })

  it('keeps changes after a server error and tries again later', async () => {
    reportNoConnection()
    await submitWorkoutChange(start('w1'), DAY)
    reportConnection()
    const calls = server({ '/api/v1/sessions': 503 })

    await sendWaitingChanges(new QueryClient())

    expect(calls).toHaveLength(1)
    expect((await saved())?.changes).toHaveLength(1)
    expect((await saved())?.rejected).toEqual([])
  })

  it('drops a refused workout with its changes and sends the others', async () => {
    reportNoConnection()
    await submitWorkoutChange(tick('w1'), DAY)
    await submitWorkoutChange(tick('w1'), DAY)
    await submitWorkoutChange(tick('w2'), DAY)
    reportConnection()
    const calls = server({ '/api/v1/sessions/w1/sets': 409 })

    await sendWaitingChanges(new QueryClient())

    expect(calls.map((call) => call.path)).toEqual([
      '/api/v1/sessions/w1/sets',
      '/api/v1/sessions/w2/sets',
    ])
    const state = await saved()
    expect(state?.changes).toEqual([])
    expect(state?.rejected).toEqual([
      expect.objectContaining({
        workoutId: 'w1',
        day: DAY,
        code: 'workout_exists',
      }),
    ])
  })

  it('forgets an unsent workout, but not one the server has', async () => {
    reportNoConnection()
    await submitWorkoutChange(start('w1'), DAY)
    await submitWorkoutChange(tick('w2'), DAY)

    expect(await dropUnsentWorkout('w1')).toBe(true)
    expect(await dropUnsentWorkout('w2')).toBe(false)

    expect(
      (await saved())?.changes.map((item) => item.change.workoutId),
    ).toEqual(['w2'])
    reportConnection()
  })

  it('reads the outbox saved by an earlier visit', async () => {
    reportNoConnection()
    await submitWorkoutChange(start('w1'), DAY)
    reportConnection()
    const calls = server()

    // A new visit: the memory is empty, the device still has the change.
    await clearOutboxMemoryOnly()
    await loadOutbox()
    await sendWaitingChanges(new QueryClient())

    expect(calls.map((call) => call.method)).toEqual(['POST'])
  })

  it('is erased with the rest of the personal data', async () => {
    reportNoConnection()
    await submitWorkoutChange(start('w1'), DAY)

    await forgetSavedData()

    expect(await saved()).toBeUndefined()
    reportConnection()
  })
})

/** Forgets the outbox in memory only, as a page reload does. */
async function clearOutboxMemoryOnly(): Promise<void> {
  const kept = await saved()
  await clearOutbox()
  const { set } = await import('idb-keyval')
  await set(OUTBOX_KEY, kept)
}
