import { onlineManager, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reportConnection } from '@/api/connection'
import { forgetSavedData } from '@/api/persist'
import { fakeApi, demoUser, json } from '@/test/fakeApi'
import { sendTicks, tick } from './ticks'

const KEY = 'lifebase:shopping-ticks'
const eggs = { item_id: 'eggs', row_id: null }
const queryClient = new QueryClient()

/** The server, that answers a tick with `status`. */
const server = (status = 200) => {
  const calls = fakeApi(demoUser(), () =>
    json(
      status,
      status === 200 ? {} : { error: { code: 'storage_not_found' } },
    ),
  )
  return () => calls.map(({ body }) => body)
}
const waiting = () => localStorage.getItem(KEY)

afterEach(() => {
  reportConnection()
  vi.unstubAllGlobals()
})

describe('ticks of the shopping list', () => {
  it('wait on the device, the last one of a row alone', async () => {
    const sent = server()
    onlineManager.setOnline(false)
    tick(queryClient, eggs, true)
    tick(queryClient, eggs, false)
    tick(queryClient, eggs, true)
    expect(waiting()).toContain('eggs')
    expect(sent()).toEqual([])
    onlineManager.setOnline(true)
    await sendTicks(queryClient)
    expect(sent()).toEqual([{ item_id: 'eggs', state: 'checked' }])
    expect(waiting()).toBeNull()
  })

  it('stay while the server is down and go when it refuses them', async () => {
    server(503)
    tick(queryClient, eggs, true)
    await sendTicks(queryClient)
    expect(waiting()).toContain('eggs')
    const sent = server(404)
    await sendTicks(queryClient)
    expect(sent()).toHaveLength(1)
    expect(waiting()).toBeNull()
  })

  it('name a line that is only words by its row', async () => {
    const sent = server()
    tick(queryClient, { item_id: null, row_id: 'row' }, false)
    await sendTicks(queryClient)
    expect(sent()).toEqual([{ row_id: 'row', state: 'open' }])
  })

  it('are erased at sign-out', async () => {
    onlineManager.setOnline(false)
    tick(queryClient, eggs, true)
    await forgetSavedData()
    expect(waiting()).toBeNull()
  })
})
