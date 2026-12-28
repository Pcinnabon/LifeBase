import { useTranslation } from 'react-i18next'
import type { StockItemResponse } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { cn } from '@/lib/utils'
import { pastDayText } from '@/workouts/format'
import { leftText, packagesText } from './amounts'
import { onOrderText } from './orders'

/** An item with what is left of it; a tap opens its card. Without the icon of its category,
 * which would repeat in every row under the category's name. */
export function ItemRow({
  item,
  today,
  onOpen,
}: {
  item: StockItemResponse
  today: string
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation('storage')
  const { language } = i18n
  const { expires_on: until, days_left: days } = item
  const past = until !== null && until < today
  let detail: string | null = null
  if (until !== null) {
    detail = t(past ? 'sheet.untilPast' : 'sheet.until', {
      day: pastDayText(until, today, language),
    })
  } else if (item.at_home && days !== null) {
    detail = days > 0 ? t('sheet.lasts', { count: days }) : t('sheet.lastsOut')
  }
  const packages = packagesText(item, t, language)
  const order = item.order ? onOrderText(item.order, today, t, language) : null
  return (
    <RowButton
      title={item.name}
      detail={
        packages || detail || order ? (
          <>
            {order}
            {order && (packages || detail) ? ' · ' : null}
            {packages}
            {packages && detail ? ' · ' : null}
            <span className={cn(past && 'text-destructive')}>{detail}</span>
          </>
        ) : null
      }
      value={
        <b
          className={cn(
            'text-base font-semibold text-foreground',
            // What is on its way needs nothing any more.
            item.low && item.order?.state !== 'ordered' && 'text-destructive',
          )}
        >
          {leftText(item, t, language)}
        </b>
      }
      end={null}
      aria-haspopup="dialog"
      onClick={onOpen}
    />
  )
}
