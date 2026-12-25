import { Scale, Star, type LucideIcon } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import type { OpenReminderResponse } from '@/api/generated'
import { HomeWeight, WeightWindow } from '@/health/HomeWeight'
import { RateWindow } from '@/pages/HomeWatch'

export interface ReminderWindowProps {
  open: boolean
  onClose: () => void
}

export interface ReminderLeadProps {
  /** At the end of the first line, on a phone. */
  more: ReactNode
  /** The second button, on a computer. */
  later: ReactNode
}

/** How a kind of reminder looks and where it leads: a page (`to`) or a window over Today. */
export interface ReminderLook {
  icon: LucideIcon
  /** Where the thing is done, not just the front page of the section. */
  to?: string | ((reminder: OpenReminderResponse) => string)
  Window?: ComponentType<ReminderWindowProps>
  /** Its own main task instead of the common one, with the buttons that put it off. */
  Lead?: ComponentType<ReminderLeadProps>
}

/** Every kind the website knows; one from a newer server is not shown. The words are in
 * locales/<language>/reminders.json under `kinds.<section>.<name>`. */
export const REMINDER_KINDS: Record<string, ReminderLook | undefined> = {
  'health.weight': { icon: Scale, Window: WeightWindow, Lead: HomeWeight },
  'watchlist.unrated': { icon: Star, Window: RateWindow },
}
