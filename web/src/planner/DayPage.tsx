import { keepPreviousData } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import {
  useAcceptPlanSuggestion,
  useGetPlanDay,
  useRejectPlanSuggestion,
  type PlanDayResponse,
  type PlanItemResponse,
  type PlanSuggestionResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { sentence } from '@/workouts/format'
import { lengthText } from './clock'
import { DraftSheet } from './DraftSheet'
import { ItemCard } from './ItemCard'
import { ItemSheet } from './ItemSheet'
import { PlanPage } from './PlanPage'
import { Timeline } from './Timeline'
import { useDayName } from './useDayName'
import { useItemActions } from './useItemActions'
import { useRefreshPlan } from './useRefreshPlan'
import { WeekStrip } from './WeekStrip'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The plan of a day: today, or the one in the address. Today also has what stands
 * before and after the plan. */
export function DayPage({
  before,
  after,
  missing,
}: {
  before?: ReactNode
  after?: ReactNode
  /** Instead of the plan when it is not on the device and there is no network. */
  missing?: ReactNode
}) {
  const { t } = useTranslation()
  const { i18n } = useTranslation('planner')
  const online = useOnline()
  const dayName = useDayName()
  const [query] = useSearchParams()
  const asked = query.get('day')
  const day = asked && DAY.test(asked) ? asked : undefined
  const plan = useGetPlanDay(day ? { day } : {}, {
    query: { placeholderData: keepPreviousData, refetchInterval: 60_000 },
  })
  const today = day === undefined || day === plan.data?.today
  return (
    <PlanPage
      tab="day"
      title={today ? t('nav.today') : sentence(dayName(day), i18n.language)}
      wide
      day={day ?? plan.data?.today}
    >
      {today ? before : null}
      {plan.data ? (
        <Day plan={plan.data} after={today ? after : null} />
      ) : plan.isError ? (
        <>
          <LoadFailed error={plan.error} onRetry={() => void plan.refetch()} />
          {today ? after : null}
        </>
      ) : online ? (
        <PageLoading shape="cards" />
      ) : (
        missing
      )}
    </PlanPage>
  )
}

function Day({ plan, after }: { plan: PlanDayResponse; after: ReactNode }) {
  const { t } = useTranslation('planner')
  const online = useOnline()
  const actions = useItemActions()
  const [open, setOpen] = useState<string | null>(null)
  const [drafting, setDrafting] = useState(false)
  const everything = [
    ...plan.timed,
    ...plan.untimed,
    ...plan.questions,
    ...plan.handed,
  ]
  const shown = everything.find(({ id }) => id === open)
  const card = (item: PlanItemResponse) => (
    <ItemCard
      key={item.id}
      item={item}
      busy={actions.pending}
      onOpen={() => setOpen(item.id)}
      onToggle={
        online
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
          renderItem={card}
        />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-6">
        <div className="max-lg:hidden">
          <WeekStrip plan={plan} />
        </div>
        {online
          ? plan.suggestions.map((offer) => (
              <Suggestion key={offer.id} offer={offer} />
            ))
          : null}
        {plan.untimed.length > 0 ? (
          <Block title={t('day.untimed')}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
              {plan.untimed.map(card)}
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
        {after}
      </div>
      {shown ? <ItemSheet item={shown} onClose={() => setOpen(null)} /> : null}
      {drafting ? (
        <DraftSheet day={plan.day} onClose={() => setDrafting(false)} />
      ) : null}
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

/** Something a section offers for the plan. */
function Suggestion({ offer }: { offer: PlanSuggestionResponse }) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('planner')
  const dayName = useDayName()
  const refresh = useRefreshPlan()
  const mutation = { onSuccess: () => refresh() }
  const accept = useAcceptPlanSuggestion({ mutation })
  const reject = useRejectPlanSuggestion({ mutation })
  const busy = accept.isPending || reject.isPending
  const error = accept.error ?? reject.error
  const when = [
    s(`sources.${offer.source_section}`),
    offer.day ? dayName(offer.day) : null,
    offer.start,
    lengthText(s, offer.duration_min),
  ]
  return (
    <Block data-source={offer.source_section}>
      <div className="grid gap-1">
        <p className="text-sm font-semibold text-(--on-fill)">
          {sentence(when.filter(Boolean).join(' · '), i18n.language)}
        </p>
        <h2 className="font-bold break-words">{offer.title}</h2>
        {offer.note ? (
          <p className="text-sm/5 text-muted-foreground">{offer.note}</p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          className="flex-1"
          disabled={busy}
          pending={accept.isPending}
          onClick={() => accept.mutate({ suggestionId: offer.id, data: {} })}
        >
          {s('offer.accept')}
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          disabled={busy}
          onClick={() => reject.mutate({ suggestionId: offer.id })}
        >
          {s('offer.reject')}
        </Button>
      </div>
    </Block>
  )
}
