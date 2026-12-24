import { Check } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'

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

/** What stays free beside the open tab: the edge of the bar, or the pinned button. */
const ROOM = 20
const PINNED_ROOM = 60

/** Tabs in the top bar. They scroll sideways; `pinned` stays at the right edge. */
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
  const nav = useRef<HTMLElement>(null)
  const room = pinned ? PINNED_ROOM : ROOM
  const open = tabs.findIndex((tab) => tab.id === current)
  // A page can open at a tab that lies beyond the edge or under the pinned button.
  useEffect(() => {
    const row = nav.current
    const tab = row?.children[open]
    if (!row || !tab) return
    const [edge, box] = [
      row.getBoundingClientRect(),
      tab.getBoundingClientRect(),
    ]
    const right = edge.right - room
    if (box.right > right) row.scrollLeft += box.right - right
    else if (box.left < edge.left + ROOM) {
      row.scrollLeft -= edge.left + ROOM - box.left
    }
  }, [open, room])
  return (
    <nav ref={nav} aria-label={label} className="page-bar-tabs">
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
      {pinned ? <div className="page-bar-pinned">{pinned}</div> : null}
    </nav>
  )
}
