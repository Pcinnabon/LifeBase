import { lazy, Suspense, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { MissedCounts, ProgramStats, StatsBucket } from '@/api/generated'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { percentText } from './statsFormat'

const StatsChart = lazy(() => import('./StatsChart'))

/** Reasons in the order the statistics list them; `none` is missed with no reason. */
const MISSED_REASONS: (keyof MissedCounts)[] = [
  'none',
  'skipped_lazy',
  'skipped_sick',
  'skipped_busy',
  'rest',
]

interface ProgramStatsCardProps {
  stats: ProgramStats
  bucket: StatsBucket
  /** Show the name as a link to the program's page (on the statistics page). */
  linked?: boolean
  /** A heading in place of the name (on the program's own page). */
  title?: string
  /** Controls shown under the heading, such as the period buttons. */
  children?: ReactNode
}

/** One program's or practice's statistics: figures, a chart and missed days. */
export function ProgramStatsCard({
  stats,
  bucket,
  linked = false,
  title,
  children,
}: ProgramStatsCardProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.language
  const practice = stats.kind === 'practice'
  const figures = [
    {
      label: t(practice ? 'workouts.stats.daysDone' : 'workouts.stats.done'),
      value: t('workouts.stats.ofScheduled', {
        done: stats.done,
        scheduled: stats.scheduled,
      }),
    },
    {
      label: t('workouts.stats.completion'),
      value:
        stats.completion === null
          ? '—'
          : percentText(stats.completion, language),
    },
    {
      label: t(practice ? 'workouts.stats.items' : 'workouts.stats.sets'),
      value: t('workouts.stats.of', {
        done: stats.sets_done,
        total: stats.sets_total,
      }),
    },
    ...(stats.warmups_planned > 0
      ? [
          {
            label: t('workouts.stats.warmups'),
            value: t('workouts.stats.of', {
              done: stats.warmups_done,
              total: stats.warmups_planned,
            }),
          },
        ]
      : []),
    {
      label: t('workouts.stats.streak'),
      value: t('workouts.stats.streakValue', {
        current: stats.streak.current,
        best: stats.streak.best,
      }),
    },
  ]
  const missed = MISSED_REASONS.filter(
    (reason) => (stats.missed[reason] ?? 0) > 0,
  )
  const headingId = `stats-${stats.program_id}`

  return (
    <Card aria-labelledby={headingId} role="region">
      <CardHeader>
        <CardTitle id={headingId} className="flex flex-wrap items-center gap-2">
          {title ??
            (linked ? (
              <Link
                to={`/workouts/programs/${stats.program_id}`}
                className="hover:underline"
              >
                {stats.name}
              </Link>
            ) : (
              stats.name
            ))}
          {title === undefined && stats.status === 'archived' ? (
            <Badge variant="secondary">{t('workouts.archived')}</Badge>
          ) : null}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t('workouts.stats.perWeek', { count: stats.target_per_week })}
        </p>
        {children}
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {figures.map((figure) => (
            <div key={figure.label} className="rounded-lg border p-3">
              <dt className="text-sm text-muted-foreground">{figure.label}</dt>
              <dd className="text-lg font-medium tabular-nums">
                {figure.value}
              </dd>
            </div>
          ))}
        </dl>
        <Suspense
          fallback={
            <p className="text-muted-foreground">{t('common.loading')}</p>
          }
        >
          <StatsChart
            parts={stats.parts}
            bucket={bucket}
            label={t(`workouts.stats.chartLabel.${bucket}`, {
              name: stats.name,
            })}
          />
        </Suspense>
        <div className="space-y-1">
          <h3 className="text-sm font-medium">
            {t('workouts.stats.missedTitle')}
          </h3>
          {missed.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t('workouts.stats.noMissed')}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {missed.map((reason) => (
                <li key={reason}>
                  {reason === 'none'
                    ? t('workouts.stats.noReason')
                    : t(`workouts.calendar.status.${reason}`)}
                  : <span className="tabular-nums">{stats.missed[reason]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
