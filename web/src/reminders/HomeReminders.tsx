import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { OpenReminderResponse } from '@/api/generated'
import { Block, RowButton, RowLink } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { SECTIONS } from '@/sections'
import { AnswerSheet } from './AnswerSheet'
import { REMINDER_KINDS, type ReminderLook } from './kinds'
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

function ReminderRow({ reminder, today }: ReminderProps) {
  const { t } = useTranslation('reminders')
  const words = useReminderWords()
  const [open, setOpen] = useState<'thing' | 'answers' | null>(null)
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
            onClick={() => setOpen('thing')}
          />
        ) : (
          <RowLink {...content} to={addressOf(look, reminder)} />
        )}
        <Button
          variant="ghost"
          size="icon"
          className="-mr-3"
          aria-label={t('options', { name: words.title(reminder) })}
          aria-haspopup="dialog"
          onClick={() => setOpen('answers')}
        >
          <Ellipsis />
        </Button>
      </div>
      {Window ? (
        <Window open={open === 'thing'} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'answers' ? (
        <AnswerSheet
          reminder={reminder}
          today={today}
          onClose={() => setOpen(null)}
        />
      ) : null}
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
  const [open, setOpen] = useState<'thing' | 'answers' | null>(null)
  const look = REMINDER_KINDS[reminder.kind]
  const section = SECTIONS.find(({ id }) => id === reminder.section)
  if (!look || !section) return null
  const { icon, Window, Lead } = look
  const action = words.action(reminder.kind)
  const put = {
    'aria-haspopup': 'dialog',
    onClick: () => setOpen('answers'),
  } as const
  const more = (
    <Button
      variant="ghost"
      size="icon"
      className="size-11"
      aria-label={r('options', { name: words.title(reminder) })}
      {...put}
    >
      <Ellipsis />
    </Button>
  )
  const later = (
    <Button variant="secondary" className="max-md:hidden" {...put}>
      {r('later')}
    </Button>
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
              onClick={() => setOpen('thing')}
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
      {Window ? (
        <Window open={open === 'thing'} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'answers' ? (
        <AnswerSheet
          reminder={reminder}
          today={today}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Tone>
  )
}
