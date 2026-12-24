import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import {
  useGetWorkoutStats,
  useListPrograms,
  type WorkoutStats,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { LiftArt } from '@/illustrations/LiftArt'
import { ProgramChoice } from '../ProgramChoice'
import { SectionPage } from '../SectionPage'
import {
  isPeriod,
  percentText,
  PERIODS,
  rangeText,
  type Period,
} from '../statsFormat'
import { Bars } from './Bars'

const PROGRAMS_PAGE = { limit: 100 } as const

/** How regular the training is, for a period and for all programs or one of them. */
export function StatsPage() {
  const { t } = useTranslation('workouts')
  // The filters are in the address: a program's card opens its own statistics.
  const [params, setParams] = useSearchParams()
  const asked = params.get('period')
  const period = isPeriod(asked) ? asked : 'month'
  const programId = params.get('program')
  const programs = useListPrograms(PROGRAMS_PAGE)
  const stats = useGetWorkoutStats({
    period,
    ...(programId ? { program_id: programId } : {}),
  })
  const show = (next: { period?: Period; program?: string | null }) => {
    const chosen = { period, program: programId, ...next }
    setParams(
      {
        ...(chosen.period === 'month' ? {} : { period: chosen.period }),
        ...(chosen.program ? { program: chosen.program } : {}),
      },
      { replace: true, preventScrollReset: true },
    )
  }
  // An archived program is a choice only while its statistics are open.
  const offered = (programs.data?.items ?? []).filter(
    ({ id, status }) => status === 'active' || id === programId,
  )
  return (
    <SectionPage tab="stats" wide>
      <Block className="gap-3">
        <Choices
          className="lg:max-w-90"
          label={t('stats.period')}
          options={PERIODS.map((value) => ({
            value,
            label: t(`stats.periods.${value}`),
          }))}
          value={period}
          onChange={(value) => show({ period: value })}
        />
        <ProgramChoice
          programs={offered}
          value={programId}
          onChange={(program) => show({ program })}
        />
        {stats.data && daysOf(stats.data) > 0 ? (
          <Regularity stats={stats.data} />
        ) : null}
      </Block>
      {stats.data ? (
        <Results stats={stats.data} onAll={() => show({ period: 'all' })} />
      ) : stats.isError ? (
        <LoadFailed error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <PageLoading shape="chart" />
      )}
    </SectionPage>
  )
}

/** How many days of the period had a workout or missed one. */
function daysOf({ total: { done, partial, missed } }: WorkoutStats): number {
  return (
    done +
    partial +
    (missed.skipped_unable ?? 0) +
    (missed.skipped_unwilling ?? 0) +
    (missed.none ?? 0)
  )
}

/** The share of the planned days that were trained. */
function Regularity({
  stats,
  stats: { period, first, last, total },
}: {
  stats: WorkoutStats
}) {
  const { t, i18n } = useTranslation('workouts')
  const { language } = i18n
  const { done, missed, completion } = total
  const unable = missed.skipped_unable ?? 0
  return (
    <Lead
      title={completion === null ? '—' : percentText(completion, language)}
      caption={
        period === 'all' ? t('stats.allTime') : rangeText(first, last, language)
      }
    >
      {[
        t('stats.done', { done, count: daysOf(stats) - unable }),
        unable > 0 ? t('stats.unable', { count: unable }) : null,
      ]
        .filter(Boolean)
        .join(' ')}
    </Lead>
  )
}

function Results({
  stats,
  stats: { period, total, programs },
  onAll,
}: {
  stats: WorkoutStats
  onAll: () => void
}) {
  const { t } = useTranslation('workouts')
  const { t: home } = useTranslation('today')
  const { partial, missed } = total
  if (daysOf(stats) === 0) {
    return (
      <Summary
        art={<LiftArt />}
        title={t('stats.emptyTitle')}
        text={t(period === 'all' ? 'stats.emptyAll' : 'stats.emptyText')}
      >
        {period === 'all' ? null : (
          <Button variant="secondary" onClick={onAll}>
            {t('stats.showAll')}
          </Button>
        )}
      </Summary>
    )
  }
  return (
    <div className="split">
      <Block
        title={t(total.bucket === 'day' ? 'stats.byDay' : 'stats.byMonth')}
      >
        <Bars total={total} />
        <div className="divide-y divide-(--outline-variant)">
          <Row
            title={t('stats.sets')}
            value={`${total.sets_done} / ${total.sets_total}`}
          />
          <Row title={t('stats.partial')} value={String(partial)} />
        </div>
      </Block>
      <div className="grid content-start gap-3">
        <Block rows title={t('stats.streaks')}>
          {programs.map(({ program_id, name, streak }) => (
            <Row
              key={program_id}
              title={name}
              value={`${streak.current} / ${streak.best}`}
            />
          ))}
        </Block>
        <Block rows title={t('stats.reasons')}>
          <Row
            title={home('reasons.skipped_unable')}
            value={String(missed.skipped_unable ?? 0)}
          />
          <Row
            title={home('reasons.skipped_unwilling')}
            value={String(missed.skipped_unwilling ?? 0)}
          />
          <Row title={t('bulk.noReason')} value={String(missed.none ?? 0)} />
        </Block>
      </div>
    </div>
  )
}
