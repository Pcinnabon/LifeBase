import { useEffect, type ReactNode } from 'react'
import { syncStatusBar } from '@/layout/statusBar'

/**
 * A page that a drawing fills: nothing here yet, all done, a page that did not load. The
 * whole page takes one colour with it (frame.css: `data-summary`).
 */
export function Summary({
  art,
  caption,
  title,
  text,
  alert = false,
  children,
}: {
  art: ReactNode
  /** Over the title: the day, or what has ended. */
  caption?: string
  title: string
  text?: ReactNode
  /** Says at once that something went wrong. */
  alert?: boolean
  /** Buttons. */
  children?: ReactNode
}) {
  useEffect(() => {
    syncStatusBar()
    // The next page is on the screen by then.
    return () => void setTimeout(syncStatusBar)
  }, [])
  return (
    <section
      data-summary=""
      role={alert ? 'alert' : undefined}
      className="grid grid-cols-[minmax(0,1fr)] justify-items-center gap-2 px-4 pt-6 pb-3 text-center"
    >
      <div className="mb-3 w-66 max-w-full lg:w-72">{art}</div>
      {caption ? (
        <p className="font-semibold text-on-tone-container">{caption}</p>
      ) : null}
      <h2 className="font-heading text-[1.625rem]/8 font-bold">{title}</h2>
      {text ? (
        <p className="max-w-[36ch] text-base/[1.4375rem] text-muted-foreground">
          {text}
        </p>
      ) : null}
      {children ? (
        <div className="mt-5 grid w-full max-w-80 gap-2">{children}</div>
      ) : null}
    </section>
  )
}
