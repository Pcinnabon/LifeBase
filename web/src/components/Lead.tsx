import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** What a working page is about, in large type: the workout of today, how far a program
 * has gone. It stands in a block. Rare moments have a drawing instead (Summary). */
export function Lead({
  title,
  caption,
  long = false,
  children,
}: {
  title: string
  /** A question or another whole sentence: a smaller type. */
  long?: boolean
  /** Over the title, in the colour of the section. */
  caption?: ReactNode
  /** Under the title. */
  children?: ReactNode
}) {
  return (
    <section data-slot="lead" className="grid gap-2">
      {caption ? (
        <p className="font-semibold text-on-tone-container">{caption}</p>
      ) : null}
      <h2
        className={cn(
          'font-heading font-bold wrap-anywhere',
          long
            ? 'text-2xl/[1.25]'
            : 'text-[2.125rem]/[1.15] lg:text-[2.75rem]/[1.15]',
        )}
      >
        {title}
      </h2>
      {children ? (
        <p className="text-base/[1.4375rem] text-muted-foreground">
          {children}
        </p>
      ) : null}
    </section>
  )
}
