import { Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  REST_STEP_SECONDS,
  clockText,
  secondsLeft,
  type ActiveTimer,
} from './timer'

/** The running timer, kept in view at the bottom of the screen. */
export function TimerBar({
  timer,
  now,
  exerciseName,
  onAddRest,
  onStop,
}: {
  timer: ActiveTimer
  now: number
  /** The timed set's exercise. */
  exerciseName: string | null
  onAddRest: () => void
  onStop: () => void
}) {
  const { t } = useTranslation()
  const left = secondsLeft(timer.endsAt, now)
  let label = t('workouts.timer.rest')
  if (timer.kind === 'set') {
    const step = timer.steps[timer.step]
    label =
      step.kind === 'prepare'
        ? t('workouts.timer.prepare', { name: exerciseName })
        : step.kind === 'switch'
          ? t('workouts.timer.switch')
          : step.side === null
            ? (exerciseName ?? '')
            : t('workouts.timer.side', { name: exerciseName, side: step.side })
  }
  return (
    <div className="fixed inset-x-0 bottom-20 z-20 px-4 md:bottom-6">
      <div
        role="timer"
        aria-label={label}
        className="mx-auto flex max-w-md items-center gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur"
      >
        <Timer
          className="size-5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">
            {clockText(left)}
          </p>
        </div>
        {timer.kind === 'rest' ? (
          <Button variant="outline" size="sm" onClick={onAddRest}>
            {t('workouts.timer.more', { count: REST_STEP_SECONDS })}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={onStop}>
          {t('workouts.timer.stop')}
        </Button>
      </div>
    </div>
  )
}
