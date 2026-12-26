import { Bell, BellOff, ChevronDown } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { memo, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  notificationsSupported,
  useTimerNotifications,
} from '@/pwa/notifications'
import {
  elapsedShare,
  REST_STEP_SECONDS,
  timerLabel,
  timerText,
  type ActiveTimer,
} from '../timer'
import type { WorkoutTimer } from '../useWorkoutTimer'
import { elapsedStyle } from './elapsedStyle'

/** The buttons of the running timer, the main one first. */
function Controls({
  clock,
  timer,
}: {
  clock: WorkoutTimer
  timer: ActiveTimer
}) {
  const { t } = useTranslation('workouts')
  const step = timer.kind === 'set' ? timer.steps[timer.step] : null
  const main =
    timer.paused !== null ? (
      <Button onClick={clock.resume}>{t('timer.resume')}</Button>
    ) : step && step.kind !== 'work' ? (
      <Button onClick={clock.skip}>{t('timer.skipPrepare')}</Button>
    ) : step?.side === 1 ? (
      <Button onClick={clock.skip}>{t('timer.nextSide')}</Button>
    ) : (
      <Button onClick={clock.pause}>{t('timer.pause')}</Button>
    )
  return (
    <>
      {main}
      {timer.kind === 'rest' ? (
        <Button variant="secondary" onClick={clock.addRest}>
          {t('timer.more', { count: REST_STEP_SECONDS })}
        </Button>
      ) : null}
      <Button variant="secondary" onClick={clock.stop}>
        {t('timer.stop')}
      </Button>
    </>
  )
}

/** Asks for notifications once: after an answer the bell in the corner changes it. */
function NotificationHint({
  notifications,
}: {
  notifications: ReturnType<typeof useTimerNotifications>
}) {
  const { t } = useTranslation('workouts')
  if (!notificationsSupported() || notifications.on) return null
  if (notifications.blocked) {
    return <p className="text-sm/5">{t('timer.notifyBlocked')}</p>
  }
  if (Notification.permission !== 'default') return null
  return (
    <div className="timer-hint">
      <p>{t('timer.notifyText')}</p>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => void notifications.toggle()}
      >
        {t('timer.notify')}
      </Button>
    </div>
  )
}

/** Leaving the page, the screen keeps what it showed: the timer may be gone already. */
const Still = memo(
  ({ children }: { open: boolean; children: ReactNode }) => children,
  (_, next) => !next.open,
)

/** The timer on the whole screen: seen from the floor and from across the room. */
export function TimerScreen({ clock }: { clock: WorkoutTimer }) {
  const { t } = useTranslation('workouts')
  const notifications = useTimerNotifications()
  const { now, open, over } = clock
  // A time that has just run out stays for a moment, whatever follows it.
  const timer = over ? null : clock.timer
  const step = timer?.kind === 'set' ? timer.steps[timer.step] : null
  const label = timer
    ? timerLabel(t, timer)
    : t(over?.name ? 'timer.setOver' : 'timer.restOverText')
  // What is being timed stands over the ring when the ring says "Get ready" or a side.
  const title = timer
    ? timer.kind === 'set'
      ? timer.name
      : label
    : (over?.name ?? t('timer.restOver'))
  return (
    <Dialog.Root open={open} onOpenChange={clock.setOpen}>
      <Dialog.Portal>
        <Dialog.Content
          data-section="workouts"
          data-slot="timer-screen"
          aria-describedby={undefined}
          className="timer-screen duration-(--duration-sheet) ease-sheet data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom"
        >
          <Still open={open}>
            <header className="flex items-center gap-1">
              <Dialog.Title className="min-w-0 flex-1 truncate font-heading text-[1.1875rem]/6 font-bold">
                {title}
              </Dialog.Title>
              {notificationsSupported() && !notifications.blocked ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t(
                    notifications.on ? 'timer.notifyOff' : 'timer.notify',
                  )}
                  onClick={() => void notifications.toggle()}
                >
                  {notifications.on ? <Bell /> : <BellOff />}
                </Button>
              ) : null}
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('timer.collapse')}
                >
                  <ChevronDown />
                </Button>
              </Dialog.Close>
            </header>
            <div className="timer-screen-body">
              <NotificationHint notifications={notifications} />
              <div
                role="timer"
                aria-label={label}
                className="timer-ring"
                style={elapsedStyle(timer ? elapsedShare(timer, now) : 1)}
              >
                <div>
                  <b className="tabular-nums">
                    {timer ? timerText(timer, now) : '00:00'}
                  </b>
                  <span>
                    {timer?.paused != null ? t('timer.paused') : label}
                  </span>
                </div>
              </div>
              {step?.side === 1 ? (
                <p className="text-center">{t('timer.sideText')}</p>
              ) : null}
              <div className="grid gap-3">
                {timer ? (
                  <Controls clock={clock} timer={timer} />
                ) : (
                  <Button
                    onClick={() =>
                      clock.timer ? clock.setOpen(false) : clock.stop()
                    }
                  >
                    {t('timer.toSets')}
                  </Button>
                )}
              </div>
            </div>
          </Still>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
