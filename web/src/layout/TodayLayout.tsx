import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Toolbar } from './Toolbar'

function syncHeader(pane: HTMLDivElement) {
  const task = pane.querySelector<HTMLElement>('[data-tile="primary"]')
  const expanded = !!task && pane.scrollTop < task.offsetHeight - 0.5
  pane.querySelector('header')?.toggleAttribute('data-expanded', expanded)
  if (task) task.inert = !expanded
}

export function TodayLayout({
  hero,
  children,
}: {
  hero?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const pane = useRef<HTMLDivElement>(null)
  const active = !!hero
  useLayoutEffect(() => {
    const node = pane.current
    if (!node) return undefined
    syncHeader(node)
    if (!active || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => syncHeader(node))
    const task = node.querySelector('[data-tile="primary"]')
    if (task) observer.observe(task)
    return () => observer.disconnect()
  }, [active])
  return (
    <div
      ref={pane}
      onScroll={(event) => syncHeader(event.currentTarget)}
      className={`screen-in flex min-h-0 flex-1 flex-col overflow-y-auto [overflow-anchor:none] ${active ? 'snap-y snap-mandatory scroll-pt-16' : ''}`}
    >
      <Toolbar today hero={active} title={t('nav.today')} />
      {active && (
        <div
          data-tile="primary"
          data-section="workouts"
          className="snap-start shrink-0 bg-card"
        >
          {hero}
        </div>
      )}
      <div className="mx-auto w-full max-w-6xl min-h-[calc(100%_-_4rem)] shrink-0 snap-start px-3 py-5 md:px-6">
        {children}
      </div>
    </div>
  )
}
