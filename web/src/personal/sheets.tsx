import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { ErrandImportance } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { ChoiceChip, ChoiceRow } from '@/components/Choices'
import { Field } from '@/components/Field'
import { TimeField } from '@/components/TimeField'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { FRIENDS, useFriends } from '@/profile/useFriends'
import { useOnline } from '@/pwa/online'
import { nextDay } from '@/workouts/format'
import { clockText, minutesOf } from '@/planner/clock'
import { MAX_LABELS, type Draft, type DraftChange } from './draft'
import { LABEL_ICONS } from './icons'
import { useLabels } from './useErrandData'
import { weekdayOf } from './words'

type Change = (change: DraftChange) => void

function Sheet({
  title,
  text,
  onClose,
  children,
}: {
  title: string
  text?: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet {...(text ? {} : { 'aria-describedby': undefined })}>
        <DialogTitle>{title}</DialogTitle>
        {text ? <DialogDescription>{text}</DialogDescription> : null}
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** One label, several or none. */
export function LabelsSheet({
  chosen,
  onChange,
  onNew,
  onClose,
}: {
  chosen: string[]
  onChange: Change
  /** Makes a label; what is ticked here stays. */
  onNew: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('personal')
  const online = useOnline()
  const { items = [] } = useLabels()
  const [ids, setIds] = useState(chosen)
  const save = () => {
    if (ids.join() !== chosen.join()) onChange({ labelIds: ids })
  }
  return (
    <Sheet
      title={t('labels.title')}
      text={t('labels.several')}
      onClose={onClose}
    >
      <div className="grid divide-y divide-(--outline-variant)">
        {items.map(({ id, name, icon }) => {
          const Icon = LABEL_ICONS[icon]
          const ticked = ids.includes(id)
          return (
            <label
              key={id}
              className="flex min-h-13 cursor-pointer items-center gap-3 py-2"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span className="min-w-0 flex-1 font-medium break-words">
                {name}
              </span>
              <Checkbox
                checked={ticked}
                disabled={!ticked && ids.length >= MAX_LABELS}
                onCheckedChange={() =>
                  setIds(
                    ticked ? ids.filter((one) => one !== id) : [...ids, id],
                  )
                }
              />
            </label>
          )
        })}
        {online ? (
          <RowButton
            plain
            icon={Plus}
            end={null}
            title={t('labels.new')}
            onClick={() => {
              save()
              onNew()
            }}
          />
        ) : null}
      </div>
      <DialogFooter>
        <Button
          onClick={() => {
            save()
            onClose()
          }}
        >
          {t('fields.ready')}
        </Button>
      </DialogFooter>
    </Sheet>
  )
}

/** The next Monday after a day. */
function nextMonday(today: string): string {
  let day = nextDay(today)
  while (weekdayOf(day) !== 1) day = nextDay(day)
  return day
}

const DAY = 24 * 60
/** Midnight ends the day, it does not begin it. */
const endOf = (end: string) => minutesOf(end) || DAY

/** The same length from another time; none when it does not fit into the day. */
function movedEnd(end: string, from: string, to: string): string {
  if (!end || !from || !to) return ''
  const moved = endOf(end) + minutesOf(to) - minutesOf(from)
  return moved > DAY ? '' : clockText(moved % DAY)
}

/** The day, from what time until what time, and whether that is the last day. */
export function WhenSheet({
  draft,
  today,
  once = false,
  onChange,
  onClose,
}: {
  draft: Draft
  today: string
  /** An errand of a series: only this one moves. */
  once?: boolean
  onChange: Change
  onClose: () => void
}) {
  const { t } = useTranslation('personal')
  const [date, setDate] = useState(draft.date)
  const [time, setTime] = useState(draft.time)
  const [end, setEnd] = useState(draft.end)
  const [deadline, setDeadline] = useState(draft.deadline)
  const [forSeries, setForSeries] = useState(false)
  const until = time && !deadline ? end : ''
  const wrong = until !== '' && endOf(until) <= minutesOf(time)
  // Another day is always only for this one; other hours may be for the next ones too.
  const asksSeries =
    once && date !== '' && (time !== draft.time || until !== draft.end)
  const days = [
    ['today', today],
    ['tomorrow', nextDay(today)],
    ['monday', nextMonday(today)],
    // What repeats lives by its days.
    ...(draft.repeat ? [] : [['someday', ''] as const]),
  ] as const
  return (
    <Sheet
      title={t('fields.when')}
      text={once && !(asksSeries && forSeries) ? t('when.once') : undefined}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (wrong) return
          onChange({
            date,
            time: date && time,
            end: date && until,
            deadline: date !== '' && deadline,
            forSeries: asksSeries && forSeries,
          })
          onClose()
        }}
      >
        <div
          role="group"
          aria-label={t('fields.when')}
          className="-mx-1 flex flex-wrap gap-1"
        >
          {days.map(([name, day]) => (
            <ChoiceChip
              key={name}
              selected={date === day}
              onSelect={() => setDate(day)}
            >
              {t(`when.days.${name}`)}
            </ChoiceChip>
          ))}
        </div>
        <Field
          type="date"
          label={t('fields.date')}
          value={date}
          onChange={({ target }) => setDate(target.value)}
        />
        {date ? (
          <>
            <div className="grid grid-cols-2 gap-4">
              <TimeField
                label={t('fields.time')}
                value={time}
                onChange={(next) => {
                  setEnd(movedEnd(end, time, next))
                  setTime(next)
                }}
              />
              {time && !deadline ? (
                <TimeField
                  label={t('fields.end')}
                  title={t('fields.endTitle')}
                  value={end}
                  onChange={setEnd}
                />
              ) : null}
            </div>
            {wrong ? (
              <p role="alert" className="text-sm text-destructive">
                {t('fields.endWrong')}
              </p>
            ) : null}
            <SwitchRow
              title={t('fields.deadline')}
              text={t('fields.deadlineHint')}
              checked={deadline}
              onChange={setDeadline}
            />
            {asksSeries ? (
              <SwitchRow
                title={t('fields.forSeries')}
                text={t('fields.forSeriesHint')}
                checked={forSeries}
                onChange={setForSeries}
              />
            ) : null}
          </>
        ) : null}
        <DialogFooter>
          <Button type="submit" disabled={wrong || (!!draft.repeat && !date)}>
            {t('fields.ready')}
          </Button>
        </DialogFooter>
      </form>
    </Sheet>
  )
}

/** The last day a series may come on, or none. */
export function EndSheet({
  until,
  from,
  onChange,
  onClose,
}: {
  until: string | null
  /** The day of the errand: a series does not end before it. */
  from: string
  onChange: (until: string | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation('personal')
  const [date, setDate] = useState(until ?? '')
  const end = (day: string | null) => {
    onChange(day)
    onClose()
  }
  return (
    <Sheet title={t('repeat.end')} onClose={onClose}>
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!date || date >= from) end(date || null)
        }}
      >
        <Field
          type="date"
          label={t('fields.date')}
          min={from}
          value={date}
          onChange={({ target }) => setDate(target.value)}
        />
        <DialogFooter>
          <Button type="submit" disabled={date !== '' && date < from}>
            {t('fields.ready')}
          </Button>
          {until ? (
            <Button type="button" variant="secondary" onClick={() => end(null)}>
              {t('repeat.neverEnd')}
            </Button>
          ) : null}
        </DialogFooter>
      </form>
    </Sheet>
  )
}

