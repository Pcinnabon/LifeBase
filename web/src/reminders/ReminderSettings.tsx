import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useListReminders,
  useUpdateReminder,
  type ReminderResponse,
  type Section as SectionId,
} from '@/api/generated'
import { Block, Row, RowButton } from '@/components/Block'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { UnavailableArt } from '@/illustrations/UnavailableArt'
import type { PanelProps } from '@/profile/panel'
import { useOnline } from '@/pwa/online'
import { SECTIONS } from '@/sections'
import { useStoreReminder } from './cache'
import { REMINDER_KINDS } from './kinds'
import { ReminderSheet } from './ReminderSheet'
import { canChange, RHYTHMS, rhythmOf, type Rhythm } from './rules'
import { useReminderWords } from './useReminderWords'

/** A kind of reminder: when it comes, a tap to change that, and its switch. */
function ReminderSettingRow({
  reminder,
  today,
  own,
}: {
  reminder: ReminderResponse
  today: string
  /** On a page of its section, which goes without saying there. */
  own: boolean
}) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const online = useOnline()
  const [open, setOpen] = useState(false)
  const save = useUpdateReminder({
    mutation: { onSuccess: useStoreReminder() },
  })
  const { kind } = reminder
  // The switch moves at once and goes back if the server did not take it.
  const enabled =
    (save.isPending ? save.variables.data.enabled : null) ?? reminder.enabled
  const shown = { ...reminder, enabled }
  const section = SECTIONS.find(({ id }) => id === reminder.section)
  const name = words.name(kind)
  const content = {
    icon: REMINDER_KINDS[kind]?.icon,
    title: name,
    detail: (
      <>
        <span className="block">{words.rule(shown)}</span>
        <span className="block">
          {[
            !own && section && t(section.title),
            enabled && words.level(reminder),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </>
    ),
    end: null,
    className: 'min-w-0 flex-1',
  }
  return (
    <Tone section={reminder.section}>
      <div data-section={reminder.section}>
        <div className="flex items-center gap-4">
          {/* Nothing to set while it is off, and nothing is saved without a network. */}
          {canChange(reminder) && enabled && online ? (
            <RowButton
              {...content}
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            />
          ) : (
            <Row {...content} />
          )}
          <Switch
            size="lg"
            aria-label={name}
            checked={enabled}
            disabled={save.isPending || !online}
            onCheckedChange={(on) =>
              save.mutate({ kind, data: { enabled: on } })
            }
          />
        </div>
        {save.isError ? (
          <p role="alert" className="pb-3 text-sm/5 text-destructive">
            {r('notSaved')}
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

/** The ones on a schedule, before a date and after an event, each in a block. */
function Rhythms({
  reminders,
  today,
  texts,
}: {
  reminders: ReminderResponse[]
  today: string
  /** The words of a section about its own ones. */
  texts?: Partial<Record<Rhythm, string>>
}) {
  const { t: r } = useTranslation('reminders')
  return RHYTHMS.map((rhythm) => {
    const items = reminders.filter((one) => rhythmOf(one) === rhythm)
    return items.length > 0 ? (
      <Block
        key={rhythm}
        rows
        heading={
          <div className="grid gap-1 pt-3 pb-1">
            <h2 className="font-sans text-base/5.5 font-bold tracking-normal">
              {r(`${rhythm}.title`)}
            </h2>
            <p className="text-sm/5 font-semibold text-muted-foreground">
              {texts?.[rhythm] ?? r(`${rhythm}.text`)}
            </p>
          </div>
        }
      >
        {items.map((reminder) => (
          <ReminderSettingRow
            key={reminder.kind}
            reminder={reminder}
            today={today}
            own={texts !== undefined}
          />
        ))}
      </Block>
    ) : null
  })
}

/** The reminders of one section, for its own settings. */
export function SectionReminders({
  section,
  texts,
}: {
  section: SectionId
  texts: Partial<Record<Rhythm, string>>
}) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const { data, isError, refetch } = useListReminders()
  if (!data) {
    return isError ? (
      <Summary
        alert
        art={<UnavailableArt />}
        title={r('failed')}
        text={r('failedText')}
      >
        <Button onClick={() => void refetch()}>{t('common.retry')}</Button>
      </Summary>
    ) : (
      <PageLoading shape="cards" />
    )
  }
  return (
    <Rhythms
      reminders={data.items.filter(
        (one) => one.section === section && REMINDER_KINDS[one.kind],
      )}
      today={data.today}
      texts={texts}
    />
  )
}

/** The panel of the profile: the reminders of every section, the ones on a schedule apart
 * from the ones after an event. */
export function RemindersPanel({ heading }: PanelProps) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const { data, isError, refetch } = useListReminders()
  if (!data) {
    return isError ? (
      <Summary
        alert
        art={<UnavailableArt />}
        title={r('failed')}
        text={r('failedText')}
      >
        <Button onClick={() => void refetch()}>{t('common.retry')}</Button>
      </Summary>
    ) : (
      <PageLoading shape="cards" />
    )
  }
  const known = data.items.filter(({ kind }) => REMINDER_KINDS[kind])
  if (known.length === 0) {
    return (
      <Summary art={<ChooseArt />} title={r('empty')} text={r('emptyText')}>
        <Button asChild>
          <Link to="/sections">{r('openSections')}</Link>
        </Button>
      </Summary>
    )
  }
  return (
    <>
      <Block heading={heading}>
        <p className="text-sm/5 text-muted-foreground">{r('text')}</p>
      </Block>
      <Rhythms reminders={known} today={data.today} />
    </>
  )
}
