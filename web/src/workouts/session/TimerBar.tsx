import { ChevronUp, Pause, Play, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNow } from '../useNow'
import {
  elapsedShare,
  REST_STEP_SECONDS,
  timerLabel,
  timerText,
} from '../timer'
import type { TimerEnded, WorkoutTimer } from '../useWorkoutTimer'
import { elapsedStyle } from './elapsedStyle'

/** "20 seconds ago", for a timer that ended while the member was away. */
export function EndedAgo({ ended }: { ended: TimerEnded }) {
  const { t } = useTranslation('workouts')
  const seconds = Math.max(0, Math.round((useNow() - ended.at) / 1000))
  return seconds < 60
    ? t('timer.secondsAgo', { count: seconds })
    : t('timer.minutesAgo', { count: Math.floor(seconds / 60) })
}

/** The running timer at the bottom edge, so the sets above it can still be ticked off.
 * It opens to the whole screen. */
export function TimerBar({
  clock,
  onExpand,
}: {
  clock: WorkoutTimer
  onExpand: () => void
}) {
  const { t } = useTranslation('workouts')
  const { timer, now, ended } = clock
  if (!timer) {
    // Only an end the member could not see or hear needs a word.
    if (!ended?.unseen) return null
    return (
      <div
        className="timer-bar"
        data-section="workouts"
        style={elapsedStyle(1)}
      >
        <div role="status">
          <p className="min-w-0 flex-1 py-3.5 font-medium">
            {t(ended.kind === 'rest' ? 'timer.restOver' : 'timer.setOver')}
            {' · '}
            <EndedAgo ended={ended} />
          </p>
          <button
            type="button"
            aria-label={t('timer.toSets')}
            onClick={clock.stop}
          >
            <X aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>
    )
  }
  const paused = timer.paused !== null
  const label = timerLabel(t, timer)
  return (
    <div
      className="timer-bar"
      data-section="workouts"
      style={elapsedStyle(elapsedShare(timer, now))}
    >
      <div role="timer" aria-label={label}>
        <button
          type="button"
          className="timer-bar-main"
          aria-label={t('timer.expand')}
          onClick={onExpand}
        >
          <b className="tabular-nums">{timerText(timer, now)}</b>
          <span>{paused ? t('timer.paused') : label}</span>
        </button>
        {timer.kind === 'rest' ? (
          <button
            type="button"
            aria-label={t('timer.more', { count: REST_STEP_SECONDS })}
            onClick={clock.addRest}
          >
            +{REST_STEP_SECONDS}
          </button>
        ) : null}
        <button
          type="button"
          aria-label={t(paused ? 'timer.resume' : 'timer.pause')}
          onClick={paused ? clock.resume : clock.pause}
        >
          {paused ? (
            <Play aria-hidden="true" className="size-6" />
          ) : (
            <Pause aria-hidden="true" className="size-6" />
          )}
        </button>
        <button
          type="button"
          aria-label={t('timer.expand')}
          tabIndex={-1}
          aria-hidden="true"
          onClick={onExpand}
        >
          <ChevronUp aria-hidden="true" className="size-6" />
        </button>
      </div>
    </div>
  )
}
