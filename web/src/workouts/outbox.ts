/**
 * Workout changes made without a network: the outbox on the device.
 *
 * Starting a workout, ticking its sets off, its note and finishing it are the only
 * changes the app keeps when the server cannot be reached (everything else fails with
 * "no connection"). They wait here, in IndexedDB, and are sent in the order
 * they were made once the server answers again. Each carries the moment it was made on
 * the device (`made_at`), so the server puts a workout on the day it took place, also
 * when the changes arrive after midnight (the server accepts them for 48 hours).
 *
 * While a change waits, the pages show it as if it were saved (the cached answers are
 * updated here), later changes queue behind it so the order holds, and the app does not
 * offer a new version. A change the server refuses (the day was logged on another
 * device meanwhile, the program went to the archive, the changes are too old) is dropped
 * with the rest of that workout's changes and leaves a notice with the reason.
 *
 * The outbox is personal data: it is erased with the rest when the member signs out or
 * the session ends (`clearOutbox`, called by `forgetSavedData`). Several tabs share it:
 * every change of the outbox happens under a lock and re-reads it from IndexedDB, and
 * one tab at a time sends (a second lock, never held by a change, so a slow request
 * does not hold up the member's next tick).
 */
import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { del, get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { isNoConnection } from '@/api/connection'
import {
  getGetWorkoutSessionQueryKey,
  getGetWorkoutsTodayQueryKey,
  markWorkoutSets,
  startWorkout,
  updateWorkoutSession,
  type TodayProgram,
  type TodayResponse,
  type WorkoutPlan,
  type WorkoutSessionResponse,
  type WorkoutSetsUpdate,
  type WorkoutStart,
  type WorkoutUpdate,
} from '@/api/generated'
import { ApiError } from '@/api/http'

/** The IndexedDB entry that holds the outbox. */
export const OUTBOX_KEY = 'lifebase:outbox'
const LOCK = 'lifebase-outbox'
const SEND_LOCK = 'lifebase-outbox-send'
const CHANNEL = 'lifebase-outbox'
/** How often a change refused for a passing reason (a server error) is tried again. */
export const RETRY_INTERVAL = 30_000

export type WorkoutChange =
  | { kind: 'start'; workoutId: string; body: WorkoutStart }
  | { kind: 'sets'; workoutId: string; body: WorkoutSetsUpdate }
  | { kind: 'update'; workoutId: string; body: WorkoutUpdate }

export interface QueuedChange {
  id: string
  change: WorkoutChange
  /** The workout's day, for the notice if the server refuses the change. */
  day: string
}

/** Changes of a workout the server refused, kept until the member closes the notice. */
export interface Rejection {
  id: string
  workoutId: string
  day: string
  code: ApiError['code']
}

export interface OutboxState {
  changes: QueuedChange[]
  rejected: Rejection[]
}

const EMPTY: OutboxState = { changes: [], rejected: [] }

let state: OutboxState = EMPTY
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel(CHANNEL)
}

function isState(value: unknown): value is OutboxState {
  return (
    typeof value === 'object' &&
    value !== null &&
    'changes' in value &&
    Array.isArray(value.changes) &&
    'rejected' in value &&
    Array.isArray(value.rejected)
  )
}

async function readState(): Promise<OutboxState> {
  try {
    const saved: unknown = await get(OUTBOX_KEY)
    return isState(saved) ? saved : EMPTY
  } catch {
    // No IndexedDB (switched off): the outbox lives in this tab's memory only.
    return state
  }
}

async function writeState(next: OutboxState): Promise<void> {
  state = next
  emit()
  try {
    await set(OUTBOX_KEY, next)
  } catch {
    // No IndexedDB: kept in memory, see readState.
  }
  const channel = openChannel()
  channel?.postMessage('changed')
  channel?.close()
}

const tails = new Map<string, Promise<unknown>>()

/** Runs `task` while no other task (also in another tab) holds the same lock. Tasks of
 * this tab also wait for each other where the browser has no Web Locks. */
async function withLock<T>(name: string, task: () => Promise<T>): Promise<T> {
  const locks = globalThis.navigator?.locks
  if (locks) return locks.request(name, task)
  const run = (tails.get(name) ?? Promise.resolve()).then(task, task)
  tails.set(
    name,
    run.catch(() => undefined),
  )
  return run
}

/** Changes the outbox: read from the device, changed, saved. */
function changeOutbox(
  apply: (current: OutboxState) => OutboxState,
): Promise<OutboxState> {
  return withLock(LOCK, async () => {
    const next = apply(await readState())
    await writeState(next)
    return next
  })
}

/** Reads the outbox saved on the device into memory (once). */
export function loadOutbox(): Promise<void> {
  loading ??= readState().then((saved) => {
    state = saved
    emit()
  })
  return loading
}

