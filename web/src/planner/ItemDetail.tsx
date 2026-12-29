import { useTranslation } from 'react-i18next'
import type { PlanItemResponse } from '@/api/generated'
import { useItemDetail } from './useItemDetail'

/** The line under the name on a card, with the section in its own colour. */
export function ItemDetail({ item }: { item: PlanItemResponse }) {
  const { t } = useTranslation('planner')
  const rest = useItemDetail()(item, { section: false })
  return (
    <small>
      {item.mine ? (
        <span className="plan-source">
          {t(`sources.${item.source_section}`)}
        </span>
      ) : null}
      {item.mine && rest ? ' · ' : null}
      {rest}
    </small>
  )
}
