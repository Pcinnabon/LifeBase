import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { landing } from './sortable'

interface Drag {
  from: number
  to: number
  /** How far the row has been pulled. */
  by: number
  /** Where it was taken and where the rows stood then. */
  y: number
  tops: number[]
  heights: number[]
}

/**
 * A list the member puts in order: a row is pulled by its handle, or moved with the
 * arrows (the way for a keyboard and a screen reader). The page keeps the order and
 * decides when to save it.
 */
export function SortableList<T>({
  items,
  itemKey,
  name,
  onMove,
  disabled = false,
  children,
}: {
  items: readonly T[]
  itemKey: (item: T) => string
  /** What a screen reader calls the row. */
  name: (item: T) => string
  onMove: (from: number, to: number) => void
  disabled?: boolean
  children: (item: T) => ReactNode
}) {
  const { t } = useTranslation()
  const list = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  // The arrow that was pressed keeps the focus after its row has moved.
  const pressed = useRef<{ key: string; step: 1 | -1 }>(null)
  const [said, say] = useState('')

  useLayoutEffect(() => {
    const last = pressed.current
    if (!last) return
    pressed.current = null
    const index = items.findIndex((item) => itemKey(item) === last.key)
    const arrows =
      list.current?.children[index]?.querySelectorAll<HTMLButtonElement>(
        ':scope > button',
      )
    const same = arrows?.[last.step < 0 ? 0 : 1]
    const other = arrows?.[last.step < 0 ? 1 : 0]
    ;(same?.disabled ? other : same)?.focus()
  })

  const grab = (event: PointerEvent<HTMLElement>, from: number) => {
    if (disabled || !list.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const boxes = [...list.current.children].map((row) =>
      row.getBoundingClientRect(),
    )
    setDrag({
      from,
      to: from,
      by: 0,
      y: event.clientY + window.scrollY,
      tops: boxes.map((box) => box.top),
      heights: boxes.map((box) => box.height),
    })
  }
  const pull = (event: PointerEvent<HTMLElement>) => {
    if (!drag) return
    const by = event.clientY + window.scrollY - drag.y
    setDrag({
      ...drag,
      by,
      to: landing(drag.tops, drag.heights, drag.from, by),
    })
  }
  const drop = (keep: boolean) => {
    if (keep && drag && drag.to !== drag.from) onMove(drag.from, drag.to)
    setDrag(null)
  }
  /** The other rows make room. */
  const shift = (index: number) => {
    if (!drag || index === drag.from) return 0
    const height = drag.heights[drag.from] ?? 0
    if (index > drag.from && index <= drag.to) return -height
    if (index < drag.from && index >= drag.to) return height
    return 0
  }
  const step = (index: number, by: 1 | -1) => {
    const item = items[index]
    if (item === undefined) return
    pressed.current = { key: itemKey(item), step: by }
    say(
      t('sortable.moved', {
        name: name(item),
        place: index + by + 1,
        total: items.length,
      }),
    )
    onMove(index, index + by)
  }

  return (
    <>
      <ul
        ref={list}
        className="sortable grid grid-cols-[minmax(0,1fr)]"
        data-dragging={drag ? '' : undefined}
      >
        {items.map((item, index) => {
          const held = drag?.from === index
          const offset = held ? drag.by : shift(index)
          return (
            <li
              key={itemKey(item)}
              data-held={held ? '' : undefined}
              style={offset ? { translate: `0 ${offset}px` } : undefined}
              className="sortable-row flex min-h-15 items-center gap-1 py-3"
            >
              {items.length > 1 ? (
                <span
                  aria-hidden="true"
                  className="-ml-2.5 grid size-11 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing"
                  onPointerDown={(event) => grab(event, index)}
                  onPointerMove={pull}
                  onPointerUp={() => drop(true)}
                  onPointerCancel={() => drop(false)}
                >
                  <GripVertical className="size-6" />
                </span>
              ) : null}
              <div className="min-w-0 flex-1 break-words">{children(item)}</div>
              {items.length > 1
                ? ([-1, 1] as const).map((by) => (
                    <Button
                      key={by}
                      variant="ghost"
                      size="icon"
                      className="-mr-1 size-11"
                      aria-label={`${t(by < 0 ? 'sortable.up' : 'sortable.down')} · ${name(item)}`}
                      disabled={
                        disabled || index + by < 0 || index + by >= items.length
                      }
                      onClick={() => step(index, by)}
                    >
                      {by < 0 ? <ChevronUp /> : <ChevronDown />}
                    </Button>
                  ))
                : null}
            </li>
          )
        })}
      </ul>
      <p className="sr-only" role="status">
        {said}
      </p>
    </>
  )
}
