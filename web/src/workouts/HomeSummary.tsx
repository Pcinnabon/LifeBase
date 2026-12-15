import { useTranslation } from 'react-i18next'
import { useGetWorkoutsToday, type TodayProgram } from '@/api/generated'
import { dateText } from './format'
import { workoutTitle } from './place'

/** The workouts card on the home page: one line per active program and practice about
 * today. */
export function WorkoutsHomeSummary() {
  const today = useGetWorkoutsToday()
  const programs = today.data?.programs ?? []
  if (programs.length === 0) {
    return null
  }
  return (
    <ul className="space-y-1 text-sm">
      {programs.map((item) => (
        <li key={item.program_id} className="break-words">
          {programs.length > 1 && item.kind === 'program' ? (
            <span className="text-muted-foreground">{item.name}: </span>
          ) : null}
          <TodayLine item={item} />
        </li>
      ))}
    </ul>
  )
}

function TodayLine({ item }: { item: TodayProgram }) {
  const { t, i18n } = useTranslation()
  if (item.kind === 'practice') {
    return <PracticeLine item={item} />
  }
  const workout = item.session
  if (workout) {
    const title = workoutTitle(workout.planned)
    if (workout.open) {
      return t('workouts.home.inProgress', {
        title,
        done: workout.done_sets,
        total: workout.total_sets,
      })
    }
    return workout.status === 'done'
      ? t('workouts.home.counted', { title })
      : t('workouts.home.partial', { title })
  }
  if (item.scheduled) {
    return t('workouts.home.planned', {
      title: workoutTitle(item.next_workout),
    })
  }
  return t('workouts.home.rest', {
    date: dateText(item.next_date, i18n.language),
  })
}

/** A practice's line: named by the practice, counted in items. */
function PracticeLine({ item }: { item: TodayProgram }) {
  const { t, i18n } = useTranslation()
  const title = item.name
  const day = item.session
  if (day) {
    if (day.open) {
      return t('workouts.practice.home.inProgress', {
        title,
        done: day.done_sets,
        total: day.total_sets,
      })
    }
    return day.status === 'done'
      ? t('workouts.practice.home.counted', { title })
      : t('workouts.practice.home.partial', { title })
  }
  if (item.scheduled) {
    return t('workouts.practice.home.planned', { title })
  }
  return t('workouts.practice.home.rest', {
    title,
    date: dateText(item.next_date, i18n.language),
  })
}
