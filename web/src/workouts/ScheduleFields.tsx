import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { WEEKDAYS, weekdayName, type Schedule } from './format'

/** Days of the week (as many as the program has workouts a week, any for a practice)
 * and a start date. */
export function ScheduleFields({
  value,
  onChange,
  workoutsPerWeek,
  showStartDate = true,
}: {
  value: Schedule
  onChange: (value: Schedule) => void
  workoutsPerWeek: number | null
  showStartDate?: boolean
}) {
  const { t, i18n } = useTranslation()
  const toggle = (day: number) => {
    const chosen = value.weekdays.includes(day)
      ? value.weekdays.filter((other) => other !== day)
      : [...value.weekdays, day].sort((a, b) => a - b)
    onChange({ ...value, weekdays: chosen })
  }
  const count = value.weekdays.length
  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          {t('workouts.schedule.days')}
        </legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => {
            const chosen = value.weekdays.includes(day)
            return (
              <button
                key={day}
                type="button"
                aria-pressed={chosen}
                onClick={() => toggle(day)}
                className={cn(
                  'h-10 min-w-12 rounded-md border px-3 text-sm capitalize transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  chosen
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background hover:bg-accent',
                )}
              >
                {weekdayName(day, i18n.language)}
              </button>
            )
          })}
        </div>
        <p
          className={cn(
            'text-sm',
            (workoutsPerWeek === null ? count > 0 : count === workoutsPerWeek)
              ? 'text-muted-foreground'
              : 'text-destructive',
          )}
        >
          {workoutsPerWeek === null
            ? t('workouts.practice.daysHint')
            : t('workouts.schedule.daysHint', {
                count: workoutsPerWeek,
                chosen: count,
              })}
        </p>
      </fieldset>
      {showStartDate ? (
        <div className="space-y-2">
          <Label htmlFor="program-start-date">
            {t('workouts.schedule.startDate')}
          </Label>
          <Input
            id="program-start-date"
            type="date"
            value={value.startDate}
            onChange={(event) =>
              onChange({ ...value, startDate: event.target.value })
            }
            className="w-auto"
          />
        </div>
      ) : null}
    </div>
  )
}
