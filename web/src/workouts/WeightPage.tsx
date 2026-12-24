import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import {
  useDeleteBodyWeight,
  useGetBodyWeightStats,
  useListBodyWeights,
  type BodyWeightResponse,
  type BodyWeightStats,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription } from '@/components/ui/card'
import { errorMessage } from '@/i18n/errors'
import { useCloseTarget } from '@/layout/closeTarget'
import { openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { STATS } from './addresses'
import { Skeleton } from '@/components/Skeleton'
import { kgNumber, signedKgNumber } from './bodyWeight'
import { useRefreshWeights } from './cache'
import { dateText } from './format'
import { PeriodPicker } from './PeriodPicker'
import type { Period } from './statsFormat'
import { WeightForm } from './WeightForm'
import { WeightGoal } from './WeightGoal'

const WeightChart = lazy(() => import('./WeightChart'))

const HISTORY_PAGE = 30

/** Body weight: a period's chart and summary, recording any past day, history, goal. */
export function WeightPage() {
  const { t, i18n } = useTranslation()
  const [period, setPeriod] = useState<Period>('quarter')
  const [editing, setEditing] = useState<BodyWeightResponse | null>(null)
  const stats = useGetBodyWeightStats({ period })

  return (
    <Page
      title={t('workouts.weight.title')}
      section="workouts"
      back={openerOf(useLocation(), STATS)}
      close={useCloseTarget()}
      className="max-w-6xl gap-6 px-3 md:px-6"
    >
      <PeriodPicker value={period} onChange={setPeriod} />

      {stats.isPending ? (
        <Skeleton shape="chart" />
      ) : stats.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, stats.error)}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-4">
            <Summary stats={stats.data} />
            <Card>
              <CardContent>
                {stats.data.points.length === 0 ? (
                  <p className="text-muted-foreground">
                    {t('workouts.weight.noPoints')}
                  </p>
                ) : (
                  <Suspense
                    fallback={
                      <p className="text-muted-foreground">
                        {t('common.loading')}
                      </p>
                    }
                  >
                    <WeightChart
                      points={stats.data.points}
                      goalKg={stats.data.goal_kg}
                    />
                  </Suspense>
                )}
              </CardContent>
            </Card>
          </div>
          <div className="space-y-6">
            <section aria-labelledby="weight-entry" className="space-y-2">
              <h2 id="weight-entry" className="text-lg font-medium">
                {editing
                  ? t('workouts.weight.editTitle', {
                      date: dateText(editing.date, i18n.language),
                    })
                  : t('workouts.weight.addTitle')}
              </h2>
              <WeightForm
                key={editing ? `edit-${editing.date}` : 'new'}
                today={stats.data.last}
                day={editing?.date}
                kg={editing?.weight_kg}
                pickDay
                onSaved={() => setEditing(null)}
              />
            </section>
            <WeightGoal goalKg={stats.data.goal_kg} />
          </div>
        </div>
      )}

      <History onEdit={setEditing} />
    </Page>
  )
}

function Summary({ stats }: { stats: BodyWeightStats }) {
  const { t, i18n } = useTranslation()
  const kg = (value: number | null) =>
    value === null
      ? '—'
      : t('workouts.weight.kg', { weight: kgNumber(value, i18n.language) })
  const items = [
    {
      label: t('workouts.weight.latest'),
      value: kg(stats.latest?.weight_kg ?? null),
    },
    {
      label: t('workouts.weight.change'),
      value:
        stats.change_kg === null
          ? '—'
          : t('workouts.weight.kg', {
              weight: signedKgNumber(stats.change_kg, i18n.language),
            }),
    },
    { label: t('workouts.weight.lowest'), value: kg(stats.min_kg) },
    { label: t('workouts.weight.highest'), value: kg(stats.max_kg) },
  ]
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="rounded-lg border p-3">
            <dt className="text-sm text-muted-foreground">{item.label}</dt>
            <dd className="text-lg font-medium tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {t('workouts.weight.periodText', {
          first: dateText(stats.first, i18n.language),
          last: dateText(stats.last, i18n.language),
        })}
      </p>
      <GoalText stats={stats} />
    </div>
  )
}

function History({ onEdit }: { onEdit: (weight: BodyWeightResponse) => void }) {
  const { t } = useTranslation()
  const [pages, setPages] = useState(1)
  const refresh = useRefreshWeights()
  const remove = useDeleteBodyWeight({
    mutation: { onSuccess: () => void refresh() },
  })

  return (
    <section aria-labelledby="weight-history" className="space-y-3">
      <h2 id="weight-history" className="text-lg font-medium">
        {t('workouts.weight.history')}
      </h2>
      {Array.from({ length: pages }, (_, page) => (
        <HistoryPage
          key={page}
          offset={page * HISTORY_PAGE}
          last={page === pages - 1}
          onEdit={onEdit}
          onDelete={(day) => remove.mutate({ day })}
          deleting={remove.isPending}
          onMore={() => setPages((value) => value + 1)}
        />
      ))}
      {remove.error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, remove.error)}
        </p>
      ) : null}
    </section>
  )
}

interface HistoryPageProps {
  offset: number
  /** The last page loaded so far: it offers the next one. */
  last: boolean
  onEdit: (weight: BodyWeightResponse) => void
  onDelete: (day: string) => void
  deleting: boolean
  onMore: () => void
}

/** One page of the history, newest day first. */
function HistoryPage({
  offset,
  last,
  onEdit,
  onDelete,
  deleting,
  onMore,
}: HistoryPageProps) {
  const { t, i18n } = useTranslation()
  const list = useListBodyWeights({ limit: HISTORY_PAGE, offset })
  if (list.isPending) {
    return <Skeleton />
  }
  if (list.isError) {
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(t, list.error)}
      </p>
    )
  }
  if (list.data.items.length === 0) {
    return offset === 0 ? (
      <p className="text-muted-foreground">{t('workouts.weight.none')}</p>
    ) : null
  }
  return (
    <>
      <ul className="divide-y rounded-lg border">
        {list.data.items.map((item) => {
          const date = dateText(item.date, i18n.language)
          return (
            <li
              key={item.date}
              className="flex flex-wrap items-center gap-2 px-3 py-2"
            >
              <span className="flex-1">{date}</span>
              <span className="font-medium tabular-nums">
                {t('workouts.weight.kg', {
                  weight: kgNumber(item.weight_kg, i18n.language),
                })}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('workouts.weight.editLabel', { date })}
                onClick={() => onEdit(item)}
              >
                {t('workouts.weight.edit')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('workouts.weight.deleteLabel', { date })}
                disabled={deleting}
                onClick={() => onDelete(item.date)}
              >
                {t('workouts.weight.delete')}
              </Button>
            </li>
          )
        })}
      </ul>
      {last && list.data.total > offset + list.data.items.length ? (
        <Button variant="secondary" onClick={onMore}>
          {t('workouts.weight.more')}
        </Button>
      ) : null}
    </>
  )
}

/** How far the latest weight is from the goal, when the member set one. */
function GoalText({ stats }: { stats: BodyWeightStats }) {
  const { t, i18n } = useTranslation()
  if (stats.goal_kg === null || stats.to_goal_kg === null) {
    return null
  }
  return (
    <CardDescription>
      {stats.to_goal_kg === 0
        ? t('workouts.weight.goalReached')
        : t('workouts.weight.toGoal', {
            change: signedKgNumber(stats.to_goal_kg, i18n.language),
            goal: kgNumber(stats.goal_kg, i18n.language),
          })}
    </CardDescription>
  )
}
