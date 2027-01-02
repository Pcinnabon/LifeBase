import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
} from 'react'

/** Rows above the chosen one, and as many below it. */
const AROUND = 2
/** How long the second digit of a number is waited for. */
const DIGIT_MS = 1500

/** The height of a row: the wheel is as high as its numbers and the empty rows around. */
const rowOf = (wheel: HTMLElement, count: number) =>
  wheel.scrollHeight / (count + 2 * AROUND)

/**
 * Numbers from 00 that turn under the finger: the one in the middle is chosen. A tap on
 * another number, the arrow keys and typed digits choose as well. It is five rows of 3rem
 * high; the band behind the middle row belongs to the window around it (TimeField.tsx).
 */
export function Wheel({
  ref,
  label,
  count,
  value,
  onChange,
  onTyped,
  onEnter,
}: {
  ref: RefObject<HTMLDivElement | null>
  label: string
  /** How many numbers there are: the last one is `count - 1`. */
  count: number
  value: number
  onChange: (value: number) => void
  /** A whole number was typed: the next field may take over. */
  onTyped?: () => void
  onEnter: () => void
}) {
  const id = useId()
  /** Where a turn of our own ends: the numbers it passes are not chosen. */
  const goal = useRef<number | null>(null)
  const typed = useRef<{ digit: number; at: number } | null>(null)
  /** What a touchpad has moved short of a row. */
  const rest = useRef(0)

  const clamp = (number: number) => Math.min(count - 1, Math.max(0, number))

  // Only the first place: later the wheel and the value follow each other.
  const first = useRef(value)
  useLayoutEffect(() => {
    const wheel = ref.current
    if (wheel) wheel.scrollTop = first.current * rowOf(wheel, count)
  }, [ref, count])

  function turnTo(number: number) {
    const to = clamp(number)
    const wheel = ref.current
    if (wheel) {
      const top = to * rowOf(wheel, count)
      goal.current = Math.abs(wheel.scrollTop - top) < 1 ? null : top
      wheel.scrollTo({
        top,
        behavior: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
          .matches
          ? 'auto'
          : 'smooth',
      })
    }
    if (to !== value) onChange(to)
  }

  const onMouseWheel = useEffectEvent(
    (wheel: HTMLElement, event: WheelEvent) => {
      if (event.ctrlKey) return
      event.preventDefault()
      const row = rowOf(wheel, count)
      const isNotch =
        event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
        Math.abs(event.deltaY) >= row
      if (isNotch) {
        rest.current = 0
        turnTo(value + Math.sign(event.deltaY))
        return
      }
      rest.current += event.deltaY
      const rows = Math.trunc(rest.current / row)
      if (rows === 0) return
      rest.current -= rows * row
      turnTo(value + rows)
    },
  )
  // A notch of a mouse is one number: left to the browser it would jump over some. Not a
  // prop, because React does not let a listener of `wheel` keep the page from scrolling.
  useEffect(() => {
    const wheel = ref.current
    if (!wheel) return undefined
    const listener = (event: WheelEvent) => onMouseWheel(wheel, event)
    wheel.addEventListener('wheel', listener, { passive: false })
    return () => wheel.removeEventListener('wheel', listener)
  }, [ref])

  function onScroll(wheel: HTMLElement) {
    if (goal.current !== null) {
      if (Math.abs(wheel.scrollTop - goal.current) < 1) goal.current = null
      return
    }
    const at = clamp(Math.round(wheel.scrollTop / rowOf(wheel, count)))
    if (at !== value) onChange(at)
  }

  function type(digit: number, now: number) {
    const before = typed.current
    const both = before ? before.digit * 10 + digit : count
    if (before && now - before.at < DIGIT_MS && both < count) {
      typed.current = null
      turnTo(both)
      onTyped?.()
      return
    }
    turnTo(digit)
    // After a 3 no hour can follow: the number is whole already.
    const isWhole = digit * 10 >= count
    typed.current = isWhole ? null : { digit, at: now }
    if (isWhole) onTyped?.()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const places: Partial<Record<string, number>> = {
      ArrowUp: value - 1,
      ArrowDown: value + 1,
      PageUp: value - 5,
      PageDown: value + 5,
      Home: 0,
      End: count - 1,
    }
    const place = places[event.key]
    if (place !== undefined) {
      typed.current = null
      turnTo(place)
    } else if (/^\d$/.test(event.key)) {
      type(Number(event.key), event.timeStamp)
    } else if (event.key === 'Enter') {
      onEnter()
    } else {
      return
    }
    event.preventDefault()
  }

  /** The member turns it by hand from here on. */
  const letGo = () => {
    goal.current = null
  }

  return (
    <div
      ref={ref}
      role="listbox"
      tabIndex={0}
      data-slot="wheel"
      aria-label={label}
      aria-activedescendant={`${id}-${value}`}
      onKeyDown={onKeyDown}
      onScroll={({ currentTarget }) => onScroll(currentTarget)}
      onPointerDown={letGo}
      onTouchStart={letGo}
      className="h-60 snap-y snap-mandatory scrollbar-none overflow-y-auto overscroll-contain rounded-md mask-[linear-gradient(rgb(0_0_0/.18),rgb(0_0_0/.74)_40%,black_40%_60%,rgb(0_0_0/.74)_60%,rgb(0_0_0/.18))] py-24 text-center font-semibold tabular-nums outline-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&::-webkit-scrollbar]:hidden"
    >
      {Array.from({ length: count }, (_, number) => (
        <div
          key={number}
          id={`${id}-${number}`}
          role="option"
          aria-selected={number === value}
          onClick={() => turnTo(number)}
          className="h-12 cursor-pointer snap-center text-[1.375rem]/12 aria-selected:text-3xl/12 aria-selected:font-bold"
        >
          {String(number).padStart(2, '0')}
        </div>
      ))}
    </div>
  )
}
