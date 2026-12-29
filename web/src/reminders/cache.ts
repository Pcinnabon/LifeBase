import { useQueryClient } from '@tanstack/react-query'
import {
  getListRemindersQueryKey,
  type ReminderPage,
  type ReminderResponse,
} from '@/api/generated'
import { useRefresh } from '@/api/refresh'

/** The address of everything about reminders. A section adds it to what it refetches
 * after a change that a reminder waits for. */
export const REMINDERS_PATH = '/api/v1/reminders'

export const useRefreshReminders = () => useRefresh([REMINDERS_PATH])

/** Shows the settings the server has just saved, then reads the rest again. */
export function useStoreReminder() {
  const queryClient = useQueryClient()
  const refresh = useRefreshReminders()
  return (saved: ReminderResponse) => {
    queryClient.setQueryData<ReminderPage>(
      getListRemindersQueryKey(),
      (page) =>
        page && {
          ...page,
          items: page.items.map((one) =>
            one.kind === saved.kind ? saved : one,
          ),
        },
    )
    return refresh()
  }
}
