import { useTranslation } from 'react-i18next'
import {
  useAnswerPlanItem,
  useDeletePlanItem,
  useFinishPlanItem,
  usePostponePlanItem,
  useReopenPlanItem,
  useSkipPlanItem,
  useUpdatePlanItem,
  type PlanItemResponse,
  type PostponeTo,
} from '@/api/generated'
import { showToast } from '@/components/toastStore'
import { errorMessage } from '@/i18n/errors'
import { useDayName } from './useDayName'
import { useRefreshPlan } from './useRefreshPlan'

/** What one tap does with an item. Everything is said in a line that also takes it back. */
export function useItemActions(onDone?: () => void) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('planner')
  const refresh = useRefreshPlan()
  const dayName = useDayName()
  const say = (text: string, undo?: () => void) =>
    showToast({
      section: 'planner',
      text,
      action: undo ? { label: s('undo'), onSelect: undo } : undefined,
    })
  const mutation = {
    onSuccess: () => {
      onDone?.()
      return refresh()
    },
    onError: (error: unknown) => {
      showToast({
        section: 'planner',
        failed: true,
        text: errorMessage(t, error),
      })
      return refresh()
    },
  }
  const finish = useFinishPlanItem({ mutation })
  const reopen = useReopenPlanItem({ mutation })
  const skip = useSkipPlanItem({ mutation })
  const postpone = usePostponePlanItem({ mutation })
  const update = useUpdatePlanItem({ mutation })
  const remove = useDeletePlanItem({ mutation })
  const answer = useAnswerPlanItem({ mutation })

  const back = (item: Pick<PlanItemResponse, 'id' | 'day' | 'start'>) => () =>
    update.mutate({
      itemId: item.id,
      data: { day: item.day, start: item.start },
    })
  return {
    pending: [finish, reopen, skip, postpone, update, remove, answer].some(
      (one) => one.isPending,
    ),
    finish: (item: PlanItemResponse) =>
      finish.mutate(
        { itemId: item.id },
        {
          onSuccess: ({ started }) =>
            say(
              started.length > 0
                ? s('said.started', { title: started[0].title })
                : s('said.done'),
              () => reopen.mutate({ itemId: item.id }),
            ),
        },
      ),
    reopen: (item: PlanItemResponse) => reopen.mutate({ itemId: item.id }),
    skip: (item: PlanItemResponse) =>
      skip.mutate(
        { itemId: item.id },
        {
          onSuccess: () =>
            say(s('said.skipped'), () => reopen.mutate({ itemId: item.id })),
        },
      ),
    postpone: (item: PlanItemResponse, to: PostponeTo) =>
      postpone.mutate(
        { itemId: item.id, data: { to } },
        {
          onSuccess: ({ day, start }) =>
            say(
              day === null
                ? s('said.someday')
                : start === null
                  ? s('said.movedDay', { day: dayName(day) })
                  : s('said.moved', { day: dayName(day), time: start }),
              back(item),
            ),
        },
      ),
    place: (
      item: Pick<PlanItemResponse, 'id' | 'day' | 'start'>,
      day: string,
      start: string,
    ) =>
      update.mutate(
        { itemId: item.id, data: { day, start } },
        {
          onSuccess: () =>
            say(
              s('said.moved', { day: dayName(day), time: start }),
              back(item),
            ),
        },
      ),
    remove: (item: PlanItemResponse) =>
      remove.mutate(
        { itemId: item.id },
        { onSuccess: () => say(s('said.removed')) },
      ),
    answer: (item: PlanItemResponse, take: boolean, note = '') =>
      answer.mutate(
        { itemId: item.id, data: { take, note } },
        {
          onSuccess: () => say(s(take ? 'said.taken' : 'said.declined')),
        },
      ),
  }
}
