import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createErrand, type ErrandRepeat } from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ChoiceChip } from '@/components/Choices'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { BarSave } from '@/layout/BarSave'
import { useOnline } from '@/pwa/online'
import { dateText, sentence, weekdayName, WEEKDAYS } from '@/workouts/format'
import { InnerPage } from './SectionPage'
import { EndSheet, SwitchRow } from './sheets'
import { daysText, oftenText, repeatText, weekdayOf } from './words'

/** The view (useView.ts) that says how an errand repeats. */
export const REPEAT = 'repeat'

const UNITS = ['none', 'day', 'week', 'month', 'year'] as const
type Unit = (typeof UNITS)[number]
const MAX_EVERY = 365

const upTo = (last: number) =>
  Array.from({ length: last }, (_, index) => index + 1)
/** How often is offered; a rule an assistant has written can have another number. */
const OFTEN: Record<ErrandRepeat['unit'], number[]> = {
  day: [...upTo(31), 45, 60, 90, 180],
  week: [...upTo(12), 26, 52],
  month: [...upTo(12), 18, 24],
  year: upTo(10),
  after_done: [...upTo(31), 45, 60, 90, 180, 365],
}

/** The rule a unit starts with: what follows from the day of the errand. */
function startOf(unit: Unit, day: string): ErrandRepeat | null {
  const month = Number(day.slice(5, 7))
  const date = Number(day.slice(8))
  switch (unit) {
    case 'none':
      return null
    case 'week':
      return { unit, every: 1, weekdays: [weekdayOf(day)] }
    case 'month':
      return { unit, every: 1, month_day: date }
    case 'year':
      return { unit, every: 1, month, month_day: date }
    default:
      return { unit, every: 1 }
  }
}

/** "So many days after it is done" is chosen among the days, or among the weeks when it
 * is a whole number of them. */
function unitOf(repeat: ErrandRepeat | null): Unit {
  if (!repeat) return 'none'
  if (repeat.unit !== 'after_done') return repeat.unit
  return (repeat.every ?? 1) % 7 === 0 ? 'week' : 'day'
}

/** The ways a day can come round in a month: its number, its weekday, the last day. */
function monthWays(day: string): ErrandRepeat[] {
  const date = Number(day.slice(8))
  const weekdays = [weekdayOf(day)]
  const last = new Date(
    Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0),
  ).getUTCDate()
  const week = Math.ceil(date / 7)
  return [
    { unit: 'month', month_day: date },
    ...(week <= 4 ? [{ unit: 'month' as const, week, weekdays }] : []),
    ...(date > last - 7
      ? [{ unit: 'month' as const, week: -1, weekdays }]
      : []),
    { unit: 'month', month_day: -1 },
  ]
}

/** What the server fills in is not a difference. */
const wayOf = ({ month_day, week }: ErrandRepeat) =>
  `${month_day ?? ''}/${week ?? ''}`

