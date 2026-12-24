import { Activity, Dumbbell, Ellipsis } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  markMissedDays,
  useMarkMissedDays,
  type MissedReason,
  type PlannedWorkout,
  type TodayProgram,
} from '@/api/generated'
import { RowButton, RowLink } from '@/components/Block'
import { ChoiceRow } from '@/components/Choices'
import { Tone } from '@/components/Tone'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { useRefreshWorkouts } from './cache'
import { REASONS } from './calendarStatus'
import { scheduleText } from './format'
import { workoutTitle } from './place'
import { useBegin } from './useBegin'

/** What the workout is made of: "5 exercises · 15 sets", for a practice "5 items". */
function useAmount() {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  return (kind: TodayProgram['kind'], { exercises }: PlannedWorkout) =>
    kind === 'practice'
      ? t('workouts.practice.items', { count: exercises.length })
      : [
          day('exercises', { count: exercises.length }),
          day('sets', {
            count: exercises.reduce((sum, { load }) => sum + load.sets, 0),
          }),
        ].join(' · ')
}

/** Asks why today's workout is skipped, marks the day and offers to take it back. */
function SkipDialog({
  item,
  date,
  open,
  onOpenChange,
}: {
  item: TodayProgram
  date: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const refresh = useRefreshWorkouts()
  const body = (status: MissedReason | null) => ({
    from: date,
    to: date,
    program_id: item.program_id,
    status,
  })
  // The task has left the page by then, so this is not tied to it.
  const undo = () =>
    void markMissedDays(body(null))
      .then(refresh)
      .catch((error: unknown) =>
        showToast({
          text: errorMessage(t, error),
          failed: true,
          action: { label: t('common.retry'), onSelect: undo },
        }),
      )
  const mark = useMarkMissedDays({
    mutation: {
      onSuccess: () => {
        onOpenChange(false)
        showToast({
          text: day('skipped'),
          section: 'workouts',
          action: { label: day('undo'), onSelect: undo },
        })
        return refresh()
      },
    },
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{day('reason')}</DialogTitle>
        <div className="-mx-3 grid gap-1">
          {REASONS.map((status) => (
            <ChoiceRow
              key={status}
              selected={mark.isPending && mark.variables.data.status === status}
              disabled={mark.isPending}
              onSelect={() => mark.mutate({ data: body(status) })}
            >
              {t(`workouts.calendar.status.${status}`)}
            </ChoiceRow>
          ))}
        </div>
        {mark.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, mark.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Starts the workout: at once, or after choosing the version of a practice. */
function StartDialog({
  item,
  start,
  begin,
  open,
  onOpenChange,
}: {
  item: TodayProgram
  open: boolean
  onOpenChange: (open: boolean) => void
} & ReturnType<typeof useBegin>) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const amount = useAmount()
  const short = item.short_workout
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent {...(short ? { 'aria-describedby': undefined } : {})}>
        <DialogTitle>{short ? day('version') : item.name}</DialogTitle>
        {short ? null : (
          <DialogDescription>
            {amount(item.kind, item.next_workout)}
          </DialogDescription>
        )}
        {start.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, start.error)}
          </p>
        ) : null}
        <DialogFooter>
          {short ? (
            <>
              <Button
                variant="secondary"
                disabled={start.isPending}
                onClick={() => begin('short')}
              >
                {day('short', { amount: amount(item.kind, short) })}
              </Button>
              <Button
                variant="secondary"
                disabled={start.isPending}
                onClick={() => begin('full')}
              >
                {day('full', { amount: amount(item.kind, item.next_workout) })}
              </Button>
            </>
          ) : (
            <Button
              pending={start.isPending}
              onClick={() =>
                begin(item.kind === 'practice' ? 'full' : undefined)
              }
            >
              {day('start')}
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A workout or a practice of today: the main task (`lead`) or a row under it. */
export function HomeWorkout({
  item,
  date,
  lead = false,
}: {
  item: TodayProgram
  /** The member's today. */
  date: string
  lead?: boolean
}) {
  const { t, i18n } = useTranslation()
  const { t: day } = useTranslation('today')
  const amount = useAmount()
  const { start, begin } = useBegin(item)
  const [dialog, setDialog] = useState<'start' | 'skip' | null>(null)
  const { session } = item
  const practice = item.kind === 'practice'
  const plan = session?.planned ?? item.next_workout
  const icon = practice ? Activity : Dumbbell
  const progress =
    session &&
    (practice
      ? t('workouts.practice.progress', {
          done: session.done_sets,
          total: session.total_sets,
        })
      : day('progress', { done: session.done_sets, total: session.total_sets }))
  const resume = session ? `/workouts/sessions/${session.id}` : ''
  const windows = (
    <>
      <StartDialog
        item={item}
        start={start}
        begin={begin}
        open={dialog === 'start'}
        onOpenChange={(open) => setDialog(open ? 'start' : null)}
      />
      <SkipDialog
        item={item}
        date={date}
        open={dialog === 'skip'}
        onOpenChange={(open) => setDialog(open ? 'skip' : null)}
      />
    </>
  )
  if (!lead) {
    const row = {
      section: 'workouts',
      icon,
      title: item.name,
      detail:
        progress ?? (practice ? amount(item.kind, plan) : workoutTitle(plan)),
    }
    return (
      <Tone section="workouts">
        {session ? (
          <RowLink {...row} to={resume} />
        ) : (
          <RowButton
            {...row}
            aria-haspopup="dialog"
            onClick={() => setDialog('start')}
          />
        )}
        {windows}
      </Tone>
    )
  }
  return (
    <>
      <HomeHero
        icon={icon}
        category={
          practice
            ? scheduleText(t, i18n.language, item.weekdays)
            : day('week', { name: item.name, week: plan.week })
        }
        title={practice ? item.name : workoutTitle(plan)}
        detail={
          progress ??
          (item.has_short_version
            ? day('eitherVersion')
            : amount(item.kind, plan))
        }
        more={
          session ? null : (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-haspopup="dialog"
              aria-label={day('skip')}
              onClick={() => setDialog('skip')}
            >
              <Ellipsis />
            </Button>
          )
        }
      >
        {session ? (
          <Button asChild className={HERO_BUTTON}>
            <Link to={resume}>{day('resume')}</Link>
          </Button>
        ) : (
          <>
            <Button
              className={HERO_BUTTON}
              pending={start.isPending}
              aria-haspopup={item.has_short_version ? 'dialog' : undefined}
              onClick={() =>
                item.has_short_version
                  ? setDialog('start')
                  : begin(practice ? 'full' : undefined)
              }
            >
              {day('start')}
            </Button>
            <Button
              variant="secondary"
              className="max-md:hidden"
              aria-haspopup="dialog"
              onClick={() => setDialog('skip')}
            >
              {day('skip')}
            </Button>
          </>
        )}
        {start.error && !dialog ? (
          <p role="alert" className="w-full text-sm">
            {errorMessage(t, start.error)}
          </p>
        ) : null}
      </HomeHero>
      {windows}
    </>
  )
}
