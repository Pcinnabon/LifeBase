import type { LucideIcon } from 'lucide-react'
import { ChevronRight } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/utils'

/**
 * A white block of a page: from edge to edge on a phone. `rows` are parted by hairlines
 * and bring their own padding.
 */
export function Block({
  heading,
  title,
  rows = false,
  actions,
  className,
  children,
  ...props
}: ComponentProps<'section'> & {
  /** The title of the page or panel, above the block's own. */
  heading?: ReactNode
  title?: string
  rows?: boolean
  /** Buttons under the rows or the text: one under another on a phone, side by side on a
   * computer. */
  actions?: ReactNode
}) {
  return (
    <section
      data-slot="block"
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] rounded-xl bg-card px-4 text-card-foreground md:px-7',
        rows ? 'py-2' : 'gap-3.5 py-5',
        className,
      )}
      {...props}
    >
      {heading}
      {title ? (
        <h2 className={cn('text-base/5 font-bold', rows && 'pt-3 pb-1')}>
          {title}
        </h2>
      ) : null}
      {rows ? (
        <div className="grid grid-cols-[minmax(0,1fr)] divide-y divide-(--outline-variant)">
          {children}
        </div>
      ) : (
        children
      )}
      {actions ? (
        <div
          className={cn(
            'grid gap-2 empty:hidden lg:flex lg:flex-wrap',
            rows && 'pt-2 pb-3',
          )}
        >
          {actions}
        </div>
      ) : null}
    </section>
  )
}

interface RowProps {
  /** The section whose colour the glyph takes. */
  section?: string
  icon?: LucideIcon
  /** A small glyph without a coloured square, for a menu. */
  plain?: boolean
  /** Instead of the icon, for example a poster. */
  media?: ReactNode
  title: ReactNode
  detail?: ReactNode
  /** The current value, at the end of the row. */
  value?: ReactNode
  /** Instead of the arrow; null for none. */
  end?: LucideIcon | null
}

const ROW =
  'flex min-h-15 w-full items-center gap-4 py-3 text-left font-medium outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus'

function RowContent({
  icon: Icon,
  plain,
  media,
  title,
  detail,
  value,
  end: End = ChevronRight,
}: RowProps) {
  return (
    <>
      {media ??
        (Icon && plain ? (
          <Icon aria-hidden="true" className="-mr-1 size-5 shrink-0" />
        ) : Icon ? (
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-tone-container text-on-tone-container">
            <Icon aria-hidden="true" className="size-6" />
          </span>
        ) : null)}
      <span className="min-w-0 flex-1 text-base/5.5 break-words">
        {title}
        {detail ? (
          <small className="mt-0.75 block text-sm/5 font-normal text-muted-foreground">
            {detail}
          </small>
        ) : null}
      </span>
      {value ? (
        <span className="shrink-0 text-sm font-normal text-muted-foreground tabular-nums">
          {value}
        </span>
      ) : null}
      {End ? (
        <End
          aria-hidden="true"
          className={cn('shrink-0', plain ? 'size-5' : 'size-6')}
        />
      ) : null}
    </>
  )
}

/** A row of a block that only shows something. */
export function Row({
  section,
  className,
  ...content
}: RowProps & { className?: string }) {
  return (
    <div data-section={section} className={cn(ROW, className)}>
      <RowContent end={null} {...content} />
    </div>
  )
}

/** A row of a block that opens something over the page. */
export function RowButton({
  section,
  icon,
  plain,
  media,
  title,
  detail,
  value,
  end,
  className,
  ...props
}: RowProps & Omit<ComponentProps<'button'>, 'title' | 'value'>) {
  return (
    <button
      type="button"
      data-section={section}
      className={cn(ROW, className)}
      {...props}
    >
      <RowContent {...{ icon, plain, media, title, detail, value, end }} />
    </button>
  )
}

/** A row of a block that leads to a page. */
export function RowLink({
  section,
  icon,
  plain,
  media,
  title,
  detail,
  value,
  end,
  className,
  ...props
}: RowProps & Omit<LinkProps, 'title' | 'media'>) {
  return (
    <Link data-section={section} className={cn(ROW, className)} {...props}>
      <RowContent {...{ icon, plain, media, title, detail, value, end }} />
    </Link>
  )
}
