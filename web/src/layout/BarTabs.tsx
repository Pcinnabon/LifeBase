import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useTabLine } from './useTabLine'

export interface BarTab {
  id: string
  label: string
  /** A number after the name. */
  count?: number
  /** A tick after the name: this part is finished. */
  done?: boolean
  /** An address, or a function for tabs that are not addresses. */
  to?: string
  onSelect?: () => void
}

/** The pinned button covers this much of the row. */
const PINNED_ROOM = 60

/** Tabs in the top bar, with a line that slides to the open one. They scroll sideways;
 * `pinned` stays at the right edge. */
export function BarTabs({
  label,
  tabs,
  current,
  pinned,
}: {
  label: string
  tabs: readonly BarTab[]
  current: string
  pinned?: ReactNode
}) {
  const open = tabs.findIndex((tab) => tab.id === current)
  const { row, line } = useTabLine(
    label,
    open,
    pinned ? PINNED_ROOM : undefined,
  )
  return (
    <nav ref={row} aria-label={label} className="page-bar-tabs">
      {tabs.map((tab) => {
        const content = (
          <>
            {tab.label}{' '}
            {tab.count === undefined ? null : (
              <span className="font-normal">{tab.count}</span>
            )}
            {tab.done ? <Check aria-hidden="true" className="size-4" /> : null}
          </>
        )
        const active = tab.id === current ? 'page' : undefined
        return tab.to === undefined ? (
          <button
            key={tab.id}
            type="button"
            aria-current={active}
            onClick={tab.onSelect}
          >
            {content}
          </button>
        ) : (
          <Link key={tab.id} to={tab.to} aria-current={active}>
            {content}
          </Link>
        )
      })}
      <span
        ref={line}
        aria-hidden="true"
        hidden={open < 0}
        className="page-bar-line"
      />
      {pinned ? <div className="page-bar-pinned">{pinned}</div> : null}
    </nav>
  )
}
