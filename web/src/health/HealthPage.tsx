import { keepPreviousData } from '@tanstack/react-query'
import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetBodyWeightStats,
  useListBodyWeights,
  type BodyWeightResponse,
  type BodyWeightStats,
} from '@/api/generated'
import { Block, Row, RowButton } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Skeleton } from '@/components/Skeleton'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { BalanceArt } from '@/illustrations/BalanceArt'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { useOnline } from '@/pwa/online'
import { pastDayText, previousDay } from '@/workouts/format'
import { PERIODS, type Period } from '@/workouts/statsFormat'
import { GoalSheet } from './GoalSheet'
import { useLastWeight } from './useLastWeight'
import { useWeightInput } from './useWeightInput'
import { isDue, kgNumber, signedKgNumber, useSaveWeight } from './weight'
import { WeightSheet } from './WeightSheet'

const WeightChart = lazy(() => import('./WeightChart'))

/** Records shown at once, and by every "Show more". */
const FIRST = 10
const MORE = 30

/** What is open over the page: a new weight for a day, a record, the goal. */
type Open = { day: string } | { record: BodyWeightResponse } | 'goal' | null

/** The section: the weight of today, its goal, the chart of a period and the records. */
export function HealthPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('health')
  const [period, setPeriod] = useState<Period>('month')
  const stats = useGetBodyWeightStats(
    { period },
    { query: { placeholderData: keepPreviousData } },
  )
  return (
    <Page
      title={t('sections.health.title')}
      section="health"
      close={useCloseTarget()}
      offline={s('offline')}
      className="max-w-260 md:px-8"
    >
      {stats.data ? (
        stats.data.latest ? (
          <Weight stats={stats.data} period={period} onPeriod={setPeriod} />
        ) : (
          <FirstWeight today={stats.data.last} />
        )
      ) : stats.isError ? (
        <LoadFailed error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <PageLoading shape="chart" />
      )}
    </Page>
  )
}

/** Nothing is recorded yet: the whole page is the first weight. */
function FirstWeight({ today }: { today: string }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('health')
  const online = useOnline()
  const weight = useWeightInput()
  const save = useSaveWeight()
  return (
    <>
      <Summary
        art={<BalanceArt />}
        title={s('first.title')}
        text={s('first.text')}
      />
      <form
        noValidate
        className="mx-auto grid w-full max-w-108 grid-cols-[minmax(0,1fr)] gap-4 px-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          const kg = weight.check()
          if (kg !== null) save.mutate({ day: today, data: { weight_kg: kg } })
        }}
      >
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        <Field {...weight.field} label={t('weight.label')} />
        <Button type="submit" pending={save.isPending} disabled={!online}>
          {t('common.save')}
        </Button>
      </form>
    </>
  )
}

