import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import {
  useGetPlanItem,
  useUpdatePlanItem,
  type PlanItemResponse,
} from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { openerOf, useLeaveTo } from '@/layout/goBack'
import { PLANNER } from './addresses'
import { ItemForm } from './ItemForm'
import { InnerPage } from './SectionPage'
import { useRefreshPlan } from './useRefreshPlan'

/** Changing an item: everything of an errand, the time of another section's item. */
export function EditPage() {
  const { t } = useTranslation('planner')
  const { itemId = '' } = useParams()
  const back = openerOf(useLocation(), PLANNER)
  const item = useGetPlanItem(itemId)
  return (
    <InnerPage
      title={
        item.data && !item.data.editable ? item.data.title : t('edit.title')
      }
      back={back}
    >
      {item.data ? (
        <Edit item={item.data} back={back} />
      ) : item.isError ? (
        <LoadFailed error={item.error} onRetry={() => void item.refetch()} />
      ) : (
        <PageLoading shape="cards" />
      )}
    </InnerPage>
  )
}

function Edit({ item, back }: { item: PlanItemResponse; back: string }) {
  const { t } = useTranslation('planner')
  const leave = useLeaveTo()
  const refresh = useRefreshPlan()
  const update = useUpdatePlanItem({
    mutation: {
      onSuccess: () => {
        leave(back)
        return refresh()
      },
    },
  })
  // Only what the form shows: an item has more than that.
  const { title, note, kind, day, start, duration_min } = item
  const { window, importance, place } = item
  // The due time of a step follows its parent.
  const due_day = item.due_before_min === null ? item.due_day : null
  return (
    <ItemForm
      initial={{
        title,
        note,
        kind,
        day,
        start,
        duration_min,
        window,
        importance,
        place,
        due_day,
      }}
      own={item.editable}
      fixedDay={item.fixed_day}
      pending={update.isPending}
      error={update.error}
      submit={t('edit.submit')}
      onSubmit={({ title: name, note: text, kind: sort, day: on, ...rest }) =>
        update.mutate({
          itemId: item.id,
          data: {
            ...rest,
            ...(item.fixed_day ? {} : { day: on }),
            ...(item.editable ? { title: name, note: text, kind: sort } : {}),
          },
        })
      }
    />
  )
}
