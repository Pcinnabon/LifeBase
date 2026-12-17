import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  closeTimerNotification,
  notificationsSupported,
  notifyTimer,
  useTimerNotifications,
} from './notifications'

describe('timer notifications', () => {
  const close = vi.fn()
  const registration = {
    showNotification: vi.fn(() => Promise.resolve()),
    getNotifications: vi.fn(() => Promise.resolve([{ close }])),
  }
  let permission: NotificationPermission = 'default'
  const requestPermission = vi.fn<() => Promise<NotificationPermission>>(() =>
    Promise.resolve(permission),
  )

  function setVisibility(state: DocumentVisibilityState) {
    Object.defineProperty(document, 'visibilityState', {
      value: state,
      configurable: true,
    })
  }

  beforeEach(() => {
    permission = 'default'
    vi.stubGlobal('Notification', {
      get permission() {
        return permission
      },
      requestPermission: async () => {
        permission = await requestPermission()
        return permission
      },
    })
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve(registration) },
      configurable: true,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'serviceWorker')
    Reflect.deleteProperty(document, 'visibilityState')
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('asks for the permission when turned on and remembers the choice', async () => {
    const { result } = renderHook(() => useTimerNotifications())
    expect(result.current.on).toBe(false)

    requestPermission.mockResolvedValueOnce('granted')
    await act(() => result.current.toggle())

    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(result.current.on).toBe(true)
    expect(renderHook(() => useTimerNotifications()).result.current.on).toBe(
      true,
    )

    await act(() => result.current.toggle())
    expect(result.current.on).toBe(false)
  })

  it('reports a refusal and stays off', async () => {
    const { result } = renderHook(() => useTimerNotifications())
    requestPermission.mockResolvedValueOnce('denied')

    await act(() => result.current.toggle())

    expect(result.current.on).toBe(false)
    expect(result.current.blocked).toBe(true)
  })

  it('notifies only when turned on and the app is off the screen', async () => {
    permission = 'granted'
    setVisibility('hidden')
    notifyTimer('Rest is over', 'Next set')
    await Promise.resolve()
    expect(registration.showNotification).not.toHaveBeenCalled()

    localStorage.setItem('lifebase.restNotifications', 'on')
    setVisibility('visible')
    notifyTimer('Rest is over', 'Next set')
    await Promise.resolve()
    expect(registration.showNotification).not.toHaveBeenCalled()

    setVisibility('hidden')
    notifyTimer('Rest is over', 'Next set')
    await vi.waitFor(() =>
      expect(registration.showNotification).toHaveBeenCalledWith(
        'Rest is over',
        expect.objectContaining({
          body: 'Next set',
          tag: 'lifebase-timer',
          renotify: true,
          vibrate: [200, 100, 200],
        }),
      ),
    )
  })

  it('removes a shown notification on return', async () => {
    closeTimerNotification()
    await vi.waitFor(() => expect(close).toHaveBeenCalled())
    expect(registration.getNotifications).toHaveBeenCalledWith({
      tag: 'lifebase-timer',
    })
  })

  it('knows a browser without notifications', () => {
    vi.stubGlobal('Notification', undefined)
    expect(notificationsSupported()).toBe(false)
  })
})
