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
import { canChange, RHYTHMS, rhythmOf } from './rules'
import { useReminderWords } from './useReminderWords'

/** A kind of reminder: when it comes, a tap to change that, and its switch. */
function ReminderSettingRow({
  reminder,
  today,
  section,
}: {
  reminder: ReminderResponse
  today: string
  /** The name of its section, where several stand together. */
  section?: string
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
    detail: [section, words.rule(reminder, today)].filter(Boolean).join(' · '),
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

/** Reminders in two blocks: the ones by the calendar and the ones by what was done. */
function Rhythms({
  reminders,
  today,
  named = false,
}: {
  reminders: ReminderResponse[]
  today: string
  /** With the name of the section in every row. */
  named?: boolean
}) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  return RHYTHMS.map((rhythm) => {
    const items = reminders.filter((one) => rhythmOf(one) === rhythm)
    if (items.length === 0) return null
    return (
      <Block
        key={rhythm}
        rows
        heading={
          <div className="grid gap-1 pt-3 pb-1">
            <h2 className="text-base/5 font-bold">{r(`${rhythm}.title`)}</h2>
            <p className="text-sm/5 text-muted-foreground">
              {r(`${rhythm}.text`)}
            </p>
          </div>
        }
      >
        {items.map((reminder) => {
          const section = SECTIONS.find(({ id }) => id === reminder.section)
          return (
            <ReminderSettingRow
              key={reminder.kind}
              reminder={reminder}
              today={today}
              section={named && section ? t(section.title) : undefined}
            />
          )
        })}
      </Block>
    )
  })
}

const isKnown = ({ kind }: ReminderResponse) =>
  REMINDER_KINDS[kind] !== undefined

/** The reminders of one section, for its own settings. */
export function SectionReminders({ section }: { section: SectionId }) {
  const { data, isError, error, refetch } = useListReminders()
  if (!data) {
    return isError ? (
      <LoadFailed error={error} onRetry={() => void refetch()} />
    ) : (
      <Skeleton shape="cards" count={1} />
    )
  }
  return (
    <Rhythms
      reminders={data.items.filter(
        (one) => one.section === section && isKnown(one),
      )}
      today={data.today}
    />
  )
}

/** The panel of the profile: the reminders of every section. */
export function RemindersPanel({ heading }: PanelProps): ReactNode {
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
        <Rhythms
          reminders={data.items.filter(isKnown)}
          today={data.today}
          named
        />
      ) : isError ? (
        <LoadFailed error={error} onRetry={() => void refetch()} />
      ) : (
        <Skeleton shape="cards" count={2} />
      )}
    </>
  )
}
