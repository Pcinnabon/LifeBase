import type { ReactNode } from 'react'

/** A numbered step of an instruction, with its buttons. Goes into an `ol`. */
export function Step({
  number,
  title,
  text,
  children,
}: {
  number: number
  title: string
  text?: string
  children?: ReactNode
}) {
  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-4">
      <span
        aria-hidden="true"
        className="grid size-8 place-items-center rounded-md bg-tone-container font-heading text-[0.9375rem]/none font-bold text-on-tone-container"
      >
        {number}
      </span>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
        <h2 className="text-[1.0625rem]/8 font-bold">{title}</h2>
        {text ? <p className="text-muted-foreground">{text}</p> : null}
        {children ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 pt-1 md:flex md:flex-wrap">
            {children}
          </div>
        ) : null}
      </div>
    </li>
  )
}
