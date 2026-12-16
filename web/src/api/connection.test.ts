import { onlineManager } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '@/test/fakeApi'
import { PROBE_INTERVAL, PROBE_URL } from './connection'
import { http } from './http'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('connection', () => {
  it('goes offline when a request cannot reach the server and back when it answers', async () => {
    vi.useFakeTimers()
    let reachable = false
    const fetchMock = vi.fn<typeof fetch>(async () => {
      if (!reachable) throw new TypeError('Failed to fetch')
      return json(200, { status: 'ok' })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(http('/api/v1/workouts/today')).rejects.toThrow(TypeError)
    expect(onlineManager.isOnline()).toBe(false)

    // Checks keep failing while the network carries nothing.
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL)
    expect(fetchMock).toHaveBeenLastCalledWith(PROBE_URL, {
      credentials: 'same-origin',
    })
    expect(onlineManager.isOnline()).toBe(false)

    reachable = true
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL)
    expect(onlineManager.isOnline()).toBe(true)

    // Once online, the checks stop.
    const calls = fetchMock.mock.calls.length
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL * 3)
    expect(fetchMock.mock.calls.length).toBe(calls)
  })

  it('is online again as soon as any request gets an answer', async () => {
    onlineManager.setOnline(false)
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => json(200, {})),
    )
    await http('/api/v1/programs')
    expect(onlineManager.isOnline()).toBe(true)
  })

  it('stays online when a request is cancelled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new DOMException('The operation was aborted.', 'AbortError')
      }),
    )
    await expect(http('/api/v1/programs')).rejects.toThrow('aborted')
    expect(onlineManager.isOnline()).toBe(true)
  })
})
