import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useListReminders,
  useUpdateReminder,
  type ReminderResponse,
  type Section as SectionId,
} from '@/api/generated'
import { Block, Row, RowButton } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { Skeleton } from '@/components/Skeleton'
import { Tone } from '@/components/Tone'
import { Switch } from '@/components/ui/switch'
import { errorMessage } from '@/i18n/errors'
import type { PanelProps } from '@/profile/panel'
import { SECTIONS } from '@/sections'
import { useRefreshReminders } from './cache'
import { REMINDER_KINDS } from './kinds'
import { ReminderSheet } from './ReminderSheet'
import { canChange } from './rules'
import { useReminderWords } from './useReminderWords'

/** A kind of reminder: when it comes, a tap to change that, and its switch. */
function ReminderSettingRow({
  reminder,
  today,
}: {
  reminder: ReminderResponse
  today: string
}) {
  const { t } = useTranslation()
  const words = useReminderWords()
  const refresh = useRefreshReminders()
  const [open, setOpen] = useState(false)
  const save = useUpdateReminder({ mutation: { onSuccess: refresh } })
  const name = words.name(reminder.kind)
  const content = {
    icon: REMINDER_KINDS[reminder.kind]?.icon,
    title: name,
    detail: words.rule(reminder, today),
    end: null,
    className: 'min-w-0 flex-1',
  }
  return (
    <Tone section={reminder.section}>
      <div data-section={reminder.section}>
        <div className="flex items-center gap-4">
          {canChange(reminder) && reminder.enabled ? (
            <RowButton
              {...content}
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            />
          ) : (
            <Row {...content} />
          )}
          <Switch
            aria-label={name}
            checked={reminder.enabled}
            disabled={save.isPending}
            onCheckedChange={(enabled) =>
              save.mutate({ kind: reminder.kind, data: { enabled } })
            }
          />
        </div>
        {save.error ? (
          <p role="alert" className="pb-3 text-sm/5 text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
      </div>
      {open ? (
        <ReminderSheet
          reminder={reminder}
          today={today}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </Tone>
  )
}

/** The reminders of one section, for its own settings and, with its name, for the
 * profile. */
export function SectionReminders({
  section,
  title,
}: {
  section: SectionId
  title?: string
}) {
  const { data, isError, error, refetch } = useListReminders()
  if (!data) {
    return isError ? (
      <LoadFailed error={error} onRetry={() => void refetch()} />
    ) : (
      <Skeleton shape="cards" count={1} />
    )
  }
  const items = data.items.filter(
    (one) => one.section === section && REMINDER_KINDS[one.kind],
  )
  if (items.length === 0) return null
  return (
    <Block rows title={title}>
      {items.map((reminder) => (
        <ReminderSettingRow
          key={reminder.kind}
          reminder={reminder}
          today={data.today}
        />
      ))}
    </Block>
  )
}

/** The panel of the profile: the reminders of every section. */
export function RemindersPanel({ heading }: PanelProps): ReactNode {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const { data, isError, error, refetch } = useListReminders()
  return (
    <>
      <Block heading={heading}>
        <p className="text-sm/5 text-muted-foreground">
          {r(data?.items.length === 0 ? 'empty' : 'text')}
        </p>
      </Block>
      {data ? (
        SECTIONS.map(({ id, title }) => (
          <SectionReminders key={id} section={id} title={t(title)} />
        ))
      ) : isError ? (
        <LoadFailed error={error} onRetry={() => void refetch()} />
      ) : (
        <Skeleton shape="cards" count={2} />
      )}
    </>
  )
}