/** How an errand repeats: a screen of its own over the errand. */
export function RepeatView({
  repeat: start,
  day,
  back,
  onChange,
  onSave,
  pending = false,
}: {
  repeat: ErrandRepeat | null
  /** The day of the errand; today while it has none. */
  day: string
  back: string
  /** A new errand takes every change at once. */
  onChange?: (repeat: ErrandRepeat | null) => void
  /** One that is there is changed with the tick in the bar. */
  onSave?: (repeat: ErrandRepeat | null) => void
  pending?: boolean
}) {
  const { t, i18n } = useTranslation('personal')
  const { language } = i18n
  const online = useOnline()
  const [repeat, setRepeat] = useState(start)
  const [unit, setUnit] = useState(() => unitOf(start))
  const [ending, setEnding] = useState(false)
  const change = (next: ErrandRepeat | null) => {
    setRepeat(next)
    onChange?.(next)
  }
  const after = repeat?.unit === 'after_done'
  // Of an errand that is done and comes back in weeks the server counts the days.
  const step = after && unit === 'week' ? 7 : 1
  const count = Math.round((repeat?.every ?? 1) / step)
  const weekdays = repeat?.weekdays ?? []
  return (
    <InnerPage
      title={t('fields.repeat')}
      back={back}
      tools={
        onSave ? (
          <BarSave
            changed={JSON.stringify(repeat) !== JSON.stringify(start)}
            valid={online}
            pending={pending}
            onSave={() => onSave(repeat)}
          />
        ) : null
      }
    >
      <Block>
        {/* Five words do not fit side by side on a narrow phone: they wrap. */}
        <div
          role="group"
          aria-label={t('fields.repeat')}
          className="-mx-1 flex flex-wrap gap-1"
        >
          {UNITS.map((next) => (
            <ChoiceChip
              key={next}
              selected={next === unit}
              onSelect={() => {
                if (next === unit) return
                setUnit(next)
                change(startOf(next, day))
              }}
            >
              {t(`repeat.unit.${next}`)}
            </ChoiceChip>
          ))}
        </div>
        {repeat && unit !== 'none' ? (
          <>
            <HowOften
              repeat={repeat}
              step={step}
              onChange={(every) => change({ ...repeat, every })}
            />
            {repeat.unit === 'week' ? (
              <div className="grid gap-2">
                <p className="text-sm text-muted-foreground">
                  {t('repeat.weekdays')}
                </p>
                <div
                  role="group"
                  aria-label={t('repeat.weekdays')}
                  className="grid grid-cols-7 gap-1"
                >
                  {WEEKDAYS.map((weekday) => {
                    const chosen = weekdays.includes(weekday)
                    return (
                      <button
                        key={weekday}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => {
                          const next = chosen
                            ? weekdays.filter((one) => one !== weekday)
                            : [...weekdays, weekday].toSorted((a, b) => a - b)
                          // The last one stays: a week without days is no rule.
                          if (next.length > 0) {
                            change({ ...repeat, weekdays: next })
                          }
                        }}
                        className="h-11 rounded-md text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-focus aria-pressed:bg-tone aria-pressed:text-on-tone"
                      >
                        {weekdayName(weekday, language)}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
            {repeat.unit === 'month' ? (
              <div
                role="group"
                aria-label={t('repeat.which')}
                className="-mx-1 flex flex-wrap gap-1"
              >
                {monthWays(day).map((way) => (
                  <ChoiceChip
                    key={wayOf(way)}
                    selected={wayOf(way) === wayOf(repeat)}
                    onSelect={() =>
                      change({ ...way, every: count, until: repeat.until })
                    }
                  >
                    {repeatText({ ...way, every: 1 }, language, t).replace(
                      /^[^,]+, /,
                      '',
                    )}
                  </ChoiceChip>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </Block>
      {repeat ? (
        <Block rows>
          {unit === 'day' || unit === 'week' ? (
            <SwitchRow
              title={t('repeat.after')}
              text={t('repeat.afterText')}
              checked={after}
              onChange={(checked) => {
                const weeks = unit === 'week' ? 7 : 1
                change(
                  checked
                    ? {
                        unit: 'after_done',
                        every: Math.min(MAX_EVERY, count * weeks),
                        until: repeat.until,
                      }
                    : {
                        ...startOf(unit, day)!,
                        every: count,
                        until: repeat.until,
                      },
                )
              }}
            />
          ) : null}
          <RowButton
            plain
            title={t('repeat.end')}
            value={
              repeat.until
                ? dateText(repeat.until, language)
                : t('repeat.never')
            }
            onClick={() => setEnding(true)}
          />
        </Block>
      ) : null}
      {repeat ? (
        <p className="px-4 text-sm/5 text-muted-foreground empty:hidden md:px-7">
          <Next repeat={repeat} day={day} />
        </p>
      ) : null}
      {repeat && ending ? (
        <EndSheet
          until={repeat.until ?? null}
          from={day}
          onChange={(until) => change({ ...repeat, until })}
          onClose={() => setEnding(false)}
        />
      ) : null}
    </InnerPage>
  )
}

/** How often, in words: "Every week", "Every 2 weeks". */
function HowOften({
  repeat,
  step,
  onChange,
}: {
  repeat: ErrandRepeat
  /** How many of the server's units are in one of the member's. */
  step: number
  onChange: (every: number) => void
}) {
  const { t, i18n } = useTranslation('personal')
  const id = useId()
  const every = repeat.every ?? 1
  const unit = repeat.unit === 'after_done' && step === 7 ? 'week' : repeat.unit
  const usual = OFTEN[unit].map((count) => count * step)
  return (
    <div className="relative">
      <Label
        htmlFor={id}
        className="pointer-events-none absolute top-2 left-0 z-1"
      >
        {t('repeat.often')}
      </Label>
      <NativeSelect
        id={id}
        className="w-full pt-6"
        value={every}
        onChange={({ target }) => onChange(Number(target.value))}
      >
        {[...new Set([...usual, every])]
          .toSorted((a, b) => a - b)
          .map((count) => (
            <NativeSelectOption key={count} value={count}>
              {sentence(
                oftenText({ unit: repeat.unit, every: count }, t),
                i18n.language,
              )}
            </NativeSelectOption>
          ))}
      </NativeSelect>
    </div>
  )
}

/** The first days of the rule, as the server counts them. */
function Next({ repeat, day }: { repeat: ErrandRepeat; day: string }) {
  const { t, i18n } = useTranslation('personal')
  const { data } = useQuery({
    // Not under /api/: it is not kept on the device.
    queryKey: ['errand-days', repeat, day],
    queryFn: () =>
      createErrand({ title: '-', date: day, repeat }, { dry_run: true }),
    enabled: useOnline() && repeat.unit !== 'after_done',
    retry: false,
  })
  if (!data?.date || repeat.unit === 'after_done') return null
  return t('repeat.next', {
    days: daysText([data.date, ...data.next_dates].slice(0, 3), i18n.language),
  })
}
