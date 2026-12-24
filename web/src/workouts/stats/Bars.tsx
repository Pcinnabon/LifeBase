import { useTranslation } from 'react-i18next'
import type { StatsTotal } from '@/api/generated'
import { partText } from '../statsFormat'

/** So many months fit with their names, of more only three are named. */
const NAMED = 7

/** Counted workouts by day or by month. The dashed line is the best of them. */
export function Bars({ total: { bucket, parts } }: { total: StatsTotal }) {
  const { t, i18n } = useTranslation('workouts')
  const most = Math.max(1, ...parts.map(({ done }) => done))
  const named =
    parts.length <= NAMED && bucket === 'month'
      ? parts
      : [parts[0], parts[Math.floor(parts.length / 2)], parts.at(-1)].filter(
          (part) => part !== undefined,
        )
  return (
    <div
      className="bars"
      role="img"
      aria-label={t(
        bucket === 'day' ? 'stats.byDayLabel' : 'stats.byMonthLabel',
      )}
    >
      <b>{t('stats.sessions', { count: most })}</b>
      <div>
        {parts.map(({ first, done }) => (
          <i
            key={first}
            title={`${partText(first, bucket, i18n.language, true)}: ${done}`}
            style={{ height: `${(done / most) * 100}%` }}
          />
        ))}
      </div>
      <p>
        {named.map(({ first }) => (
          <small key={first}>{partText(first, bucket, i18n.language)}</small>
        ))}
      </p>
    </div>
  )
}
