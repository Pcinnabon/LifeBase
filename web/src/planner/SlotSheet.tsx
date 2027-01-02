import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import {
  useListSomedayPlanItems,
  type PlanGap,
  type PlanItemResponse,
} from '@/api/generated'
import { RowButton, RowLink } from '@/components/Block'
import { Skeleton } from '@/components/Skeleton'
import { TimeSheet } from '@/components/TimeField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { openedFrom } from '@/layout/goBack'
import { addAddress } from './addresses'
import { clockText, lengthText, minutesOf } from './clock'

/** One tap moves the start to the next quarter of an hour. */
const QUARTER = 15
/** The shortest thing there can be. */
const LEAST = 5
/** As many as the page "Some day" shows at first. */
const MANY = 50

const lengthOf = ({ kind, duration_min }: PlanItemResponse) =>
  kind === 'reminder' ? 0 : duration_min

/** What to put into free time, and when it starts: something of this day without an hour,
 * of some day, or a new errand. */
export function SlotSheet({
  day,
  gap,
  items,
  onPlace,
  onClose,
}: {
  day: string
  gap: PlanGap
  /** Of this day, without an hour. */
  items: PlanItemResponse[]
  onPlace: (item: PlanItemResponse, start: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation('planner')
  const location = useLocation()
  const [first, end] = [minutesOf(gap.start), minutesOf(gap.end)]
  const last = Math.max(first, end - LEAST)
  const within = (minute: number) => Math.min(last, Math.max(first, minute))
  const [start, setStart] = useState(() =>
    within(Math.ceil(first / QUARTER) * QUARTER),
  )
  const [asking, setAsking] = useState(false)
  const someday = useListSomedayPlanItems({ limit: MANY })
  const fits = (item: PlanItemResponse) => start + lengthOf(item) <= end
  const all = [
    ...items,
    ...(someday.data?.items.filter(({ mine }) => mine) ?? []),
  ]
  const time = clockText(start)
  const step = (minute: number, label: string, Icon: typeof Plus) => (
    <Button
      variant="ghost"
      size="icon"
      className="size-13"
      aria-label={label}
      disabled={within(minute) === start}
      onClick={() => setStart(within(minute))}
    >
      <Icon />
    </Button>
  )
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent sheet>
        <DialogTitle>{t('slot.title')}</DialogTitle>
        <DialogDescription>
          {t('slot.free', { from: gap.start, until: gap.end })}
        </DialogDescription>
        <div
          role="group"
          aria-label={t('slot.start')}
          className="flex items-center justify-between rounded-md bg-muted p-1"
        >
          {step(
            Math.ceil(start / QUARTER) * QUARTER - QUARTER,
            t('slot.earlier'),
            Minus,
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            className="min-w-24 rounded-md px-3 py-1 text-center outline-none focus-visible:outline-2 focus-visible:outline-focus"
            onClick={() => setAsking(true)}
          >
            <small className="block text-sm/5 text-muted-foreground">
              {t('slot.start')}
            </small>
            <b aria-live="polite" className="text-[1.375rem]/7 tabular-nums">
              {time}
            </b>
          </button>
          {step(
            Math.floor(start / QUARTER) * QUARTER + QUARTER,
            t('slot.later'),
            Plus,
          )}
        </div>
        <div className="divide-y divide-(--outline-variant)">
          {[...all.filter(fits), ...all.filter((item) => !fits(item))].map(
            (item) => (
              <RowButton
                key={item.id}
                plain
                end={null}
                title={item.title}
                detail={[
                  t(`sources.${item.source_section}`),
                  fits(item) ? null : t('slot.long'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={
                  item.kind === 'reminder'
                    ? null
                    : lengthText(t, item.duration_min)
                }
                onClick={() => onPlace(item, time)}
              />
            ),
          )}
          {someday.isLoading ? <Skeleton shape="rows" count={2} /> : null}
          <RowLink
            plain
            icon={Plus}
            end={null}
            title={t('slot.new')}
            detail={t('slot.newHint')}
            to={addAddress(day, time)}
            state={openedFrom(location)}
          />
        </div>
      </DialogContent>
      {asking ? (
        <TimeSheet
          required
          title={t('slot.start')}
          value={time}
          onChange={(next) => setStart(within(minutesOf(next)))}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </Dialog>
  )
}
