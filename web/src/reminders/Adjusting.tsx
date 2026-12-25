import { useState, type ReactNode } from 'react'
import { useListReminders } from '@/api/generated'
import { AdjustContext } from './useAdjust'
import { ReminderSheet } from './ReminderSheet'

/** Holds the settings opened from a reminder of Today. They stand apart from it: by its
 * new settings the reminder may leave the page at once, and they must stay open. */
export function Adjusting({ children }: { children: ReactNode }) {
  const [kind, setKind] = useState<string | null>(null)
  const { data } = useListReminders(undefined, {
    query: { enabled: kind !== null },
  })
  const setting = data?.items.find((one) => one.kind === kind)
  return (
    <AdjustContext value={setKind}>
      {children}
      {data && setting ? (
        <ReminderSheet
          reminder={setting}
          today={data.today}
          onClose={() => setKind(null)}
        />
      ) : null}
    </AdjustContext>
  )
}
