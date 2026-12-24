import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Block } from '@/components/Block'

export interface PanelProps {
  /** The panel's title on a wide screen, where the bar names the whole profile. */
  heading: ReactNode
  /** The place in the top bar for the panel's save check. */
  bar: HTMLElement | null
}

/** Draws the panel's save check in the page's top bar. */
export function InBar({
  bar,
  children,
}: {
  bar: PanelProps['bar']
  children: ReactNode
}) {
  return bar ? createPortal(children, bar) : null
}

/** A value of the member that cannot be changed here. */
export function ReadOnly({
  label,
  value,
  note,
  heading,
}: {
  label: string
  value: string
  note?: string
  heading?: ReactNode
}) {
  return (
    <Block heading={heading}>
      <dl className="grid gap-0.5">
        <dt className="text-sm/5 text-muted-foreground">{label}</dt>
        <dd className="text-base/6 break-words text-muted-foreground">
          {value}
        </dd>
      </dl>
      {note ? <p className="text-sm/5 text-muted-foreground">{note}</p> : null}
    </Block>
  )
}
