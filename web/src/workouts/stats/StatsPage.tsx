import { Scale } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import {
  useGetBodyWeightStats,
  useGetWorkoutStats,
  useListPrograms,
  type WorkoutStats,
} from '@/api/generated'
import { Block, Row, RowLink } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { LiftArt } from '@/illustrations/LiftArt'
import { openedFrom } from '@/layout/goBack'
import { WEIGHT } from '../addresses'
import { kgNumber } from '../bodyWeight'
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
      <div className="grid gap-3 px-4 md:px-0">
        <Choices
          className="md:max-w-155"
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
      </div>
      {stats.data ? (
        <Results stats={stats.data} onAll={() => show({ period: 'all' })} />
      ) : stats.isError ? (
        <LoadFailed error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <PageLoading shape="chart" />
      )}
      {programId ? null : <Weight period={period} />}
    </SectionPage>
  )
}

function Results({
  stats: { period, first, last, total, programs },
  onAll,
}: {
  stats: WorkoutStats
  onAll: () => void
}) {
  const { t, i18n } = useTranslation('workouts')
  const { t: home } = useTranslation('today')
  const { language } = i18n
  const { done, partial, missed, completion } = total
  const unable = missed.skipped_unable ?? 0
  const unwilling = missed.skipped_unwilling ?? 0
  const none = missed.none ?? 0
  if (done + partial + unable + unwilling + none === 0) {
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
    <>
      <Lead
        title={completion === null ? '—' : percentText(completion, language)}
        caption={
          period === 'all'
            ? t('stats.allTime')
            : rangeText(first, last, language)
        }
      >
        {[
          t('stats.done', { done, count: done + partial + unwilling + none }),
          unable > 0 ? t('stats.unable', { count: unable }) : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </Lead>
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
              value={String(unable)}
            />
            <Row
              title={home('reasons.skipped_unwilling')}
              value={String(unwilling)}
            />
            <Row title={t('bulk.noReason')} value={String(none)} />
          </Block>
        </div>
      </div>
    </>
  )
}

/** The way to the body weight, until the Health section has a page of its own. */
function Weight({ period }: { period: Period }) {
  const { t, i18n } = useTranslation('workouts')
  const location = useLocation()
  const { data } = useGetBodyWeightStats({ period })
  return (
    <Block rows>
      <RowLink
        section="health"
        icon={Scale}
        title={t('stats.weight')}
        detail={
          data?.latest
            ? t('load.kg', {
                weight: kgNumber(data.latest.weight_kg, i18n.language),
              })
            : t('stats.noWeight')
        }
        to={WEIGHT}
        state={openedFrom(location)}
      />
    </Block>
  )
}
