import { useTranslation } from 'react-i18next'
import type { PlanItemResponse } from '@/api/generated'
import { lengthText } from './clock'
import { useDayName } from './useDayName'

/** What stands under the name of an item: its section, how long it takes, what it waits
 * for and until when. */
export function useItemDetail() {
  const { t } = useTranslation('planner')
  const dayName = useDayName()
  return (item: PlanItemResponse, { length = true } = {}) =>
    [
      item.mine ? t(`sources.${item.source_section}`) : null,
      item.owner ? t('card.from', { name: item.owner.display_name }) : null,
      item.assignee && item.mine && item.handover !== 'declined'
        ? t('card.to', { name: item.assignee.display_name })
        : null,
      item.handover === 'declined' && item.assignee
        ? t('card.declined', { name: item.assignee.display_name })
        : null,
      length && item.kind !== 'reminder'
        ? lengthText(t, item.duration_min)
        : null,
      item.waits_for > 0 && item.status === 'planned'
        ? t('card.waits', { title: firstOpen(item)?.title ?? '' })
        : null,
      item.due_time
        ? t('card.until', { time: item.due_time })
        : item.due_day
          ? t('card.due', { day: dayName(item.due_day) })
          : null,
    ]
      .filter(Boolean)
      .join(' · ')
}

const firstOpen = (item: PlanItemResponse) =>
  item.steps.find(({ status }) => status === 'planned')
