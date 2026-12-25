import { Ellipsis, Play, SkipForward } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  markMissedDays,
  useMarkMissedDays,
  type MissedReason,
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
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { HERO_BUTTON, HomeHero } from '@/pages/HomeHero'
import { sessionAddress } from './addresses'
import { useRefreshWorkouts } from './cache'
import { reasonDetail, REASONS } from './calendarStatus'
import { scheduleText } from './format'
import { programIcon } from './icons'
import { isInTurn, versionsOf, workoutOf } from './plan'
import { StartDialog } from './StartDialog'
import { useAmount } from './useAmount'
import { useBegin } from './useBegin'

/** Asks why today's workout is skipped, marks the day and offers to take it back. */
function SkipDialog({
  item,
  date,
  open,
  onOpenChange,
  onSkipped,
}: {
  item: TodayProgram
  date: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSkipped?: () => void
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
        onSkipped?.()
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
              detail={reasonDetail(day, status)}
            >
              {day(`reasons.${status}`)}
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

/** A workout of today: the main task (`lead`) or a row under it. */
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
  const { full, short } = versionsOf(item)
  const icon = programIcon(isInTurn(item))
  const progress =
    session &&
    day('progress', { done: session.done_sets, total: session.total_sets })
  const resume = session ? sessionAddress(session.id) : ''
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
      detail: progress ?? amount(item.name, full),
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
  // The program is the small line, its workout the large one. A program of one workout
  // has only its own name to show, so the days stand above it.
  const title = session
    ? workoutOf(day, item.name, session.workout)
    : workoutOf(day, item.name, full)
  return (
    <>
      <HomeHero
        icon={icon}
        category={
          title ? item.name : scheduleText(t, i18n.language, item.weekdays)
        }
        title={title ?? item.name}
        detail={progress ?? amount(title ?? item.name, full)}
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
              aria-haspopup={short ? 'dialog' : undefined}
              onClick={() => (short ? setDialog('start') : begin())}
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

/** The same workout where it is opened from the plan: to start or go on, or to skip with a
 * reason. */
export function WorkoutRows({
  item,
  date,
  onSkipped,
}: {
  item: TodayProgram
  /** The member's today. */
  date: string
  onSkipped: () => void
}) {
  const { t: day } = useTranslation('today')
  const { start, begin } = useBegin(item)
  const [dialog, setDialog] = useState<'start' | 'skip' | null>(null)
  if (item.session) {
    return (
      <RowLink
        plain
        icon={Play}
        end={null}
        title={day('resume')}
        to={sessionAddress(item.session.id)}
      />
    )
  }
  return (
    <>
      <RowButton
        plain
        icon={Play}
        end={null}
        title={day('start')}
        aria-haspopup="dialog"
        onClick={() => setDialog('start')}
      />
      <RowButton
        plain
        icon={SkipForward}
        end={null}
        title={day('skip')}
        aria-haspopup="dialog"
        onClick={() => setDialog('skip')}
      />
      <Tone section="workouts">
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
          onSkipped={onSkipped}
        />
      </Tone>
    </>
  )
}
