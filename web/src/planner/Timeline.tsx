import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlanDayResponse, PlanGap } from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { useCurrentUser } from '@/auth/session'
import { todayIn } from '@/workouts/format'
import { clockText, lengthText } from './clock'
import { entriesOf, type Shown } from './entries'
import { useMinute } from './useMinute'

/** The day by the hour: items, free time and the line of now. */
export function Timeline({
  plan,
  onPlace,
  onFill,
  renderItem,
}: {
  plan: PlanDayResponse
  /** Puts what fits into free time; absent without a network. */
  onPlace?: (gap: PlanGap) => void
  /** Asks what to put there and when; absent without a network. */
  onFill?: (gap: PlanGap) => void
  renderItem: (shown: Shown) => ReactNode
}) {
  const { t } = useTranslation('planner')
  const entries = entriesOf(plan)
  const { timezone } = useCurrentUser()
  const minute = useMinute()
  // By the clock of the device: the plan may be a saved one, read without a network.
  const now = plan.day === todayIn(timezone) ? minute : null
  const next = now === null ? -1 : entries.findIndex(({ at }) => at > now)
  const line = (
    <li className="plan-now">
      {now === null ? null : t('timeline.now', { time: clockText(now) })}
    </li>
  )
  if (entries.length === 0) {
    return (
      <Block>
        <p className="py-4 text-center text-muted-foreground">
          {t('timeline.empty')}
        </p>
      </Block>
    )
  }
  return (
    <Block>
      <h2 className="sr-only">{t('timeline.title')}</h2>
      <ol className="plan-line">
        {entries.map((entry, index) => (
          <Fragment key={'item' in entry ? entry.item.id : `gap${entry.at}`}>
            {index === next ? line : null}
            <li>
              {'item' in entry ? (
                <>
                  <time>{entry.item.start}</time>
                  {renderItem(entry)}
                </>
              ) : (
                <>
                  <time>{entry.gap.start}</time>
                  <Free gap={entry.gap} onPlace={onPlace} onFill={onFill} />
                </>
              )}
            </li>
          </Fragment>
        ))}
        {now !== null && next === -1 ? line : null}
      </ol>
    </Block>
  )
}

/** A tap anywhere on it asks what to put here; what fits best is one tap of its own. */
function Free({
  gap,
  onPlace,
  onFill,
}: {
  gap: PlanGap
  onPlace?: (gap: PlanGap) => void
  onFill?: (gap: PlanGap) => void
}) {
  const { t } = useTranslation('planner')
  const words = t('timeline.free', { length: lengthText(t, gap.minutes) })
  return (
    <div className="plan-free">
      {onFill ? (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => onFill(gap)}
        >
          {words}
        </button>
      ) : (
        <span>{words}</span>
      )}
      {gap.fits_id && onPlace ? (
        <Button
          variant="link"
          className="h-auto min-h-8 shrink p-0 text-left text-sm wrap-anywhere whitespace-normal"
          onClick={() => onPlace(gap)}
        >
          {t('timeline.fits', { title: gap.fits_title })}
        </Button>
      ) : null}
    </div>
  )
}
