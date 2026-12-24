import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useGetWorkoutStats } from '@/api/generated'
import { errorMessage } from '@/i18n/errors'
import { Skeleton } from '@/components/Skeleton'
import { PeriodPicker } from './PeriodPicker'
import { ProgramStatsCard } from './ProgramStatsCard'
import type { Period } from './statsFormat'

/** The statistics block of a program's or practice's own page, with its period. */
export function ProgramStats({ programId }: { programId: string }) {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<Period>('quarter')
  const stats = useGetWorkoutStats(
    { period, program_id: programId },
    // Keep the block while another period loads.
    { query: { placeholderData: keepPreviousData } },
  )
  const item = stats.data?.programs[0]

  if (stats.isError) {
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(t, stats.error)}
      </p>
    )
  }
  if (!stats.data || !item) {
    return <Skeleton shape="chart" />
  }
  return (
    <ProgramStatsCard
      stats={item}
      bucket={stats.data.bucket}
      title={t('workouts.stats.title')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <PeriodPicker value={period} onChange={setPeriod} />
        <Link
          to="/workouts/stats"
          className="text-sm text-on-workouts-container underline-offset-4 hover:underline"
        >
          {t('workouts.stats.all')}
        </Link>
      </div>
    </ProgramStatsCard>
  )
}
