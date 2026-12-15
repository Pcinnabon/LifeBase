import { keepPreviousData } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useGetBodyWeightStats,
  useGetWorkoutStats,
  type ProgramStats,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { errorMessage } from '@/i18n/errors'
import { kgNumber, signedKgNumber } from './bodyWeight'
import { dateText } from './format'
import { PeriodPicker } from './PeriodPicker'
import type { Period } from './statsFormat'
import { ProgramStatsCard } from './ProgramStatsCard'

const WeightChart = lazy(() => import('./WeightChart'))

/**
 * Workout statistics over a period: totals, every program and practice with its
 * chart and missed days, and the body weight of the same period.
 */
export function StatsPage() {
  const { t, i18n } = useTranslation()
  const [period, setPeriod] = useState<Period>('quarter')
  const stats = useGetWorkoutStats(
    { period },
    // Keep the page while another period loads.
    { query: { placeholderData: keepPreviousData } },
  )

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Button asChild variant="link" className="h-auto px-0">
          <Link to="/workouts">{t('workouts.backToSection')}</Link>
        </Button>
        <h1 className="text-2xl font-semibold">{t('workouts.stats.title')}</h1>
      </div>

      <PeriodPicker value={period} onChange={setPeriod} />

      {stats.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : stats.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(t, stats.error)}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t('workouts.weight.periodText', {
              first: dateText(stats.data.first, i18n.language),
              last: dateText(stats.data.last, i18n.language),
            })}
          </p>
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Totals programs={stats.data.programs} />
            <WeightSummary period={period} />
          </div>
          {stats.data.programs.length === 0 ? (
            <p className="text-muted-foreground">{t('workouts.stats.none')}</p>
          ) : (
            <>
              <Group
                title={t('workouts.stats.programs')}
                items={stats.data.programs.filter(
                  (item) => item.kind === 'program',
                )}
                bucket={stats.data.bucket}
              />
              <Group
                title={t('workouts.practice.section')}
                items={stats.data.programs.filter(
                  (item) => item.kind === 'practice',
                )}
                bucket={stats.data.bucket}
              />
            </>
          )}
        </>
      )}
    </div>
  )
}

/** The period's figures over every program and practice. */
function Totals({ programs }: { programs: ProgramStats[] }) {
  const { t } = useTranslation()
  const sum = (
    kind: ProgramStats['kind'],
    pick: (item: ProgramStats) => number,
  ) =>
    programs
      .filter((item) => item.kind === kind)
      .reduce((total, item) => total + pick(item), 0)
  const missed = (item: ProgramStats) =>
    Object.values(item.missed).reduce((total, count) => total + count, 0)
  const figures = [
    {
      label: t('workouts.stats.totalWorkouts'),
      value: sum('program', (item) => item.done),
    },
    {
      label: t('workouts.stats.totalMissed'),
      value: sum('program', missed),
    },
    {
      label: t('workouts.stats.totalPracticeDays'),
      value: sum('practice', (item) => item.done),
    },
    {
      label: t('workouts.stats.longestStreak'),
      value: Math.max(0, ...programs.map((item) => item.streak.current)),
    },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
      {figures.map((figure) => (
        <div key={figure.label} className="rounded-lg border p-3">
          <dt className="text-sm text-muted-foreground">{figure.label}</dt>
          <dd className="text-2xl font-semibold tabular-nums">
            {figure.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Group({
  title,
  items,
  bucket,
}: {
  title: string
  items: ProgramStats[]
  bucket: 'week' | 'month'
}) {
  if (items.length === 0) {
    return null
  }
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">{title}</h2>
      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((item) => (
          <ProgramStatsCard
            key={item.program_id}
            stats={item}
            bucket={bucket}
            linked
          />
        ))}
      </div>
    </section>
  )
}

/** The body weight of the same period, with a link to its page. */
function WeightSummary({ period }: { period: Period }) {
  const { t, i18n } = useTranslation()
  const weight = useGetBodyWeightStats({ period })
  const language = i18n.language
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Link to="/workouts/weight" className="hover:underline">
            {t('workouts.weight.title')}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {weight.isPending ? (
          <p className="text-muted-foreground">{t('common.loading')}</p>
        ) : weight.isError ? (
          <p role="alert" className="text-destructive">
            {errorMessage(t, weight.error)}
          </p>
        ) : weight.data.latest === null ? (
          <p className="text-muted-foreground">{t('workouts.weight.none')}</p>
        ) : (
          <>
            <p className="text-2xl font-semibold tabular-nums">
              {t('workouts.weight.kg', {
                weight: kgNumber(weight.data.latest.weight_kg, language),
              })}
            </p>
            {weight.data.change_kg !== null ? (
              <p className="text-sm text-muted-foreground">
                {t('workouts.stats.weightChange', {
                  change: signedKgNumber(weight.data.change_kg, language),
                })}
              </p>
            ) : null}
            {weight.data.points.length > 1 ? (
              <Suspense fallback={null}>
                <WeightChart
                  points={weight.data.points}
                  goalKg={weight.data.goal_kg}
                  compact
                />
              </Suspense>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  )
}