/** Whether changes wait to be sent, as saved on the device. */
export async function changesWaiting(): Promise<boolean> {
  await loadOutbox()
  return state.changes.length > 0
}

/** Erases the outbox (sign-out, an ended session). Never fails. */
export async function clearOutbox(): Promise<void> {
  state = EMPTY
  loading = null
  emit()
  try {
    await del(OUTBOX_KEY)
  } catch {
    // No IndexedDB: nothing was saved.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The outbox as the pages show it: changes waiting and refused ones. */
export function useOutbox(): OutboxState {
  return useSyncExternalStore(subscribe, () => state)
}

function withMoment(item: WorkoutChange, madeAt: string): WorkoutChange {
  if (item.kind === 'start') {
    return { ...item, body: { ...item.body, made_at: madeAt } }
  }
  if (item.kind === 'sets') {
    return { ...item, body: { ...item.body, made_at: madeAt } }
  }
  return { ...item, body: { ...item.body, made_at: madeAt } }
}

function send(item: WorkoutChange): Promise<WorkoutSessionResponse> {
  if (item.kind === 'start') return startWorkout(item.body)
  if (item.kind === 'sets') return markWorkoutSets(item.workoutId, item.body)
  return updateWorkoutSession(item.workoutId, item.body)
}

async function queue(item: WorkoutChange, day: string): Promise<void> {
  await changeOutbox((current) => ({
    ...current,
    changes: [
      ...current.changes,
      { id: crypto.randomUUID(), change: item, day },
    ],
  }))
}

/** The network works, but the server behind the proxy does not answer (a release, a
 * restart): the change waits like one made without a network. */
function isGatewayError(error: unknown): boolean {
  return error instanceof ApiError && [502, 503, 504].includes(error.status)
}

/**
 * Sends a workout change now, or keeps it in the outbox: without a network, when the
 * request cannot reach the server (or the server is down), and while earlier changes still wait (so the order
 * holds). Returns the server's answer, or null when the change waits; the caller then
 * shows it on the page itself. Other errors are thrown as usual.
 */
export async function submitWorkoutChange(
  item: WorkoutChange,
  day: string,
): Promise<WorkoutSessionResponse | null> {
  await loadOutbox()
  const madeAt = new Date().toISOString()
  if (!onlineManager.isOnline() || state.changes.length > 0) {
    await queue(withMoment(item, madeAt), day)
    return null
  }
  try {
    return await send(item)
  } catch (error) {
    if (!isNoConnection(error) && !isGatewayError(error)) throw error
    await queue(withMoment(item, madeAt), day)
    return null
  }
}

/** Whether changes of this workout wait in the outbox. */
export function hasWaitingChanges(
  outbox: OutboxState,
  workoutId: string,
): boolean {
  return outbox.changes.some((item) => item.change.workoutId === workoutId)
}

/**
 * Forgets a workout that never reached the server (its start still waits), with all
 * its changes: discarding it needs no network. Returns false, changing nothing, for a
 * workout the server already has.
 */
export async function dropUnsentWorkout(workoutId: string): Promise<boolean> {
  let unsent = false
  await changeOutbox((current) => {
    unsent = current.changes.some(
      (item) =>
        item.change.workoutId === workoutId && item.change.kind === 'start',
    )
    return unsent
      ? {
          ...current,
          changes: current.changes.filter(
            (item) => item.change.workoutId !== workoutId,
          ),
        }
      : current
  })
  return unsent
}

/** Closes the notice of refused changes. */
export async function dismissRejection(id: string): Promise<void> {
  await changeOutbox((current) => ({
    ...current,
    rejected: current.rejected.filter((item) => item.id !== id),
  }))
}

/** A workout started without a network, as the server will start it: with nothing
 * ticked off yet. */
export function startedHere(
  id: string,
  program: Pick<TodayProgram, 'program_id' | 'name'>,
  workout: WorkoutPlan,
  day: string,
): WorkoutSessionResponse {
  const now = new Date().toISOString()
  const started: NewFields = {
    id,
    program_id: program.program_id,
    program_name: program.name,
    date: day,
    workout,
    marks: workout.stages.flatMap(({ exercises }, stage) =>
      exercises.flatMap(({ sets }, exercise) =>
        sets.map((_, index) => ({
          stage,
          exercise,
          set: index,
          done: false,
        })),
      ),
    ),
    done_sets: 0,
    total_sets: workout.stages
      .filter(({ required }) => required)
      .flatMap(({ exercises }) => exercises.flatMap(({ sets }) => sets)).length,
    status: null,
    open: true,
    reopenable: false,
    note: '',
    finished_at: null,
    created_at: now,
    updated_at: now,
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the rest are fields of the old pages, which nothing here reads
  return started as WorkoutSessionResponse
}

/** What this website reads of a workout: not the fields kept for its old pages. */
type NewFields = Omit<
  WorkoutSessionResponse,
  'kind' | 'planned' | 'warmup_done' | 'sets'
>

/**
 * Shows a workout in the cached answers: its own and the day's screen. `asToday`
 * makes it today's workout of its program (a workout started without a network).
 */
export function storeWorkout(
  queryClient: QueryClient,
  workout: WorkoutSessionResponse,
  { asToday = false } = {},
): void {
  queryClient.setQueryData(getGetWorkoutSessionQueryKey(workout.id), workout)
  queryClient.setQueryData<TodayResponse>(
    getGetWorkoutsTodayQueryKey(),
    (day) =>
      day
        ? {
            ...day,
            programs: day.programs.map((item) =>
              item.session?.id === workout.id ||
              (asToday && item.program_id === workout.program_id)
                ? { ...item, session: workout }
                : item,
            ),
          }
        : day,
  )
}

/** Removes a workout from the cached answers: deleted, or `refused` by the server. */
export function forgetWorkout(
  queryClient: QueryClient,
  workoutId: string,
  { refused = false } = {},
): void {
  const queryKey = getGetWorkoutSessionQueryKey(workoutId)
  // A page that still shows a refused workout asks the server and learns there is none.
  if (refused) void queryClient.resetQueries({ queryKey })
  else queryClient.removeQueries({ queryKey })
  queryClient.setQueryData<TodayResponse>(
    getGetWorkoutsTodayQueryKey(),
    (day) =>
      day
        ? {
            ...day,
            programs: day.programs.map((item) =>
              item.session?.id === workoutId
                ? { ...item, session: null }
                : item,
            ),
          }
        : day,
  )
}

/** A change refused for a passing reason is tried again later, never dropped. */
function isPassing(error: unknown): boolean {
  return (
    isNoConnection(error) ||
    !(error instanceof ApiError) ||
    error.status >= 500 ||
    // The session ended: the app signs the member out, which erases the outbox.
    error.status === 401
  )
}

const WORKOUT_PATHS = [
  '/api/v1/programs',
  '/api/v1/workouts',
  '/api/v1/sessions',
  '/api/v1/stats/workouts',
]

let sending = false

/**
 * Sends the waiting changes in order, while the server can be reached. Each answer is
 * shown once no later change of the same workout waits; afterwards everything about
 * workouts is loaded again (the plan moved).
 */
export async function sendWaitingChanges(
  queryClient: QueryClient,
): Promise<void> {
  if (sending || !onlineManager.isOnline()) return
  sending = true
  try {
    const touched = await withLock(SEND_LOCK, async () => {
      let changed = false
      while (onlineManager.isOnline()) {
        const [first] = (await readState()).changes
        if (!first) break
        const { workoutId } = first.change
        let answer: WorkoutSessionResponse
        try {
          answer = await send(first.change)
        } catch (error) {
          if (isPassing(error)) break
          const code = error instanceof ApiError ? error.code : 'http_error'
          await changeOutbox((current) => ({
            changes: current.changes.filter(
              (item) => item.change.workoutId !== workoutId,
            ),
            rejected: [
              ...current.rejected,
              { id: crypto.randomUUID(), workoutId, day: first.day, code },
            ],
          }))
          forgetWorkout(queryClient, workoutId, { refused: true })
          changed = true
          continue
        }
        const after = await changeOutbox((current) => ({
          ...current,
          changes: current.changes.filter((item) => item.id !== first.id),
        }))
        if (
          !after.changes.some((item) => item.change.workoutId === workoutId)
        ) {
          storeWorkout(queryClient, answer)
        }
        changed = true
      }
      return changed
    })
    if (touched) {
      await queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          typeof queryKey[0] === 'string' &&
          WORKOUT_PATHS.some((path) => String(queryKey[0]).startsWith(path)),
      })
    }
  } finally {
    sending = false
  }
}

/**
 * Keeps sending the outbox: at once, whenever the app is back online, when another tab
 * changes it, and every half a minute while changes wait. Returns the function that
 * stops it.
 */
export function startSending(queryClient: QueryClient): () => void {
  const sendNow = () => void sendWaitingChanges(queryClient)
  void loadOutbox().then(sendNow)
  const stopOnline = onlineManager.subscribe((online) => {
    if (online) sendNow()
  })
  const channel = openChannel()
  if (channel) {
    channel.onmessage = () => {
      void readState().then((saved) => {
        state = saved
        emit()
      })
    }
  }
  const timer = setInterval(() => {
    if (state.changes.length > 0) sendNow()
  }, RETRY_INTERVAL)
  const unsubscribe = subscribe(() => {
    if (state.changes.length > 0 && !sending) sendNow()
  })
  return () => {
    stopOnline()
    channel?.close()
    clearInterval(timer)
    unsubscribe()
  }
}
