import {
  Camera,
  FileUp,
  ListTodo,
  Package,
  PackageSearch,
  Play,
  Scale,
  Star,
  ReceiptText,
  ShoppingCart,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import type { OpenReminderResponse } from '@/api/generated'
import { ADD, UPLOAD } from '@/expenses/addresses'
import { WeightWindow } from '@/health/WeightWindow'
import { errandAddress, GIVEN } from '@/personal/addresses'
import { RateWindow, WatchingLead, WatchingRow } from '@/pages/HomeWatch'
import { MENU, ORDERS, RECEIPTS, SHOPPING } from '@/storage/addresses'
import { CheckWindow } from '@/storage/CheckWindow'

export interface ReminderWindowProps {
  open: boolean
  onClose: () => void
  /** The member's today. */
  today: string
}

export interface ReminderLeadProps {
  /** At the end of the first line. */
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
  /** Its own row and main task instead of the common ones, for example with a poster. */
  Row?: ComponentType
  Lead?: ComponentType<ReminderLeadProps>
}

/** It needs the title itself, so Today shows it only once that has loaded. */
export const WATCHING = 'watchlist.watching'

/** Every kind the website knows; one from a newer server is not shown. The words are in
 * locales/<language>/reminders.json under `kinds.<section>.<name>`. */
export const REMINDER_KINDS: Record<string, ReminderLook | undefined> = {
  'health.weight': { icon: Scale, Window: WeightWindow },
  [WATCHING]: { icon: Play, Row: WatchingRow, Lead: WatchingLead },
  'watchlist.unrated': { icon: Star, Window: RateWindow },
  'expenses.receipts': { icon: Camera, to: ADD },
  'expenses.statement': { icon: FileUp, to: UPLOAD },
  'personal.asked': { icon: ListTodo, to: GIVEN },
  'personal.errand': {
    icon: ListTodo,
    // `ref` is "errand:<id>".
    to: ({ ref }) => errandAddress(ref.replace('errand:', '')),
  },
  'storage.expiry': { icon: Timer, to: MENU },
  'storage.receipts': { icon: ReceiptText, to: RECEIPTS },
  'storage.low': { icon: ShoppingCart, to: SHOPPING },
  'storage.check': { icon: PackageSearch, Window: CheckWindow },
  'storage.order': { icon: Package, to: ORDERS },
}
