import { lazy, Suspense } from 'react'
import type { ReminderWindowProps } from '@/reminders/kinds'

const CheckSheet = lazy(() => import('./CheckSheet'))

/** Is there still some? Its code comes when the member opens it. */
export function CheckWindow({ open, ...props }: ReminderWindowProps) {
  return open ? (
    <Suspense>
      <CheckSheet {...props} />
    </Suspense>
  ) : null
}
