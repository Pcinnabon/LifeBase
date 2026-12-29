import {
  useListOpenReminders,
  type OpenReminderResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { REMINDER_KINDS } from './kinds'

/** What Today reads at once: more than it shows. */
const PAGE = { limit: 50 } as const

/** The open reminders this website can show, the most pressing first. */
export function useOpenReminders() {
  const { enabled_sections: enabled } = useCurrentUser()
  const query = useListOpenReminders(PAGE)
  // Data saved on the device may be older than the choice of sections.
  const items = (query.data?.items ?? []).filter(
    ({ kind, section }) => REMINDER_KINDS[kind] && enabled.includes(section),
  )
  return { query, items, today: query.data?.today ?? '' }
}

export const reminderKey = ({ kind, ref }: OpenReminderResponse) =>
  `${kind} ${ref}`
