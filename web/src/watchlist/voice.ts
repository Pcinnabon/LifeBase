import { Bookmark, Check, Pause, Play, type LucideIcon } from 'lucide-react'
import type { TitleStatus, WatchlistResponse } from '@/api/generated'

/** Whether a watchlist speaks for one person ("I want") or for several ("we want"). */
export type Voice = 'solo' | 'shared'

/** Only people who are in the list count, open invitations do not. */
export function voiceOf(
  watchlist: Pick<WatchlistResponse, 'member_count'> | undefined,
): Voice {
  return (watchlist?.member_count ?? 1) > 1 ? 'shared' : 'solo'
}

/** The four statuses look the same everywhere. */
export const STATUS_ICONS: Record<TitleStatus, LucideIcon> = {
  want: Bookmark,
  now: Play,
  pause: Pause,
  done: Check,
}
