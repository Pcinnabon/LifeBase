import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** The main button of the main task: a white one on the section's colour. */
export const HERO_BUTTON =
  'bg-card text-on-tone-container disabled:bg-card/60 disabled:text-on-tone-container disabled:aria-busy:bg-card/80 max-sm:w-full'

/**
 * The main task of the day, joined to the top bar. The page gives it the section's
 * colour (`Page`: `hero` and `section`).
 */
export function HomeHero({
  icon: Icon,
  category,
  title,
  detail,
  media,
  more,
  moreOnWide = false,
  children,
}: {
  icon: LucideIcon
  category: string
  title: string
  detail?: string
  /** A poster: the texts stand beside it. */
  media?: ReactNode
  /** A small button at the end of the first line, on a phone only. */
  more?: ReactNode
  /** It stands there on a computer too. */
  moreOnWide?: boolean
  /** Buttons, the main one first. */
  children: ReactNode
}) {
  return (
    <div className="px-5 pb-6 md:px-8 md:pt-5 md:pb-8">
      <div className="flex items-center gap-4">
        {media}
        <div className="min-w-0 flex-1">
          <div className="flex min-h-7 items-center gap-2.5 text-sm font-semibold">
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 break-words">{category}</span>
            {more ? (
              <span className={cn('-mr-3', !moreOnWide && 'md:hidden')}>
                {more}
              </span>
            ) : null}
          </div>
          <h2
            className={cn(
              'line-clamp-5 font-heading font-bold break-words',
              media
                ? 'mt-1.5 text-lg/6'
                : 'mt-3.5 text-[1.375rem]/7 md:text-[1.625rem]/8',
            )}
          >
            {title}
          </h2>
          {detail ? (
            <p className="mt-1.5 text-sm/5 break-words">{detail}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2.5">{children}</div>
    </div>
  )
}
