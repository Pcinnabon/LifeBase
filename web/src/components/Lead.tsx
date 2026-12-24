import type { ReactNode } from 'react'

/** What a working page is about, in large type: the workout of today, how far a program
 * has gone. It stands in a block. Rare moments have a drawing instead (Summary). */
export function Lead({
  title,
  caption,
  children,
}: {
  title: string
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
      <h2 className="font-heading text-[2.125rem]/[1.15] font-bold wrap-anywhere lg:text-[2.75rem]/[1.15]">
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
