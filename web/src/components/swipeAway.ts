/** Let go further than this, in pixels, a message leaves. */
const AWAY_DISTANCE = 48
/** A quick push, in pixels per millisecond, sends it away earlier. */
const FLICK_SPEED = 0.4
const FLICK_DISTANCE = 12
/** So far a finger may move before its direction decides where the message goes. */
const SLOP = 6
/** The way out: as long as that of a message that leaves by itself (frame.css). */
const LEAVE_TIME = 250

/**
 * Lets a short message be pushed away: sideways, or back to the edge it came from (down
 * on a phone, up on a wider screen, where `--away` is negative). A ref of the message;
 * `touch-action: none` in frame.css keeps the page from scrolling under the finger.
 */
export function swipeAway(message: HTMLElement, onAway: () => void) {
  let start: { x: number; y: number; time: number } | null = null
  let axis: 'x' | 'y' | null = null
  let moved = 0
  let leaving: ReturnType<typeof setTimeout> | undefined

  const home = () =>
    parseFloat(getComputedStyle(message).getPropertyValue('--away')) < 0
      ? -1
      : 1
  function place(by: number) {
    moved = by
    message.style.translate = axis === 'x' ? `${by}px 0px` : `0px ${by}px`
    message.style.opacity = String(Math.max(0.3, 1 - Math.abs(by) / 300))
  }
  function onDown(event: PointerEvent) {
    if (leaving || !event.isPrimary || event.button !== 0) return
    start = { x: event.clientX, y: event.clientY, time: event.timeStamp }
    axis = null
    moved = 0
  }
  function onMove(event: PointerEvent) {
    if (!start || !event.isPrimary) return
    const [right, down] = [event.clientX - start.x, event.clientY - start.y]
    if (!axis) {
      if (Math.hypot(right, down) < SLOP) return
      axis = Math.abs(right) > Math.abs(down) ? 'x' : 'y'
      // From now on the finger is ours, also beyond the message and over its button.
      message.setPointerCapture?.(event.pointerId)
      message.style.transition = 'none'
    }
    // Against its edge it only gives a little.
    const away = down * home()
    place(axis === 'x' ? right : (away > 0 ? away : away / 6) * home())
  }
  function onUp(event: PointerEvent) {
    if (!start) return
    const speed = Math.abs(moved) / Math.max(1, event.timeStamp - start.time)
    const towards = axis === 'x' || moved * home() > 0
    const far =
      Math.abs(moved) > AWAY_DISTANCE ||
      (speed > FLICK_SPEED && Math.abs(moved) > FLICK_DISTANCE)
    start = null
    if (!axis) return
    message.style.removeProperty('transition')
    if (event.type === 'pointerup' && towards && far) {
      message.dataset.pushed = ''
      const side = Math.sign(moved)
      place(side * (axis === 'x' ? message.offsetWidth + 32 : 96))
      message.style.opacity = '0'
      leaving = setTimeout(onAway, LEAVE_TIME)
      return
    }
    message.dataset.pushed = ''
    message.style.removeProperty('translate')
    message.style.removeProperty('opacity')
  }
  /** A push that began on the button is not a tap on it. */
  function onClick(event: MouseEvent) {
    if (Math.abs(moved) <= SLOP) return
    event.preventDefault()
    event.stopPropagation()
  }
  message.addEventListener('pointerdown', onDown)
  message.addEventListener('pointermove', onMove)
  message.addEventListener('pointerup', onUp)
  message.addEventListener('pointercancel', onUp)
  message.addEventListener('click', onClick, true)
  return () => {
    clearTimeout(leaving)
    message.removeEventListener('pointerdown', onDown)
    message.removeEventListener('pointermove', onMove)
    message.removeEventListener('pointerup', onUp)
    message.removeEventListener('pointercancel', onUp)
    message.removeEventListener('click', onClick, true)
  }
}
