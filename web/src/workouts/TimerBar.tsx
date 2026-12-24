import { Bell, BellOff, Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  notificationsSupported,
  useTimerNotifications,
} from '@/pwa/notifications'
import {
  REST_STEP_SECONDS,
  clockText,
  secondsLeft,
  timerLabel,
  type ActiveTimer,
} from './timer'
import type { TimerEnded } from './useWorkoutTimer'

/** The running timer, kept in view at the bottom of the screen. */
export function TimerBar({
  timer,
  now,
  onAddRest,
  onStop,
}: {
  timer: ActiveTimer
  now: number
  onAddRest: () => void
  onStop: () => void
}) {
  const { t } = useTranslation()
  const notifications = useTimerNotifications()
  const left = secondsLeft(timer.endsAt, now)
  const label = timerLabel(t, timer)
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
          {notifications.blocked ? (
            <p className="text-xs text-muted-foreground">
              {t('workouts.timer.notifyBlocked')}
            </p>
          ) : null}
        </div>
        {notificationsSupported() ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('workouts.timer.notify')}
            aria-pressed={notifications.on}
            onClick={() => void notifications.toggle()}
          >
            {notifications.on ? (
              <Bell className="size-5" aria-hidden="true" />
            ) : (
              <BellOff
                className="size-5 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </Button>
        ) : null}
        {timer.kind === 'rest' ? (
          <Button variant="secondary" size="sm" onClick={onAddRest}>
            {t('workouts.timer.more', { count: REST_STEP_SECONDS })}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={onStop}>
          {t('workouts.timer.stop')}
        </Button>
      </div>
    </div>
  )
}

/**
 * A rest, or a timed set or item with no rest after it, that ended while the member
 * was away from the screen (phone locked, another app in front): how long ago it
 * ended, until they dismiss it or start the next timer.
 */
export function TimerEndedNote({
  ended,
  now,
  onDismiss,
}: {
  ended: TimerEnded
  now: number
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  const seconds = Math.max(0, Math.round((now - ended.at) / 1000))
  const rest = ended.kind === 'rest'
  const text =
    seconds < 60
      ? rest
        ? t('workouts.timer.restEndedSeconds', { count: seconds })
        : t('workouts.timer.timerEndedSeconds', { count: seconds })
      : rest
        ? t('workouts.timer.restEndedMinutes', {
            count: Math.floor(seconds / 60),
          })
        : t('workouts.timer.timerEndedMinutes', {
            count: Math.floor(seconds / 60),
          })
  return (
    <div className="fixed inset-x-0 bottom-20 z-20 px-4 md:bottom-6">
      <div
        role="status"
        className="mx-auto flex max-w-md items-center gap-3 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur"
      >
        <Timer
          className="size-5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <p className="min-w-0 flex-1 font-medium">{text}</p>
        <Button variant="secondary" size="sm" onClick={onDismiss}>
          {t('workouts.timer.dismiss')}
        </Button>
      </div>
    </div>
  )
}
