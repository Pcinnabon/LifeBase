import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import {
  useGetBodyWeightStats,
  useGetWorkoutsToday,
  type BodyWeightStats,
  type TodayProgram,
  type WorkoutPlan,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { useOnline } from '@/pwa/online'
import { workouts } from '@/sections'
import { useStart } from '@/workouts/useBegin'
import { useLastWeight } from './useLastWeight'
import { useWeightInput } from './useWeightInput'
import { isDue, RECENT, useSaveWeight } from './weight'

/** Before a workout, while today's weight is missing: record it and start, or just start.
 * The workout is in the address (`beforeAddress`), so the page can be opened again. */
export function BeforePage() {
  const { t } = useTranslation('health')
  const { t: common } = useTranslation()
  const opener = openerOf(useLocation(), workouts.path)
  const [params] = useSearchParams()
  const today = useGetWorkoutsToday()
  const stats = useGetBodyWeightStats(RECENT)
  const item = today.data?.programs.find(
    ({ program_id }) => program_id === params.get('program'),
  )
  const plan = item?.choices.find(
    ({ workout_index, variant_index }) =>
      String(workout_index) === params.get('workout') &&
      String(variant_index) === params.get('variant'),
  )
  const failed = [today, stats].find((query) => query.isError && !query.data)
  return (
    <Page
      title={t('before.title')}
      section="health"
      // It stands over the page that starts the workout, like the workout itself.
      close={opener}
      closeLabel={common('common.close')}
    >
      {today.data && stats.data ? (
        <Question
          key={params.toString()}
          item={item}
          plan={plan}
          stats={stats.data}
          from={opener}
        />
      ) : failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : (
        <PageLoading shape="cards" count={1} />
      )}
    </Page>
  )
}

function Question({
  item,
  plan,
  stats,
  from,
}: {
  item?: TodayProgram
  plan?: WorkoutPlan
  stats: BodyWeightStats
  from: string
}) {
  // Decided once: saving the weight and starting the workout change both on the way out.
  const [asked] = useState(() =>
    item && plan && !item.session && isDue(stats) ? { item, plan } : null,
  )
  if (!asked) return <Navigate to={from} replace />
  return <Ask {...asked} stats={stats} from={from} />
}

function Ask({
  item,
  plan,
  stats,
  from,
}: {
  item: TodayProgram
  plan: WorkoutPlan
  stats: BodyWeightStats
  from: string
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('health')
  const online = useOnline()
  // Today's own record appears while the workout is starting: it is not the last one.
  const [before] = useState(stats)
  const last = useLastWeight(before)
  const weight = useWeightInput()
  const start = useStart(item, { from, replace: true })
  const begin = () => start.mutate({ id: crypto.randomUUID(), plan })
  const save = useSaveWeight(begin)
  const busy = save.isPending || start.isPending
  const error = save.error ?? start.error
  return (
    <Block>
      <Lead
        title={s('before.question')}
        caption={s('before.caption', { name: item.name })}
      >
        {s('before.text')}
      </Lead>
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-3.5"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          const kg = weight.check()
          if (kg === null || busy) return
          save.mutate({ day: stats.last, data: { weight_kg: kg } })
        }}
      >
        <Field {...weight.field} label={t('weight.label')} hint={last} />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <div className="grid gap-3 md:flex">
          <Button
            type="submit"
            className="md:min-w-44"
            disabled={busy || !online}
            pending={save.isPending || (start.isPending && save.isSuccess)}
          >
            {s('before.start')}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={begin}>
            {s('before.skip')}
          </Button>
        </div>
      </form>
    </Block>
  )
}
