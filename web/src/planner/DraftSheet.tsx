import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useArrangePlanDay, useDraftPlanDay } from '@/api/generated'
import { ChoiceRow } from '@/components/Choices'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useItemDetail } from './useItemDetail'
import { useRefreshPlan } from './useRefreshPlan'

/** Where the items without an hour would stand. The member leaves out what they do not
 * want and accepts the rest; until then nothing changes. */
export function DraftSheet({
  day,
  onClose,
}: {
  day: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('planner')
  const detail = useItemDetail()
  const refresh = useRefreshPlan()
  const [without, setWithout] = useState<ReadonlySet<string>>(new Set())
  const { mutate, ...draft } = useDraftPlanDay()
  useEffect(() => mutate({ day }), [mutate, day])
  const arrange = useArrangePlanDay({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const error = draft.error ?? arrange.error
  const placed = draft.data?.placed ?? []
  const kept = placed.filter(({ item }) => !without.has(item.id))
  const toggle = (id: string) => {
    const next = new Set(without)
    if (!next.delete(id)) next.add(id)
    setWithout(next)
  }
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent sheet>
        <DialogTitle>{s('draft.title')}</DialogTitle>
        <DialogDescription>
          {s(draft.data && placed.length === 0 ? 'draft.none' : 'draft.text')}
        </DialogDescription>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        {draft.isPending ? <Skeleton shape="rows" count={2} /> : null}
        {placed.length > 0 ? (
          <div className="grid gap-1">
            {placed.map(({ item, start }) => (
              <ChoiceRow
                key={item.id}
                selected={!without.has(item.id)}
                onSelect={() => toggle(item.id)}
                detail={detail(item)}
              >
                {`${start} · ${item.title}`}
              </ChoiceRow>
            ))}
          </div>
        ) : null}
        {draft.data && draft.data.left.length > 0 ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('draft.left', {
              titles: draft.data.left.map(({ title }) => title).join(', '),
            })}
          </p>
        ) : null}
        <DialogFooter>
          {placed.length > 0 ? (
            <Button
              disabled={kept.length === 0}
              pending={arrange.isPending}
              onClick={() =>
                arrange.mutate({
                  day,
                  data: {
                    placed: kept.map(({ item, start }) => ({
                      item_id: item.id,
                      start,
                    })),
                  },
                })
              }
            >
              {s('draft.accept')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button variant="ghost">{t('common.cancel')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
