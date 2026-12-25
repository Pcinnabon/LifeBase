import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  PlanDayResponse,
  PlanGap,
  PlanItemResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { lengthText, minutesOf } from './clock'
import { entriesOf } from './entries'

/** The day by the hour: items, the working time, free time and the line of now. */
export function Timeline({
  plan,
  onPlace,
  renderItem,
}: {
  plan: PlanDayResponse
  /** Puts what fits into free time; absent without a network. */
  onPlace?: (gap: PlanGap) => void
  renderItem: (item: PlanItemResponse) => ReactNode
}) {
  const { t } = useTranslation('planner')
  const entries = entriesOf(plan)
  const now = plan.now ? minutesOf(plan.now) : null
  const next = now === null ? -1 : entries.findIndex(({ at }) => at > now)
  const line = (
    <li>
      <span className="plan-now">{t('timeline.now', { time: plan.now })}</span>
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
          <Fragment
            key={
              'item' in entry
                ? entry.item.id
                : `${'gap' in entry ? 'gap' : 'work'}${entry.at}`
            }
          >
            {index === next ? line : null}
            <li>
              {'item' in entry ? (
                <>
                  <time>{entry.item.start}</time>
                  {renderItem(entry.item)}
                </>
              ) : 'work' in entry ? (
                <>
                  <time>{entry.work.start}</time>
                  <div className="plan-work">
                    {t('timeline.work', { time: entry.work.end })}
                  </div>
                </>
              ) : (
                <>
                  <time>{entry.gap.start}</time>
                  <Free gap={entry.gap} onPlace={onPlace} />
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

function Free({
  gap,
  onPlace,
}: {
  gap: PlanGap
  onPlace?: (gap: PlanGap) => void
}) {
  const { t } = useTranslation('planner')
  return (
    <div className="plan-free">
      <span>{t('timeline.free', { length: lengthText(t, gap.minutes) })}</span>
      {gap.fits_id && onPlace ? (
        <Button
          variant="link"
          className="h-auto min-h-8 min-w-0 p-0 text-left text-sm whitespace-normal"
          onClick={() => onPlace(gap)}
        >
          {t('timeline.fits', { title: gap.fits_title })}
        </Button>
      ) : null}
    </div>
  )
}
