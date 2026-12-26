import { Check, CircleAlert } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { swipeAway } from './swipeAway'
import { hideToast, useToastMessage, type ToastMessage } from './toastStore'

/** How long a message stays, and one that offers an action (more to read and reach). */
export const TOAST_TIME = 3500
export const TOAST_ACTION_TIME = 6000
/** The way out in frame.css. */
const LEAVE_TIME = 250

function Toast({ message }: { message: ToastMessage }) {
  const [leaving, setLeaving] = useState(false)
  const held = useRef(false)
  const { id, action } = message
  const Glyph = message.failed ? CircleAlert : (message.icon ?? Check)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const leave = () => {
      // It waits while the pointer or the focus is on it.
      if (held.current) {
        timer = setTimeout(leave, 1000)
        return
      }
      setLeaving(true)
      timer = setTimeout(() => hideToast(id), LEAVE_TIME)
    }
    timer = setTimeout(leave, action ? TOAST_ACTION_TIME : TOAST_TIME)
    return () => clearTimeout(timer)
  }, [id, action])
  const pushable = useCallback(
    (element: HTMLDivElement | null) =>
      element ? swipeAway(element, () => hideToast(id)) : undefined,
    [id],
  )
  const hold = () => {
    held.current = true
  }
  const release = () => {
    held.current = false
  }
  return (
    <div
      ref={pushable}
      className="toast"
      role={message.failed ? 'alert' : undefined}
      data-section={message.section}
      data-leaving={leaving ? '' : undefined}
      onPointerEnter={hold}
      onPointerLeave={release}
      onFocus={hold}
      onBlur={release}
    >
      <span className="toast-glyph">
        <Glyph aria-hidden="true" className="size-5.5" />
      </span>
      <p className="min-w-0 flex-1">{message.text}</p>
      {action ? (
        <button
          type="button"
          onClick={() => {
            hideToast(id)
            action.onSelect()
          }}
        >
          {action.label}
        </button>
      ) : null}
    </div>
  )
}

/** Where short messages appear (showToast): once, in the frame of the portal. The live
 * region is always there, so a screen reader reads a message when it comes. */
export function Toaster() {
  const message = useToastMessage()
  return (
    <div aria-live="polite" data-slot="toaster">
      {message ? <Toast key={message.id} message={message} /> : null}
    </div>
  )
}
