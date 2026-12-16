import { onlineManager } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http'
import { MAX_TIMER_DELAY, SAVED_DATA_MAX_AGE } from './persist'
import { createQueryClient, shouldRetry } from './queryClient'

afterEach(() => {
  vi.restoreAllMocks()
  onlineManager.setOnline(true)
})

describe('shouldRetry', () => {
  it('does not retry client errors', () => {
    expect(shouldRetry(0, new ApiError(401, 'not_authenticated'))).toBe(false)
    expect(shouldRetry(0, new ApiError(422, 'validation_error'))).toBe(false)
  })

  it('retries server errors and network failures a limited number of times', () => {
    expect(shouldRetry(0, new ApiError(503, 'http_error'))).toBe(true)
    expect(shouldRetry(1, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(2, new TypeError('Failed to fetch'))).toBe(false)
  })
})

describe('createQueryClient', () => {
  it('uses the retry rule for queries and never retries changes', () => {
    const options = createQueryClient().getDefaultOptions()
    expect(options.queries?.retry).toBe(shouldRetry)
    expect(options.mutations?.retry).toBe(false)
  })

  it('keeps data as long as it is saved and fails changes at once offline', () => {
    const options = createQueryClient().getDefaultOptions()
    expect(options.queries?.gcTime).toBe(SAVED_DATA_MAX_AGE)
    // A longer time overflows the browser timer and drops restored data at once.
    expect(SAVED_DATA_MAX_AGE).toBeLessThanOrEqual(MAX_TIMER_DELAY)
    expect(options.mutations?.networkMode).toBe('always')
  })

  it('starts offline when the app opens without a network', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    createQueryClient()
    expect(onlineManager.isOnline()).toBe(false)
  })
})
