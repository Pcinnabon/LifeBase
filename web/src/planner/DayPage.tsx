import { keepPreviousData } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import {
  useGetPlanDay,
  type PlanDayResponse,
  type PlanGap,
  type PlanItemResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { sentence } from '@/workouts/format'
import { DraftSheet } from './DraftSheet'
import { untimedOf, type Shown } from './entries'
import { ItemCard } from './ItemCard'
import { ItemSheet } from './ItemSheet'
import { PlanPage } from './PlanPage'
import { SlotSheet } from './SlotSheet'
import { Timeline } from './Timeline'
import { useDayName } from './useDayName'
import { useItemActions } from './useItemActions'
import { WeekStrip } from './WeekStrip'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The plan of a day: today, or the one in the address. */
export function DayPage() {
  const [query] = useSearchParams()
  const asked = query.get('day')
  const day = asked && DAY.test(asked) ? asked : undefined
  const plan = useGetPlanDay(day ? { day } : {}, {
    query: { placeholderData: keepPreviousData, refetchInterval: 60_000 },
  })
  return (
    <PlanPage tab="day" wide day={day ?? plan.data?.today}>
      {plan.data ? (
        <Day plan={plan.data} />
      ) : plan.isError ? (
        <LoadFailed error={plan.error} onRetry={() => void plan.refetch()} />
      ) : (
        <PageLoading shape="cards" />
      )}
    </PlanPage>
  )
}

function Day({ plan }: { plan: PlanDayResponse }) {
  const { t } = useTranslation('planner')
  const online = useOnline()
  const actions = useItemActions()
  const [open, setOpen] = useState<string | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [filling, setFilling] = useState<PlanGap | null>(null)
  const everything = [
    ...plan.timed,
    ...plan.untimed,
    ...plan.questions,
    ...plan.handed,
  ]
  const shown = everything.find(({ id }) => id === open)
  const untimed = untimedOf(plan)
  const card = ({ item, ahead }: Shown) => (
    <ItemCard
      key={item.id}
      item={item}
      busy={actions.pending}
      onOpen={ahead ? undefined : () => setOpen(item.id)}
      onToggle={
        online && !ahead
          ? () =>
              item.status === 'planned'
                ? actions.finish(item)
                : actions.reopen(item)
          : undefined
      }
    />
  )
  const waiting = plan.untimed.filter(
    (item) => item.status === 'planned' && item.mine,
  )
  return (
    <div className="split">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-6">
        <div className="lg:hidden">
          <WeekStrip plan={plan} />
        </div>
        {online ? (
          <Questions
            items={plan.questions}
            today={plan.today}
            actions={actions}
            onOpen={setOpen}
          />
        ) : null}
        <Timeline
          plan={plan}
          onPlace={
            online && !actions.pending
              ? ({ fits_id, fits_title, fits_start }) => {
                  if (fits_id && fits_title && fits_start) {
                    const known = everything.find(({ id }) => id === fits_id)
                    actions.place(
                      known ?? { id: fits_id, day: null, start: null },
                      plan.day,
                      fits_start,
                    )
                  }
                }
              : undefined
          }
          onFill={online ? setFilling : undefined}
          renderItem={card}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-6">
        <div className="max-lg:hidden">
          <WeekStrip plan={plan} />
        </div>
        {untimed.length > 0 ? (
          <Block title={t('day.untimed')}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
              {untimed.map(card)}
            </div>
            {online && waiting.length > 0 && plan.day >= plan.today ? (
              <Button
                variant="secondary"
                aria-haspopup="dialog"
                onClick={() => setDrafting(true)}
              >
                <Sparkles aria-hidden="true" />
                {t('draft.button')}
              </Button>
            ) : null}
          </Block>
        ) : null}
        {plan.handed.length > 0 ? (
          <Block title={t('day.handed')}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
              {plan.handed.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  onOpen={() => setOpen(item.id)}
                />
              ))}
            </div>
          </Block>
        ) : null}
      </div>
      {shown ? <ItemSheet item={shown} onClose={() => setOpen(null)} /> : null}
      {filling ? (
        <SlotSheet
          day={plan.day}
          gap={filling}
          items={waiting}
          onPlace={(item, start) => {
            setFilling(null)
            actions.place(item, plan.day, start)
          }}
          onClose={() => setFilling(null)}
        />
      ) : null}
      {drafting ? (
        <DraftSheet day={plan.day} onClose={() => setDrafting(false)} />
      ) : null}
      {actions.dialog}
    </div>
  )
}

/** What should be over and is not marked: one at a time, so that it is one tap each. */
function Questions({
  items,
  today,
  actions,
  onOpen,
}: {
  items: PlanItemResponse[]
  today: string
  actions: ReturnType<typeof useItemActions>
  onOpen: (id: string) => void
}) {
  const { t, i18n } = useTranslation('planner')
  const dayName = useDayName()
  const [item] = items
  if (!item) return null
  const when =
    item.day === today || item.day === null
      ? t('question.today', { time: item.start })
      : item.start
        ? t('question.day', { day: dayName(item.day), time: item.start })
        : dayName(item.day)
  return (
    <Block className="bg-tone-container text-on-tone-container">
      <div>
        <h2 className="font-bold break-words">
          {t('question.title', { title: item.title })}
        </h2>
        <p className="text-sm/5">
          {[
            sentence(when, i18n.language),
            items.length > 1
              ? t('question.more', { count: items.length - 1 })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {item.completion === 'section' ? (
          <Button
            className="flex-1"
            aria-haspopup="dialog"
            onClick={() => onOpen(item.id)}
          >
            {t('question.open')}
          </Button>
        ) : (
          <Button
            className="flex-1"
            disabled={actions.pending}
            onClick={() => actions.finish(item)}
          >
            {t('question.done')}
          </Button>
        )}
        {item.mine ? (
          <>
            <Button
              variant="secondary"
              className="flex-1 bg-card"
              disabled={actions.pending}
              onClick={() => actions.postpone(item, 'later')}
            >
              {t('question.later')}
            </Button>
            {item.fixed_day ? null : (
              <Button
                variant="secondary"
                className="flex-1 bg-card"
                disabled={actions.pending}
                onClick={() => actions.postpone(item, 'tomorrow')}
              >
                {t('question.tomorrow')}
              </Button>
            )}
            <Button
              variant="ghost"
              className="flex-1"
              disabled={actions.pending}
              onClick={() => actions.skip(item)}
            >
              {t('question.skip')}
            </Button>
          </>
        ) : null}
      </div>
    </Block>
  )
}
