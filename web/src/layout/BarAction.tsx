import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Link } from 'react-router'

type Target =
  | { to: string; state?: unknown; onSelect?: undefined }
  | { to?: undefined; state?: undefined; onSelect: () => void }

/** A button with a word in the top bar of a wide screen; a phone has an icon or a
 * floating button instead. The `main` one is filled. */
export function BarAction({
  icon: Icon,
  label,
  main = false,
  count = 0,
  to,
  state,
  onSelect,
}: {
  icon: LucideIcon
  label: string
  main?: boolean
  /** How many of something are in use, after the word. */
  count?: number
} & Target) {
  const look = {
    className: 'page-bar-action',
    'data-main': main ? '' : undefined,
  }
  const content = (
    <>
      <Icon aria-hidden="true" className="size-5" />
      {label}
      {count > 0 ? <b>{count}</b> : null}
    </>
  )
  return to === undefined ? (
    <button type="button" {...look} onClick={onSelect}>
      {content}
    </button>
  ) : (
    <Link to={to} state={state} {...look}>
      {content}
    </Link>
  )
}

/** The main action of a page on a phone: a button over the lower right corner. */
export function FloatingAction({
  icon: Icon,
  label,
  ...props
}: { icon: LucideIcon; label: string } & Omit<
  ComponentProps<typeof Link>,
  'children' | 'className'
>) {
  return (
    <Link className="floating-action" {...props}>
      <Icon aria-hidden="true" className="size-5.5" />
      {label}
    </Link>
  )
}
