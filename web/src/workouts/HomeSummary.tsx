import { useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  Dumbbell,
  Flame,
  Play,
  Ellipsis,
  Sunrise,
  Scale,
  Check,
} from 'lucide-react'
import {
  type TodayProgram,
  type BodyWeightStats,
  useMarkMissedDays,
  usePutBodyWeight,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useBegin } from './useBegin'
import { useRefreshWeights, useRefreshWorkouts } from './cache'
import { REASONS } from './calendarStatus'
import { placeText, workoutTitle, versionText } from './place'
import { parseWeight, kgNumber } from './bodyWeight'
import { dateText } from './format'
import { BreakOfferNotice } from './BreakOfferNotice'

const row = 'flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4'
const badge =
  'grid size-11 shrink-0 place-items-center rounded-md bg-tone-container text-on-tone-container'

export function HomeWorkout({
  item,
  date,
}: {
  item: TodayProgram
  date: string
}) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const { start, begin } = useBegin(item)
  const refresh = useRefreshWorkouts()
  const [dialog, show] = useState(false)
  const mark = useMarkMissedDays({
    mutation: {
      onSuccess: async () => {
        show(false)
        await refresh()
      },
    },
  })
  const busy = mark.isPending || start.isPending
  const session = item.session
  const plan = session?.planned ?? item.next_workout
  const practice = item.kind === 'practice'
  const choose = practice && item.has_short_version
  const action = practice
    ? 'ml-auto h-11 px-4'
    : 'h-11 px-4 bg-card text-on-tone-container hover:bg-card/90'
  const launch = session ? (
    <Button
      asChild
      className={action}
      variant={practice ? 'secondary' : 'default'}
    >
      <Link to={`/workouts/sessions/${session.id}`}>
        {!practice && <Play />}
        {day('resume')}
      </Link>
    </Button>
  ) : (
    <Button
      className={action}
      variant={practice ? 'secondary' : 'default'}
      disabled={busy}
      aria-haspopup={choose ? 'dialog' : undefined}
      onClick={() =>
        choose ? show(true) : begin(practice ? 'full' : undefined)
      }
    >
      {!practice && <Play />}
      {day('start')}
    </Button>
  )
  const skip = !session && (
    <Button
      variant="ghost"
      disabled={busy}
      aria-haspopup="dialog"
      aria-label={day('skip')}
      className="h-11 px-3"
      onClick={() => show(true)}
    >
      <Ellipsis className="sm:hidden" />
      <span className="hidden sm:inline">{day('skip')}</span>
    </Button>
  )
  return (
    <section
      data-section="workouts"
      className={practice ? row : 'px-5 pt-2 pb-6 sm:px-6'}
    >
      {practice ? (
        <>
          <span className={badge}>
            <Sunrise />
          </span>
          <div className="min-w-28 flex-1 break-words">
            <strong>{item.name}</strong>
            <p className="text-sm text-muted-foreground">
              {session
                ? versionText(t, plan.variant_index)
                : t('workouts.practice.items', {
                    count: plan.exercises.length,
                  })}
            </p>
          </div>
          {launch}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm font-medium">
            <Dumbbell size={18} />
            {day('training')}
            <span className="ml-auto flex items-center gap-1">
              {item.streak.current > 0 && (
                <>
                  <Flame size={17} />
                  {t('workouts.practice.streak', {
                    count: item.streak.current,
                  })}
                </>
              )}
            </span>
            <div className="sm:hidden">{skip}</div>
          </div>
          <h2 className="mt-3 font-heading text-xl font-bold break-words sm:text-2xl">
            {item.name} · {workoutTitle(plan)}
          </h2>
          <p className="mt-1 text-sm break-words">{placeText(t, plan)}</p>
          {item.break_offer && (
            <BreakOfferNotice
              programId={item.program_id}
              offer={item.break_offer}
            />
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {launch}
            <div className="hidden sm:block">{skip}</div>
          </div>
        </>
      )}
      <Dialog open={dialog} onOpenChange={show}>
        <DialogContent
          showCloseButton
          data-section="workouts"
          aria-describedby={undefined}
        >
          <DialogTitle>{practice ? item.name : day('reason')}</DialogTitle>
          {practice
            ? (['short', 'full'] as const).map((version) => (
                <Button
                  key={version}
                  variant="secondary"
                  className="h-11"
                  disabled={busy}
                  onClick={() => {
                    show(false)
                    begin(version)
                  }}
                >
                  {t(`workouts.practice.${version}`)}
                </Button>
              ))
            : REASONS.map((status) => (
                <Button
                  key={status}
                  variant="secondary"
                  className="h-11"
                  disabled={busy}
                  onClick={() =>
                    mark.mutate({
                      data: {
                        from: date,
                        to: date,
                        program_id: item.program_id,
                        status,
                      },
                    })
                  }
                >
                  {t(`workouts.calendar.status.${status}`)}
                </Button>
              ))}
          {mark.error && <p role="alert">{errorMessage(t, mark.error)}</p>}
          <Button variant="ghost" onClick={() => show(false)}>
            {day('cancel')}
          </Button>
        </DialogContent>
      </Dialog>
      {start.error && <p role="alert">{errorMessage(t, start.error)}</p>}
    </section>
  )
}

export function HomeWeight({ stats }: { stats: BodyWeightStats }) {
  const { t, i18n } = useTranslation()
  const { t: day } = useTranslation('today')
  const refresh = useRefreshWeights()
  const put = usePutBodyWeight({ mutation: { onSuccess: () => refresh() } })
  const [text, set] = useState('')
  const weight = parseWeight(text)
  const last = stats.latest
  return (
    <form
      data-section="health"
      className={row}
      onSubmit={(event) => {
        event.preventDefault()
        if (typeof weight === 'number')
          put.mutate({ day: stats.last, data: { weight_kg: weight } })
      }}
    >
      <span className={badge}>
        <Scale />
      </span>
      <div className="min-w-28 flex-1">
        <strong>{day('weight')}</strong>
        {last && (
          <p className="text-sm text-muted-foreground">
            {dateText(last.date, i18n.language)} ·{' '}
            {kgNumber(last.weight_kg, i18n.language)} {day('kg')}
          </p>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Input
          aria-label={day('weight')}
          className="w-24 text-center"
          inputMode="decimal"
          value={text}
          aria-invalid={weight === null}
          onChange={(e) => set(e.target.value)}
        />
        {day('kg')}
        <Button
          className="size-12"
          aria-label={day('save')}
          disabled={typeof weight !== 'number'}
          pending={put.isPending}
        >
          <Check />
        </Button>
      </div>
      {weight === null && (
        <p className="w-full text-sm text-destructive" role="alert">
          {day('invalid')}
        </p>
      )}
      {put.error && <p role="alert">{errorMessage(t, put.error)}</p>}
    </form>
  )
}
