/**
 * What is ticked off in the shopping list, on its way to the server. A shop often has no
 * network, so a tick shows at once and waits on the device until the server answers; the
 * last tick of a row is the only one that counts, so nothing has to go in order. A tick
 * the server refuses (somebody has removed the row meanwhile) is dropped.
 *
 * Personal data: erased with the rest at sign-out (`forgetSavedData`).
 */
import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import {
  getGetShoppingListQueryKey,
  markShoppingRow,
  type ShoppingLineResponse,
} from '@/api/generated'
import { isPassing, RETRY_INTERVAL } from '@/workouts/outbox'

const KEY = 'lifebase:shopping-ticks'

type Row = Pick<ShoppingLineResponse, 'item_id' | 'row_id'>
interface Tick extends Row {
  /** Tells a later tick of the same row from the one that was sent. */
  id: string
  checked: boolean
}
type Ticks = Readonly<Record<string, Tick>>

const NONE: Ticks = {}
let ticks: Ticks | null = null
const listeners = new Set<() => void>()

export const rowKey = ({ item_id, row_id }: Row) => item_id ?? row_id ?? ''

function read(): Ticks {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return typeof saved === 'object' && saved !== null
      ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written below
        (saved as Ticks)
      : NONE
  } catch {
    return NONE
  }
}

const current = () => (ticks ??= read())

function store(next: Ticks): void {
  ticks = next
  try {
    if (Object.keys(next).length > 0)
      localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage switched off: the ticks live as long as the page.
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The ticks still on their way. */
export function useTicks(): Ticks {
  return useSyncExternalStore(subscribe, current)
}

/** Erases them (sign-out, an ended session). */
export function clearTicks(): void {
  store(NONE)
}

/** Ticks a row off, or takes the tick back. */
export function tick(
  queryClient: QueryClient,
  { item_id, row_id }: Row,
  checked: boolean,
): void {
  const row = { item_id, row_id }
  store({
    ...current(),
    [rowKey(row)]: { ...row, checked, id: crypto.randomUUID() },
  })
  void sendTicks(queryClient)
}

/** Sends what waits, one after another; false when the server cannot take more now. */
async function sendAll(queryClient: QueryClient): Promise<boolean> {
  const sent = new Set<string>()
  let reached = true
  while (reached) {
    const next = Object.values(current()).find(({ id }) => !sent.has(id))
    if (!next) break
    try {
      await markShoppingRow({
        // The row of an item appears with its first mark, so the item names it.
        ...(next.item_id ? { item_id: next.item_id } : { row_id: next.row_id }),
        state: next.checked ? 'checked' : 'open',
      })
    } catch (error) {
      if (isPassing(error)) reached = false
    }
    if (reached) sent.add(next.id)
  }
  if (sent.size > 0) {
    // The list comes first, or the ticks would blink.
    await queryClient.invalidateQueries({
      queryKey: getGetShoppingListQueryKey(),
    })
    store(
      Object.fromEntries(
        Object.entries(current()).filter(([, { id }]) => !sent.has(id)),
      ),
    )
  }
  return reached
}

async function sendWhilePossible(queryClient: QueryClient): Promise<void> {
  while (
    onlineManager.isOnline() &&
    Object.keys(current()).length > 0 &&
    (await sendAll(queryClient))
  );
}

let sending: Promise<void> | null = null

/** Ends once everything ticked so far is on the server, or cannot get there now. */
export function sendTicks(queryClient: QueryClient): Promise<void> {
  if (!onlineManager.isOnline()) return Promise.resolve()
  sending ??= sendWhilePossible(queryClient).finally(() => {
    sending = null
  })
  return sending
}

/** Keeps sending them, on every page. Returns the function that stops it. */
export function startSendingTicks(queryClient: QueryClient): () => void {
  const send = () => void sendTicks(queryClient)
  send()
  const stopOnline = onlineManager.subscribe((online) => {
    if (online) send()
  })
  const onOtherTab = ({ key }: StorageEvent) => {
    if (key !== KEY) return
    ticks = null
    for (const listener of listeners) listener()
  }
  window.addEventListener('storage', onOtherTab)
  const timer = setInterval(send, RETRY_INTERVAL)
  return () => {
    stopOnline()
    window.removeEventListener('storage', onOtherTab)
    clearInterval(timer)
  }
}
