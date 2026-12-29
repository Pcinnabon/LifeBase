import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useHoldAppUpdate } from '@/pwa/hold'
import { startSendingTicks } from '@/storage/ticks'
import { startSending, useOutbox } from './outbox'

/**
 * Sends the waiting workout changes and shopping ticks whenever it can, on every page, and keeps the current
 * version of the app while they wait: a reload must not lose the moment they wait for.
 */
export function useSendOutbox(): void {
  const queryClient = useQueryClient()
  const waiting = useOutbox().changes.length
  useEffect(() => startSending(queryClient), [queryClient])
  useEffect(() => startSendingTicks(queryClient), [queryClient])
  useHoldAppUpdate(waiting > 0)
}
