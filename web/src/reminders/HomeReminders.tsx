import { Ellipsis } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { OpenReminderResponse } from '@/api/generated'
import { Block, RowButton, RowLink } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { SECTIONS } from '@/sections'
import { REMINDER_KINDS, type ReminderLook } from './kinds'
import { ReminderMenu } from './ReminderMenu'
import { reminderKey } from './useOpenReminders'
import { useReminderWords } from './useReminderWords'

/** As many as fit under the tasks; the rest wait behind a button. */
const SHOWN = 3

interface ReminderProps {
  reminder: OpenReminderResponse
  /** The member's today. */
  today: string
}

function addressOf({ to }: ReminderLook, reminder: OpenReminderResponse) {
  return typeof to === 'function' ? to(reminder) : (to ?? '')
}

/** The button of the menu, a trigger of it: it hands its own properties on. */
function Dots({
  label,
  ...props
}: ComponentProps<'button'> & { label: string }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-11"
      aria-label={label}
      {...props}
    >
      <Ellipsis />
    </Button>
  )
}

function ReminderRow({ reminder, today }: ReminderProps) {
  const { t } = useTranslation('reminders')
  const words = useReminderWords()
  const [open, setOpen] = useState(false)
  const look = REMINDER_KINDS[reminder.kind]
  if (!look) return null
  const { icon, Window } = look
  const content = {
    icon,
    title: words.title(reminder),
    detail: words.detail(reminder, today),
    end: null,
    className: 'min-w-0 flex-1',
  }
  return (
    <Tone section={reminder.section}>
      <div data-section={reminder.section} className="flex items-center gap-1">
        {Window ? (
          <RowButton
            {...content}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          />
        ) : (
          <RowLink {...content} to={addressOf(look, reminder)} />
        )}
        <span className="-mr-3 shrink-0">
          <ReminderMenu
            reminder={reminder}
            today={today}
            trigger={
              <Dots label={t('options', { name: words.title(reminder) })} />
            }
          />
        </span>
      </div>
      {Window ? <Window open={open} onClose={() => setOpen(false)} /> : null}
    </Tone>
  )
}

/** The reminders of every section, under the tasks of the day. */
export function HomeReminders({
  reminders,
  today,
}: {
  reminders: OpenReminderResponse[]
  today: string
}) {
  const { t } = useTranslation('reminders')
  const [all, setAll] = useState(false)
  const shown = all ? reminders : reminders.slice(0, SHOWN)
  const more = reminders.length - shown.length
  if (reminders.length === 0) return null
  return (
    <Block
      rows
      title={t('title')}
      actions={
        more > 0 ? (
          <Button variant="secondary" onClick={() => setAll(true)}>
            {t('showMore', { count: more })}
          </Button>
        ) : null
      }
    >
      {shown.map((reminder) => (
        <ReminderRow
          key={reminderKey(reminder)}
          reminder={reminder}
          today={today}
        />
      ))}
    </Block>
  )
}

/** A reminder as the main task of the day, when nothing is planned. */
export function ReminderHero({ reminder, today }: ReminderProps) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const [open, setOpen] = useState(false)
  const look = REMINDER_KINDS[reminder.kind]
  const section = SECTIONS.find(({ id }) => id === reminder.section)
  if (!look || !section) return null
  const { icon, Window, Lead } = look
  const action = words.action(reminder.kind)
  const menu = (trigger: ReactNode) => (
    <ReminderMenu reminder={reminder} today={today} trigger={trigger} />
  )
  const more = menu(
    <Dots label={r('options', { name: words.title(reminder) })} />,
  )
  const later = menu(
    <Button variant="secondary" className="max-md:hidden">
      {r('later')}
    </Button>,
  )
  return (
    <Tone section={reminder.section}>
      {Lead ? (
        <Lead more={more} later={later} />
      ) : (
        <HomeHero
          icon={icon}
          category={t(section.title)}
          title={words.title(reminder)}
          detail={words.detail(reminder, today)}
          more={more}
        >
          {Window ? (
            <Button
              className={HERO_BUTTON}
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              {action}
            </Button>
          ) : (
            <Button asChild className={HERO_BUTTON}>
              <Link to={addressOf(look, reminder)}>{action}</Link>
            </Button>
          )}
          {later}
        </HomeHero>
      )}
      {Window ? <Window open={open} onClose={() => setOpen(false)} /> : null}
    </Tone>
  )
}
