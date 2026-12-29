import { Flag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import type { ErrandResponse } from '@/api/generated'
import { RowLink } from '@/components/Block'
import { Checkbox } from '@/components/ui/checkbox'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { UserAvatar } from '@/profile/UserAvatar'
import { useOnline } from '@/pwa/online'
import { errandAddress } from './addresses'
import { repeatText, shortDayText, whoText } from './words'

/** What the list says already, so its rows do not. */
export interface RowContext {
  today: string
  /** Under a heading with the day only the time is left. */
  day?: boolean
  /** On the page of a label. */
  labels?: boolean
}

/** What matters about an errand, in one line of plain text. */
function useDetails(errand: ErrandResponse, { labels }: RowContext) {
  const { t, i18n } = useTranslation('personal')
  const { steps_done: done, steps_total: total } = errand
  return [
    labels ? null : errand.labels.map(({ name }) => name).join(', '),
    whoText(errand, t),
    errand.deadline ? t('row.lastDay') : null,
    errand.repeat ? repeatText(errand.repeat, i18n.language, t) : null,
    total > 0
      ? done > 0
        ? t('row.stepsDone', { done, total })
        : t('row.steps', { count: total })
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** An errand in a list: a tick, what it is, and when. */
export function ErrandRow({
  errand,
  pending,
  onFinish,
  ...context
}: RowContext & {
  errand: ErrandResponse
  pending: boolean
  onFinish: (errand: ErrandResponse) => void
}) {
  const { t, i18n } = useTranslation('personal')
  const online = useOnline()
  const location = useLocation()
  const details = useDetails(errand, context)
  const { date, time, person } = errand
  const when = [
    date && !context.day
      ? shortDayText(date, context.today, i18n.language, t)
      : null,
    time,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <div className="flex items-center gap-4">
      {errand.can_close ? (
        <Checkbox
          aria-label={t('row.finish', { title: errand.title })}
          // Ticked at once: the row leaves when the server has answered.
          checked={pending}
          disabled={!online || pending}
          onCheckedChange={() => onFinish(errand)}
        />
      ) : person ? (
        <UserAvatar user={person} className="size-6 text-xs" />
      ) : null}
      <RowLink
        to={errandAddress(errand.id)}
        state={openedFrom(location)}
        end={null}
        title={
          <>
            {errand.title}
            {errand.importance === 'high' ? (
              <Flag
                role="img"
                aria-label={t('importance.full.high')}
                className="ml-1.5 inline size-4 align-[-0.125em] text-destructive"
              />
            ) : null}
          </>
        }
        detail={details || null}
        value={
          when ? (
            <span
              className={cn(errand.late && 'font-semibold text-destructive')}
            >
              {when}
            </span>
          ) : null
        }
      />
    </div>
  )
}
