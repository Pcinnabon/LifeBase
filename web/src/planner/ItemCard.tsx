import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import type { PlanItemResponse } from '@/api/generated'
import { TickIcon } from '@/components/TickIcon'
import { openedFrom } from '@/layout/goBack'
import { ItemDetail } from './ItemDetail'

/** An item in the colours of its section. A tap opens it, the circle marks it done; what
 * is marked in its own section has a way there instead of the circle, and what only takes
 * up its hours has nothing to mark. */
export function ItemCard({
  item,
  busy,
  onOpen,
  onToggle,
}: {
  item: PlanItemResponse
  busy?: boolean
  /** Without it a tap leads to the errand itself: its next times have no window. */
  onOpen?: () => void
  /** Without it the card only opens. */
  onToggle?: () => void
}) {
  const { t } = useTranslation('planner')
  const location = useLocation()
  const done = item.status === 'done'
  const elsewhere = item.completion === 'section'
  const words = (
    <>
      <b>{item.title}</b>
      {item.note ? <small>{item.note}</small> : null}
      <ItemDetail item={item} />
    </>
  )
  return (
    <div
      className="plan-card"
      data-source={item.source_section}
      data-kind={item.kind}
      data-over={done || item.status === 'skipped' ? '' : undefined}
    >
      {onOpen ? (
        <button type="button" aria-haspopup="dialog" onClick={onOpen}>
          {words}
        </button>
      ) : (
        <Link
          to={item.link ?? ''}
          state={openedFrom(location)}
          className="plan-text"
        >
          {words}
        </Link>
      )}
      {item.kind === 'work' ? null : elsewhere && !done && item.link ? (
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
