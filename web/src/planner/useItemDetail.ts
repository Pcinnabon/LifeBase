import { useTranslation } from 'react-i18next'
import type { PlanItemResponse } from '@/api/generated'
import { clockText, lengthText, minutesOf } from './clock'
import { useDayName } from './useDayName'

/** What stands under the name of an item: its section, how long it takes, how much of its
 * checklist is ticked, what it waits for and until when. */
export function useItemDetail() {
  const { t } = useTranslation('planner')
  const dayName = useDayName()
  return (item: PlanItemResponse, { section = true } = {}) =>
    [
      section && item.mine ? t(`sources.${item.source_section}`) : null,
      item.owner ? t('card.from', { name: item.owner.display_name }) : null,
      item.assignee && item.mine && item.handover !== 'declined'
        ? t('card.to', { name: item.assignee.display_name })
        : null,
      item.handover === 'declined' && item.assignee
        ? t('card.declined', { name: item.assignee.display_name })
        : null,
      item.kind === 'work' && item.start
        ? t('card.until', {
            time: clockText(minutesOf(item.start) + item.duration_min),
          })
        : item.kind !== 'reminder'
          ? lengthText(t, item.duration_min)
          : null,
      item.checklist_total > 0
        ? t('card.checklist', {
            done: item.checklist_done,
            total: item.checklist_total,
          })
        : null,
      item.waits_for > 0 && item.status === 'planned'
        ? t('card.waits', { title: firstOpen(item)?.title ?? '' })
        : null,
      // A step is due by an hour of its parent's day.
      item.due_time && item.due_before_min !== null
        ? t('card.until', { time: item.due_time })
        : item.due_day
          ? t('card.due', {
              day: [dayName(item.due_day), item.due_time]
                .filter(Boolean)
                .join(', '),
            })
          : null,
    ]
      .filter(Boolean)
      .join(' · ')
}

const firstOpen = (item: PlanItemResponse) =>
  item.steps.find(({ status }) => status === 'planned')
