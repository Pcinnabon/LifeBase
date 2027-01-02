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
import { hoursText, repeatShortText, shortDayText, whoText } from './words'

/** What the list says already, so its rows do not. */
export interface RowContext {
  today: string
  /** Under a heading with the day only the time is left. */
  day?: boolean
  /** On the page of a label. */
  labels?: boolean
}

/** The member does it, so the member also takes "done" back. */
const isOwn = ({ person, owner }: ErrandResponse) =>
  person === null || owner !== null

/** Under the heading "Not done in time" the row says for which day it was. */
const isMissed = ({ late }: ErrandResponse, { day }: RowContext) =>
  late && !!day

/** What matters about an errand, in one short line of plain text. */
function useDetails(errand: ErrandResponse, context: RowContext) {
  const { t, i18n } = useTranslation('personal')
  const { labels, today } = context
  const { steps_done: done, steps_total: total } = errand
  const names = labels ? '' : errand.labels.map(({ name }) => name).join(', ')
  // Of one that is over only this matters.
  if (errand.status !== 'open') {
    const friend = isOwn(errand) ? null : errand.closed_by?.display_name
    return [names, friend].filter(Boolean).join(' · ')
  }
  const who = whoText(errand, t)
  if (isMissed(errand, context) && errand.date) {
    const day = [
      shortDayText(errand.date, today, i18n.language, t),
      errand.time,
    ]
    return [names, who, t('row.was', { day: day.filter(Boolean).join(', ') })]
      .filter(Boolean)
      .join(' · ')
  }
  return [
    names,
    who,
    // Both do not fit into a line; the page of the errand tells the rest.
    errand.repeat
      ? repeatShortText(errand.repeat, i18n.language, t)
      : errand.deadline
        ? t('row.lastDay')
        : null,
    // The labels and the checklist together do not fit into a line.
    total > 0 && !names
      ? done > 0
        ? t('row.stepsDone', { done, total })
        : t('row.steps', { count: total })
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** What it is, with a flag when it matters most. */
export function ErrandTitle({
  errand,
}: {
  errand: Pick<ErrandResponse, 'title' | 'status' | 'importance'>
}) {
  const { t } = useTranslation('personal')
  const done = errand.status === 'done'
  return (
    <>
      <span className={cn(done && 'text-muted-foreground line-through')}>
        {errand.title}
      </span>
      {errand.importance === 'high' && !done ? (
        <Flag
          role="img"
          aria-label={t('importance.full.high')}
          className="ml-1.5 inline size-4 align-[-0.125em] text-destructive"
        />
      ) : null}
    </>
  )
}

/** An errand in a list: a tick, what it is, and when. One that is done can stay in its
 * list, struck through; its tick can be taken off. What only takes up its hours has none. */
export function ErrandRow({
  errand,
  pending,
  onFinish,
  onReopen,
  ...context
}: RowContext & {
  errand: ErrandResponse
  pending: boolean
  onFinish: (errand: ErrandResponse) => void
  onReopen: (errand: ErrandResponse) => void
}) {
  const { t, i18n } = useTranslation('personal')
  const online = useOnline()
  const location = useLocation()
  const details = useDetails(errand, context)
  const { date, person } = errand
  const done = errand.status === 'done'
  const when = isMissed(errand, context)
    ? ''
    : [
        date && !context.day
          ? shortDayText(date, context.today, i18n.language, t)
          : null,
        hoursText(errand),
      ]
        .filter(Boolean)
        .join(', ')
  return (
    <div className="flex items-center gap-4">
      {errand.busy ? (
        // Its name stands under those with a tick.
        <span aria-hidden="true" className="size-6 shrink-0" />
      ) : errand.can_close || done ? (
        <Checkbox
          aria-label={t(done ? 'row.reopen' : 'row.finish', {
            title: errand.title,
          })}
          // The tap shows at once, the answer of the server confirms it.
          checked={done !== pending}
          disabled={!online || pending || (done && !isOwn(errand))}
          onCheckedChange={() => (done ? onReopen(errand) : onFinish(errand))}
        />
      ) : person ? (
        <UserAvatar user={person} className="size-6 text-xs" />
      ) : null}
      <RowLink
        // A long word breaks instead of widening the page.
        className="min-w-0"
        to={errandAddress(errand.id)}
        state={openedFrom(location)}
        end={null}
        title={<ErrandTitle errand={errand} />}
        detail={
          details ? (
            <span className={cn(errand.late && 'text-destructive')}>
              {details}
            </span>
          ) : null
        }
        value={
          when ? (
            <span className={cn(errand.late && 'text-destructive')}>
              {when}
            </span>
          ) : null
        }
      />
    </div>
  )
}
