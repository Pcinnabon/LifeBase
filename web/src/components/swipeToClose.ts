/** A sheet let go below this part of its height closes. */
const CLOSE_SHARE = 0.3
/** A quick pull, in pixels per millisecond, closes it earlier. */
const FLICK_SPEED = 0.5
const FLICK_DISTANCE = 24
/** The speed is that of the last moments: one step alone is too uneven to tell. */
const SPEED_MS = 100
/** So far a finger may move before its direction decides what the touch is. */
const SLOP = 3

const HANDLE = '[data-slot="sheet-handle"]'
/** Numbers that turn under the finger (Wheel.tsx): a pull down there turns them. */
const WHEEL = '[data-slot="wheel"]'

/** Whether something under the finger is scrolled down: pulling scrolls it back first. */
function isScrolled(from: EventTarget | null, sheet: HTMLElement): boolean {
  let element = from instanceof Element ? from : null
  while (element && sheet.contains(element)) {
    if (element.scrollTop > 0) return true
    element = element.parentElement
  }
  return false
}

/**
 * Lets a sheet follow the finger down and close when it is let go low enough or thrown
 * down. A ref of the sheet that holds the handle: closing presses the handle, so it goes
 * the same way as every other close and may be refused, then the sheet comes back.
 *
 * Touch events rather than pointer events: the browser takes a pointer away as soon as it
 * starts to scroll, while a touch can be kept from scrolling, but only by a listener that
 * is not passive, which React does not offer.
 */
export function swipeToClose(sheet: HTMLElement | null) {
  if (!sheet) return undefined
  /** Where the finger came down; null while no touch can become a pull. */
  let start: { x: number; y: number; onHandle: boolean } | null = null
  /** Where the pull began; null until the direction is known. */
  let origin: number | null = null
  /** Where the finger was in the last moments. */
  let trail: { y: number; time: number }[] = []

  const overlay = () => {
    const before = sheet.previousElementSibling
    return before instanceof HTMLElement &&
      before.dataset.slot === 'dialog-overlay'
      ? before
      : null
  }
  /** Back in its place; the transition of the sheet's own classes brings it there. */
  const comeBack = () => {
    for (const element of [sheet, overlay()]) {
      element?.style.removeProperty('transition')
      element?.style.removeProperty('translate')
      element?.style.removeProperty('opacity')
    }
  }
  const forget = () => {
    start = null
    origin = null
  }

  function onStart(event: TouchEvent) {
    if (origin !== null) comeBack()
    forget()
    if (event.touches.length !== 1) return
    const [{ clientX: x, clientY: y }] = event.touches
    const from = event.target instanceof Element ? event.target : null
    const onHandle = from?.closest(HANDLE) != null
    if (from?.closest(WHEEL)) return
    if (!onHandle && isScrolled(from, sheet!)) return
    start = { x, y, onHandle }
  }

  function onMove(event: TouchEvent) {
    if (!start) return
    const [{ clientX: x, clientY: y }] = event.touches
    if (origin === null) {
      const right = Math.abs(x - start.x)
      const down = y - start.y
      if (Math.hypot(right, down) < SLOP) return
      // Sideways, up, or a text being selected: not ours.
      const selecting = !start.onHandle && !!getSelection()?.toString()
      if (down <= right || selecting || !event.cancelable) return forget()
      origin = y
      trail = []
      sheet!.style.transition = 'none'
    }
    if (event.cancelable) event.preventDefault()
    trail = trail.filter(({ time }) => event.timeStamp - time < SPEED_MS)
    trail.push({ y, time: event.timeStamp })
    const pulled = Math.max(0, y - origin)
    sheet!.style.translate = `0px ${pulled}px`
    const shade = overlay()
    if (shade) {
      shade.style.transition = 'none'
      shade.style.opacity = String(1 - pulled / (sheet!.offsetHeight || 1))
    }
  }

  function onEnd(event: TouchEvent) {
    if (origin === null) return forget()
    const [first] = trail
    const last = trail.at(-1) ?? first
    const pulled = last.y - origin
    // A finger that rested before it was lifted has a long last moment, so no speed.
    const speed = (last.y - first.y) / Math.max(1, event.timeStamp - first.time)
    const thrown = speed > FLICK_SPEED && pulled > FLICK_DISTANCE
    // Thrown back up, it stays, however low it was.
    const low =
      speed > -FLICK_SPEED && pulled >= sheet!.offsetHeight * CLOSE_SHARE
    forget()
    if (!thrown && !low) return comeBack()
    // It leaves from where the finger let it go.
    sheet!.querySelector<HTMLElement>(HANDLE)?.click()
    requestAnimationFrame(() => {
      if (sheet!.dataset.state === 'open') comeBack()
    })
  }

  function onCancel() {
    if (origin !== null) comeBack()
    forget()
  }

  sheet.addEventListener('touchstart', onStart, { passive: true })
  sheet.addEventListener('touchmove', onMove, { passive: false })
  sheet.addEventListener('touchend', onEnd)
  sheet.addEventListener('touchcancel', onCancel)
  return () => {
    sheet.removeEventListener('touchstart', onStart)
    sheet.removeEventListener('touchmove', onMove)
    sheet.removeEventListener('touchend', onEnd)
    sheet.removeEventListener('touchcancel', onCancel)
  }
}
