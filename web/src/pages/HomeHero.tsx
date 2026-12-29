import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCurrentUser } from '@/auth/session'
import { useTone } from '@/components/useTone'
import { cn } from '@/lib/utils'
import { SECTIONS, type Section } from '@/sections'

/** The main button of the main task: a white one on the section's colour. */
export const HERO_BUTTON =
  'bg-card text-on-tone-container disabled:bg-card/60 disabled:text-on-tone-container disabled:aria-busy:bg-card/80 max-sm:w-full'

/** The first line, which leads to the section the task belongs to. */
function SectionLine({
  section: { id, path, title },
  category,
  children,
}: {
  section: Section
  category: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  const { enabled_sections: enabled } = useCurrentUser()
  // An invitation comes also to a member who has the section off.
  if (!enabled.includes(id)) return children
  const name = t(title)
  return (
    <Link
      to={path}
      // The line is as low as its text; the area of a tap is not.
      className="group/section relative -mx-2 flex min-w-0 items-center gap-2.5 rounded-md px-2 py-1 outline-none after:absolute after:inset-x-0 after:-inset-y-2 focus-visible:outline-2 focus-visible:outline-current"
    >
      {children}
      {category === name ? null : <span className="sr-only">{name}</span>}
      <ChevronRight
        aria-hidden="true"
        className="-ml-1.5 size-4 shrink-0 transition-transform duration-(--duration-press) group-hover/section:translate-x-0.5"
      />
    </Link>
  )
}

/**
 * The main task of the day, joined to the top bar. The page gives it the section's
 * colour (`Page`: `hero` and `section`); the line over the title opens that section.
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
  const tone = useTone()
  const section = SECTIONS.find(({ id }) => id === tone)
  const line = (
    <>
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span className="min-w-0 break-words">{category}</span>
    </>
  )
  return (
    <div className="px-5 pb-6 md:px-8 md:pt-5 md:pb-8">
      <div className="flex items-center gap-4">
        {media}
        <div className="min-w-0 flex-1">
          <div className="flex min-h-7 items-center gap-2.5 text-sm font-semibold">
            {section ? (
              <SectionLine section={section} category={category}>
                {line}
              </SectionLine>
            ) : (
              line
            )}
            {more ? (
              <span className={cn('-mr-3 ml-auto', !moreOnWide && 'md:hidden')}>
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
