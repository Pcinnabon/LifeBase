import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWakeLock } from './wakeLock'

class FakeLock extends EventTarget {
  released = false
  readonly type = 'screen'
  onrelease = null
  release = vi.fn(() => {
    this.released = true
    return Promise.resolve()
  })
}

describe('useWakeLock', () => {
  const locks: FakeLock[] = []
  const request = vi.fn(() => {
    const lock = new FakeLock()
    locks.push(lock)
    return Promise.resolve(lock)
  })

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', {
      value: state,
      configurable: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }

  beforeEach(() => {
    Object.defineProperty(navigator, 'wakeLock', {
      value: { request },
      configurable: true,
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock')
    Reflect.deleteProperty(document, 'visibilityState')
    request.mockClear()
    locks.length = 0
  })

  it('keeps the screen on while active and lets go afterwards', async () => {
    const { rerender } = renderHook(({ active }) => useWakeLock(active), {
      initialProps: { active: true },
    })
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'))

    rerender({ active: false })

    expect(locks[0].release).toHaveBeenCalled()
  })

  it('asks again when the page comes back on the screen', async () => {
    renderHook(() => useWakeLock(true))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))

    // The browser drops the lock when the page leaves the screen.
    setVisibility('hidden')
    locks[0].released = true
    setVisibility('visible')

    await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
  })

  it('does nothing when not active', () => {
    renderHook(() => useWakeLock(false))
    expect(request).not.toHaveBeenCalled()
  })

  it('lives with a refusal', async () => {
    request.mockRejectedValueOnce(new Error('NotAllowedError'))
    renderHook(() => useWakeLock(true))
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1))
  })
})