/** Something that is or is not so, with a word about what that means. `row`: among the rows
 * of a block. */
export function SwitchRow({
  row = false,
  title,
  text,
  checked,
  onChange,
}: {
  row?: boolean
  title: string
  text: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label
      className={cn(
        'flex min-h-13 cursor-pointer items-center gap-4',
        row && 'py-3 font-medium',
      )}
    >
      <span className="min-w-0 flex-1">
        {title}
        <small className="block text-sm/5 font-normal text-muted-foreground">
          {text}
        </small>
      </span>
      <Switch size="lg" checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

/** The member does it, or one of their friends. */
export function WhoSheet({
  chosen,
  onChange,
  onClose,
}: {
  chosen: string | null
  onChange: Change
  onClose: () => void
}) {
  const { t } = useTranslation('personal')
  const state = openedFrom(useLocation())
  const { friends } = useFriends()
  const choose = (personId: string | null) => {
    if (personId !== chosen) onChange({ personId })
    onClose()
  }
  return (
    <Sheet
      title={t('fields.whose')}
      text={t(friends.length > 0 ? 'whose.text' : 'whose.alone')}
      onClose={onClose}
    >
      <div className="grid gap-1">
        <ChoiceRow selected={chosen === null} onSelect={() => choose(null)}>
          {t('whose.me')}
        </ChoiceRow>
        {friends.map(({ id, display_name: name }) => (
          <ChoiceRow
            key={id}
            selected={chosen === id}
            onSelect={() => choose(id)}
          >
            {name}
          </ChoiceRow>
        ))}
      </div>
      {friends.length > 0 ? null : (
        <DialogFooter>
          <Button asChild variant="secondary">
            <Link to={FRIENDS} state={state}>
              {t('friends.title')}
            </Link>
          </Button>
        </DialogFooter>
      )}
    </Sheet>
  )
}

/** Three levels; each says how often the errand reminds of itself. */
export function ImportanceSheet({
  chosen,
  dated,
  onChange,
  onClose,
}: {
  chosen: ErrandImportance
  dated: boolean
  onChange: Change
  onClose: () => void
}) {
  const { t } = useTranslation('personal')
  return (
    <Sheet title={t('fields.importance')} onClose={onClose}>
      <div className="grid gap-1">
        {Object.values(ErrandImportance).map((importance) => (
          <ChoiceRow
            key={importance}
            selected={importance === chosen}
            detail={t(`remind.${importance}.${dated ? 'dated' : 'someday'}`)}
            onSelect={() => {
              if (importance !== chosen) onChange({ importance })
              onClose()
            }}
          >
            {t(`importance.${importance}`)}
          </ChoiceRow>
        ))}
      </div>
    </Sheet>
  )
}
