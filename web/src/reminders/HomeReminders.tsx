import { Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import type { OpenReminderResponse } from '@/api/generated'
import { Block, RowButton, RowLink } from '@/components/Block'
import { Tone } from '@/components/Tone'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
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

/** The actions of a reminder and the button with three dots that opens them. */
function useMenu({ reminder, today }: ReminderProps) {
  const { t } = useTranslation('reminders')
  const words = useReminderWords()
  const [open, setOpen] = useState(false)
  const show = () => setOpen(true)
  return {
    show,
    dots: (
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-haspopup="dialog"
        aria-label={t('options', { name: words.title(reminder) })}
        onClick={show}
      >
        <Ellipsis />
      </Button>
    ),
    menu: (
      <ReminderMenu
        reminder={reminder}
        today={today}
        open={open}
        onClose={() => setOpen(false)}
      />
    ),
  }
}

function ReminderRow({ reminder, today }: ReminderProps) {
  const words = useReminderWords()
  const { dots, menu } = useMenu({ reminder, today })
  const from = openedFrom(useLocation())
  const [open, setOpen] = useState(false)
  const look = REMINDER_KINDS[reminder.kind]
  if (!look) return null
  const { icon, Window, Row } = look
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
        {Row ? (
          <Row />
        ) : Window ? (
          <RowButton
            {...content}
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          />
        ) : (
          <RowLink {...content} to={addressOf(look, reminder)} state={from} />
        )}
        <span className="-mr-3 shrink-0 text-muted-foreground">{dots}</span>
      </div>
      {menu}
      {Window ? (
        <Window open={open} onClose={() => setOpen(false)} today={today} />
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

/** The most important reminder as the main task of a day without one. */
export function ReminderHero({ reminder, today }: ReminderProps) {
  const { t } = useTranslation()
  const { t: r } = useTranslation('reminders')
  const words = useReminderWords()
  const { dots, menu, show } = useMenu({ reminder, today })
  const from = openedFrom(useLocation())
  const [open, setOpen] = useState(false)
  const look = REMINDER_KINDS[reminder.kind]
  const section = SECTIONS.find(({ id }) => id === reminder.section)
  if (!look || !section) return null
  const { icon, Window, Lead } = look
  const action = words.action(reminder.kind)
  const later = (
    <Button
      variant="secondary"
      className="max-md:hidden"
      aria-haspopup="dialog"
      onClick={show}
    >
      {r('later')}
    </Button>
  )
  return (
    <Tone section={reminder.section}>
      {Lead ? (
        <Lead more={dots} later={later} />
      ) : (
        <HomeHero
          icon={icon}
          category={t(section.title)}
          title={words.title(reminder)}
          detail={words.detail(reminder, today)}
          more={dots}
          moreOnWide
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
              <Link to={addressOf(look, reminder)} state={from}>
                {action}
              </Link>
            </Button>
          )}
          {later}
        </HomeHero>
      )}
      {menu}
      {Window ? (
        <Window open={open} onClose={() => setOpen(false)} today={today} />
      ) : null}
    </Tone>
  )
}
