import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { PlanItemResponse } from '@/api/generated'
import { TickIcon } from '@/components/TickIcon'
import { useItemDetail } from './useItemDetail'

/** An item in the colours of its section. A tap opens it, the circle marks it done; what
 * is marked in its own section has a way there instead of the circle. */
export function ItemCard({
  item,
  busy,
  detail,
  onOpen,
  onToggle,
}: {
  item: PlanItemResponse
  busy?: boolean
  detail?: string
  onOpen: () => void
  /** Without it the card only opens. */
  onToggle?: () => void
}) {
  const { t } = useTranslation('planner')
  const text = useItemDetail()(item)
  const done = item.status === 'done'
  const elsewhere = item.completion === 'section'
  return (
    <div
      className="plan-card"
      data-source={item.source_section}
      data-over={done || item.status === 'skipped' ? '' : undefined}
    >
      <button type="button" aria-haspopup="dialog" onClick={onOpen}>
        <b>{item.title}</b>
        {item.note ? <small>{item.note}</small> : null}
        <small>{detail ?? text}</small>
      </button>
      {elsewhere && !done && item.link ? (
        <Link
          to={item.link}
          className="plan-tick"
          aria-label={t('card.open', { title: item.title })}
        >
          <ArrowRight aria-hidden="true" className="size-6" />
        </Link>
      ) : onToggle || elsewhere ? (
        <button
          type="button"
          className="plan-tick"
          aria-pressed={done}
          aria-label={t('card.mark', { title: item.title })}
          disabled={busy || elsewhere}
          onClick={onToggle}
        >
          <span>
            <TickIcon className="size-4" drawn={done} />
          </span>
        </button>
      ) : null}
    </div>
  )
}
