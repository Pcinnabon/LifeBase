import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useMarkMissedDays,
  useStartWorkout,
  type CalendarEntry,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useRefreshWorkouts } from './cache'
import { REASONS, STATUS_DOT, isMissed, type Reason } from './calendarStatus'
import { dayText } from './format'
import { versionText } from './place'

/** One day of the calendar: each program's status there and what can be done. */
export function DayDetails({
  day,
  today,
  entries,
  names,
}: {
  day: string
  today: string
  entries: CalendarEntry[]
  names: Map<string, string>
}) {
  const { t, i18n } = useTranslation()
  return (
    <section
      aria-label={dayText(day, i18n.language)}
      className="space-y-3 rounded-xl border p-4"
    >
      <h2 className="font-medium first-letter:uppercase">
        {dayText(day, i18n.language)}
      </h2>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t('workouts.calendar.nothing')}
        </p>
      ) : (
        <ul className="space-y-4">
          {entries.map((entry) => (
            <li key={entry.program_id}>
              <EntryDetails
                entry={entry}
                today={today}
                name={names.get(entry.program_id) ?? ''}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function EntryDetails({
  entry,
  today,
  name,
}: {
  entry: CalendarEntry
  today: string
  name: string
}) {
  const { t } = useTranslation()
  const refresh = useRefreshWorkouts()
  const mark = useMarkMissedDays({ mutation: { onSuccess: () => refresh() } })
  const log = useStartWorkout({ mutation: { onSuccess: () => refresh() } })
  const setReason = (status: Reason | null) =>
    mark.mutate({
      data: {
        from: entry.day,
        to: entry.day,
        status,
        program_id: entry.program_id,
      },
    })
  const logDone = () =>
    log.mutate({
      data: {
        id: crypto.randomUUID(),
        program_id: entry.program_id,
        day: entry.day,
      },
    })
  const missed = isMissed(entry.status) && entry.day <= today
  const busy = mark.isPending || log.isPending
  const error = mark.error ?? log.error
  // A practice's day is named by its version; the practice's name is already shown.
  const title =
    entry.kind === 'practice'
      ? entry.variant_index === null
        ? ''
        : versionText(t, entry.variant_index)
      : [entry.day_type_name, entry.variant_name]
          .filter((part, index, parts) => part && parts.indexOf(part) === index)
          .join(' · ')

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className={`size-2.5 rounded-full ${STATUS_DOT[entry.status]}`}
        />
        <span className="font-medium break-words">{name}</span>
        <span className="text-sm text-muted-foreground">
          {t(`workouts.calendar.status.${entry.status}`)}
          {title ? ` · ${title}` : ''}
        </span>
      </div>
      {entry.session_id && !isMissed(entry.status) ? (
        <Button asChild size="sm" variant="secondary">
          <Link to={`/workouts/sessions/${entry.session_id}`}>
            {t('workouts.today.open')}
          </Link>
        </Button>
      ) : null}
      {missed ? (
        <div className="space-y-2">
          <div
            role="group"
            aria-label={t('workouts.calendar.reason', { name })}
            className="flex flex-wrap gap-2"
          >
            {REASONS.map((reason) => (
              <Button
                key={reason}
                size="sm"
                variant={entry.status === reason ? 'default' : 'secondary'}
                aria-pressed={entry.status === reason}
                disabled={busy}
                onClick={() =>
                  setReason(entry.status === reason ? null : reason)
                }
              >
                {t(`workouts.calendar.status.${reason}`)}
              </Button>
            ))}
          </div>
          {entry.day < today ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={logDone}
            >
              {t('workouts.calendar.logDone')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
    </div>
  )
}
