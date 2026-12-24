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
  title,
  rows = false,
  className,
  children,
  ...props
}: ComponentProps<'section'> & { title?: string; rows?: boolean }) {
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
    </section>
  )
}

interface RowProps {
  /** The section whose colour the glyph takes. */
  section?: string
  icon?: LucideIcon
  /** Instead of the icon, for example a poster. */
  media?: ReactNode
  title: ReactNode
  detail?: ReactNode
}

const ROW =
  'flex min-h-15 w-full items-center gap-4 py-3 text-left font-medium outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus'

function RowContent({ icon: Icon, media, title, detail }: RowProps) {
  return (
    <>
      {media ??
        (Icon ? (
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
      <ChevronRight aria-hidden="true" className="size-6 shrink-0" />
    </>
  )
}

/** A row of a block that opens something over the page. */
export function RowButton({
  section,
  icon,
  media,
  title,
  detail,
  className,
  ...props
}: RowProps & Omit<ComponentProps<'button'>, 'title'>) {
  return (
    <button
      type="button"
      data-section={section}
      className={cn(ROW, className)}
      {...props}
    >
      <RowContent icon={icon} media={media} title={title} detail={detail} />
    </button>
  )
}

/** A row of a block that leads to a page. */
export function RowLink({
  section,
  icon,
  media,
  title,
  detail,
  className,
  ...props
}: RowProps & Omit<LinkProps, 'title'>) {
  return (
    <Link data-section={section} className={cn(ROW, className)} {...props}>
      <RowContent icon={icon} media={media} title={title} detail={detail} />
    </Link>
  )
}