function Weight({
  stats,
  period,
  onPeriod,
}: {
  stats: BodyWeightStats
  /** The chosen one: `stats` are of the previous period while its own load. */
  period: Period
  onPeriod: (period: Period) => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('health')
  const { language } = i18n
  const online = useOnline()
  const [open, setOpen] = useState<Open>(null)
  const last = useLastWeight(stats)
  const { latest, goal_kg: goal, to_goal_kg: toGoal, last: today } = stats
  if (!latest) return null
  const due = isDue(stats)
  const close = () => setOpen(null)
  return (
    <>
      <Block>
        <Lead
          bare
          title={t('weight.kg', {
            weight: kgNumber(latest.weight_kg, language),
          })}
          caption={due ? pastDayText(latest.date, today, language) : s('today')}
        >
          {toGoal !== null
            ? toGoal === 0
              ? s('goalReached')
              : s('toGoal', { weight: kgNumber(Math.abs(toGoal), language) })
            : stats.points.length > 1 && stats.change_kg !== null
              ? s(`change.${stats.period}`, {
                  weight: signedKgNumber(stats.change_kg, language),
                })
              : null}
        </Lead>
        {online ? (
          <div className="grid gap-3 md:flex">
            <Button
              className="md:min-w-44"
              aria-haspopup="dialog"
              onClick={() => setOpen(due ? { day: today } : { record: latest })}
            >
              {s(due ? 'log' : 'edit')}
            </Button>
            <Button
              variant="secondary"
              className="md:min-w-44"
              aria-haspopup="dialog"
              onClick={() => setOpen('goal')}
            >
              {goal === null
                ? s('goal.set')
                : s('goal.button', { weight: kgNumber(goal, language) })}
            </Button>
          </div>
        ) : null}
      </Block>
      <div className="split">
        <PeriodBlock stats={stats} period={period} onPeriod={onPeriod} />
        <Records
          today={today}
          onOpen={online ? (record) => setOpen({ record }) : undefined}
          onAdd={() => setOpen({ day: previousDay(today) })}
        />
      </div>
      {open === 'goal' ? (
        <GoalSheet goalKg={goal} onClose={close} />
      ) : open ? (
        <WeightSheet
          today={today}
          hint={'day' in open && open.day === today ? last : undefined}
          {...open}
          onClose={close}
        />
      ) : null}
    </>
  )
}

/** A name in quiet text and its value in bold, as the numbers of this page are read. */
function fact(name: string, value: string) {
  return {
    title: <span className="font-normal text-muted-foreground">{name}</span>,
    value: <b className="text-base text-foreground">{value}</b>,
  }
}

/** The weights of a period: the chart and what has changed. */
function PeriodBlock({
  stats,
  period,
  onPeriod,
}: {
  stats: BodyWeightStats
  period: Period
  onPeriod: (period: Period) => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('health')
  const { language } = i18n
  const { points, change_kg: change, min_kg: min, max_kg: max } = stats
  const drawn =
    points.length > 1 && change !== null && min !== null && max !== null
  let content: ReactNode
  if (drawn) {
    content = (
      <>
        <Suspense fallback={<div className="h-54" />}>
          <WeightChart points={points} goalKg={stats.goal_kg} />
        </Suspense>
        <div className="divide-y divide-(--outline-variant)">
          <Row
            {...fact(
              s('difference'),
              t('weight.kg', { weight: signedKgNumber(change, language) }),
            )}
          />
          <Row
            {...fact(
              s('range'),
              `${kgNumber(min, language)} / ${kgNumber(max, language)}`,
            )}
          />
        </div>
      </>
    )
  } else {
    content = (
      <p className="py-6 text-center text-muted-foreground">
        {s(points.length === 1 ? 'one' : 'empty')}
      </p>
    )
  }
  return (
    <Block>
      <Choices
        className="md:max-w-100"
        label={s('period')}
        options={PERIODS.map((value) => ({
          value,
          label: s(`periods.${value}`),
        }))}
        value={period}
        onChange={onPeriod}
      />
      {content}
    </Block>
  )
}

/** Every record, newest first. Without a network they can only be read. */
function Records({
  today,
  onOpen,
  onAdd,
}: {
  today: string
  onOpen?: (record: BodyWeightResponse) => void
  onAdd: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('health')
  const [more, setMore] = useState(0)
  const { data } = useListBodyWeights({ limit: FIRST, offset: 0 })
  const shown = FIRST + more * MORE
  return (
    <Block title={s('records')}>
      <div className="-my-2 divide-y divide-(--outline-variant)">
        <RecordRows limit={FIRST} offset={0} today={today} onOpen={onOpen} />
        {Array.from({ length: more }, (_, index) => (
          <RecordRows
            key={index}
            limit={MORE}
            offset={FIRST + index * MORE}
            today={today}
            onOpen={onOpen}
          />
        ))}
      </div>
      {onOpen ? (
        <Button
          variant="secondary"
          className="md:justify-self-start"
          aria-haspopup="dialog"
          onClick={onAdd}
        >
          {s('another')}
        </Button>
      ) : null}
      {onOpen && data && data.total > shown ? (
        <Button
          variant="ghost"
          className="md:justify-self-start"
          onClick={() => setMore(more + 1)}
        >
          {s('more')}
        </Button>
      ) : null}
      {data ? null : <span className="sr-only">{t('common.loading')}</span>}
    </Block>
  )
}

function RecordRows({
  limit,
  offset,
  today,
  onOpen,
}: {
  limit: number
  offset: number
  today: string
  onOpen?: (record: BodyWeightResponse) => void
}) {
  const { t, i18n } = useTranslation()
  const { language } = i18n
  const list = useListBodyWeights({ limit, offset })
  if (list.data) {
    return list.data.items.map((record) => {
      const content = fact(
        pastDayText(record.date, today, language),
        t('weight.kg', { weight: kgNumber(record.weight_kg, language) }),
      )
      return onOpen ? (
        <RowButton
          key={record.date}
          {...content}
          aria-haspopup="dialog"
          onClick={() => onOpen(record)}
        />
      ) : (
        <Row key={record.date} {...content} />
      )
    })
  }
  if (list.isError) {
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-4 py-3"
      >
        <p className="text-sm text-destructive">
          {errorMessage(t, list.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void list.refetch()}
        >
          {t('common.retry')}
        </Button>
      </div>
    )
  }
  return <Skeleton shape="rows" count={3} />
}
