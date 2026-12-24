import { useListMyInvitations } from '@/api/generated'
import { useOnline } from '@/pwa/online'

/** Today shows one invitation at a time: the first to expire, as the server sorts them. */
const FIRST = { limit: 1 } as const

/** The invitation to a watchlist that waits for the member's answer. Without a network it
 * cannot be answered, so it is not shown. */
export function useWaitingInvitation() {
  const online = useOnline()
  const { data, isLoading } = useListMyInvitations(FIRST)
  return { invitation: online ? data?.items[0] : undefined, isLoading }
}
