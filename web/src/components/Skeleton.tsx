import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

/** The shapes of what is loading: cards of tasks, rows with a picture, a month, a chart. */
type Shape = 'cards' | 'rows' | 'month' | 'chart'

const COUNT: Record<Shape, number> = { cards: 3, rows: 4, month: 35, chart: 1 }

const CARD = 'grid gap-3.5 rounded-xl bg-card px-4 py-5 md:px-7'

function Shapes({ shape, count }: { shape: Shape; count: number }) {
  const items = Array.from({ length: count }, (_, index) => index)
  if (shape === 'cards') {
    return items.map((i) => (
      <div key={i} className="grid gap-2 rounded-xl bg-card px-4 py-5">
        <i className="h-4 w-full" />
        <i className="h-4 w-[55%]" />
      </div>
    ))
  }
  if (shape === 'rows') {
    return (
      <div className={CARD}>
        {items.map((i) => (
          <div key={i} className="flex items-center gap-4">
            <i className="size-11 shrink-0" />
            <div className="grid flex-1 gap-2">
              <i className="h-4 w-full" />
              <i className="h-4 w-[55%]" />
            </div>
          </div>
        ))}
      </div>
    )
  }
  if (shape === 'month') {
    return (
      <div className={CARD}>
        <i className="h-4 w-[55%]" />
        <div className="grid grid-cols-7 gap-1">
          {items.map((i) => (
            <i key={i} className="h-12" />
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className={CARD}>
      <i className="h-4 w-[55%]" />
      <i className="h-10 w-[70%]" />
      <i className="h-4 w-[55%]" />
      <i className="h-40" />
    </div>
  )
}

/**
 * Stands where the content will be while it loads, in the shape of that content. One
 * light runs over all of it (frame.css); a screen reader hears "Loading…".
 */
export function Skeleton({
  shape = 'rows',
  count = COUNT[shape],
  className,
}: {
  shape?: Shape
  count?: number
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div role="status" aria-busy="true" className={cn('skeleton', className)}>
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true" className="grid gap-3">
        <Shapes shape={shape} count={count} />
      </div>
    </div>
  )
}
