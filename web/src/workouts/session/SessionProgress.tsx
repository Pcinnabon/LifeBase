import { useTranslation } from 'react-i18next'
import type { WorkoutSessionResponse } from '@/api/generated'
import { counts, neededSets } from '../plan'

/** How many sets are done and whether that is enough. It stands in the top bar, so it
 * stays in sight while the exercises scroll. */
export function SessionProgress({
  workout,
}: {
  workout: WorkoutSessionResponse
}) {
  const { t } = useTranslation('workouts')
  const { done_sets: done, total_sets: total, status } = workout
  const counted = counts(done, total)
  const verdict = status
    ? t(counted ? 'today.counted' : 'today.notCounted')
    : counted
      ? t('session.enough')
      : t('session.needed', { count: neededSets(total) })
  return (
    <div className="session-progress">
      <b>
        {done} / {total}
      </b>
      <div
        role="progressbar"
        aria-label={t('session.progress')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <i style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <span>{verdict}</span>
    </div>
  )
}
