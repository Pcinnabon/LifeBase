/** The circle goes half as far as the finger: a pull is felt, not flung. */
const RESISTANCE = 0.5
/** Pulled out this far, in pixels, it refreshes when let go. */
const READY = 60
const FARTHEST = 88
/** So far a finger may move before its direction decides what the touch is. */
const SLOP = 6
/** Shown at least this long: a quick answer would only make it flicker. */
const SHOWN_TIME = 500
/** The way back and out (`.pull-circle` in frame.css). */
const LEAVE_TIME = 250

/** Whether the finger is on something that moves by itself: scrolled down, dragged, or a
 * message that is pushed away. */
function isTaken(from: EventTarget | null, page: HTMLElement): boolean {
  let element = from instanceof Element ? from : null
  while (element && page.contains(element)) {
    if (element.scrollTop > 0) return true
    if (getComputedStyle(element).touchAction === 'none') return true
    element = element.parentElement
  }
  return false
}

/**
 * Pulling a page down from its top refreshes it. The page stays where it is: a circle
 * comes out from under the top bar and turns while `refresh` runs. A ref of the circle;
 * it listens to the touches of the whole portal (`[data-app]`), and not to those of
 * windows, which are drawn outside it.
 *
 * The browser's own gesture loads the whole website again. It is off while this one is
 * there, and with it the page has nowhere to scroll: the listeners can stay passive and
 * never slow scrolling down.
 */
export function pullToRefresh(
  circle: HTMLElement,
  refresh: () => Promise<unknown>,
) {
  const page = circle.closest<HTMLElement>('[data-app]')
  if (!page) return undefined
  const root = document.documentElement
  let start: { x: number; y: number } | null = null
  /** Where the pull began; null until the direction is known. */
  let origin: number | null = null
  let pulled = 0
  let isBusy = false
  let leaving: ReturnType<typeof setTimeout> | undefined

  const show = (state: 'pulled' | 'busy' | 'back' | 'done') => {
    circle.dataset.state = state
  }
  const leave = (state: 'back' | 'done') => {
    show(state)
    leaving = setTimeout(() => {
      delete circle.dataset.state
      circle.removeAttribute('style')
    }, LEAVE_TIME)
  }
  const forget = () => {
    start = null
    origin = null
  }

  function onStart(event: TouchEvent) {
    if (origin !== null) leave('back')
    forget()
    if (isBusy || event.touches.length !== 1 || window.scrollY > 0) return
    if (isTaken(event.target, page!)) return
    const [{ clientX: x, clientY: y }] = event.touches
    start = { x, y }
  }

  function onMove(event: TouchEvent) {
    if (!start) return
    const [{ clientX: x, clientY: y }] = event.touches
    if (origin === null) {
      const right = Math.abs(x - start.x)
      const down = y - start.y
      if (Math.hypot(right, down) < SLOP) return
      // Sideways, up, or a text being selected: not ours.
      if (down <= right || getSelection()?.toString()) return forget()
      origin = y
      clearTimeout(leaving)
      const bar = page!.querySelector('.page-bar')
      circle.style.top = `${bar?.getBoundingClientRect().bottom ?? 0}px`
    }
    if (window.scrollY > 0) {
      leave('back')
      return forget()
    }
    pulled = Math.min(FARTHEST, Math.max(0, y - origin) * RESISTANCE)
    circle.style.setProperty('--pull', `${pulled}px`)
    circle.style.setProperty('--turn', `${pulled / READY}turn`)
    circle.toggleAttribute('data-ready', pulled >= READY)
    show('pulled')
  }

  function onEnd() {
    if (origin === null) return forget()
    forget()
    if (pulled < READY) return leave('back')
    isBusy = true
    show('busy')
    void Promise.all([
      refresh(),
      new Promise((resolve) => setTimeout(resolve, SHOWN_TIME)),
    ]).finally(() => {
      isBusy = false
      circle.removeAttribute('data-ready')
      leave('done')
    })
  }

  function onCancel() {
    if (origin !== null) leave('back')
    forget()
  }

  root.style.overscrollBehaviorY = 'none'
  page.addEventListener('touchstart', onStart, { passive: true })
  page.addEventListener('touchmove', onMove, { passive: true })
  page.addEventListener('touchend', onEnd)
  page.addEventListener('touchcancel', onCancel)
  return () => {
    clearTimeout(leaving)
    root.style.removeProperty('overscroll-behavior-y')
    page.removeEventListener('touchstart', onStart)
    page.removeEventListener('touchmove', onMove)
    page.removeEventListener('touchend', onEnd)
    page.removeEventListener('touchcancel', onCancel)
  }
}
