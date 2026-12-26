import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useCurrentUser } from '@/auth/session'
import { Tone } from '@/components/Tone'
import { cn } from '@/lib/utils'
import { UserAvatar } from '@/profile/UserAvatar'
import { NetworkStrip } from './NetworkStrip'
import {
  PageBar,
  type PageBarContent,
  type PageExit,
  type PageTone,
} from './PageBar'

/** The member's picture at the right end of the bar: the way to the profile. */
function ProfileLink() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  return (
    <Link
      to="/profile"
      aria-label={t('nav.profile')}
      className="grid size-12 shrink-0 place-items-center rounded-full"
    >
      <UserAvatar user={user} />
    </Link>
  )
}

/** Whether the main task has scrolled away under the bar. */
function useScrolledAway(active: boolean) {
  const hero = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)
  useEffect(() => {
    if (!active) return undefined
    const check = () => {
      const node = hero.current
      setAway(!!node && window.scrollY > node.offsetHeight - 8)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [active])
  return { hero, away: active && away }
}

interface PageContent extends Omit<PageBarContent, 'plain' | 'strip'> {
  /** Shows the member's picture, the way to the profile. */
  profile?: boolean
  /** The main task of the day: joined to the bar and coloured by `section`. */
  hero?: ReactNode
  /** What being offline means on this page. */
  offline?: string
  /** Between the bar's row and its edge, before the offline strip. */
  strip?: ReactNode
  /** Classes of `<main>`; without them the page is one column of 620 px. */
  className?: string
  children: ReactNode
}

type PageProps = PageContent & PageExit

/**
 * A page of the portal: the top bar and the content under it. `section` colours the bar
 * and everything inside; with a `hero` only the bar and the hero are coloured, and the
 * bar turns white once the hero has scrolled away.
 */
export function Page({
  profile = false,
  hero,
  offline,
  section,
  strip,
  tools,
  className,
  children,
  ...bar
}: PageProps) {
  const { hero: ref, away } = useScrolledAway(!!hero)
  const inside: PageTone | undefined = hero ? undefined : section
  return (
    <>
      <Tone section={section}>
        <PageBar
          {...bar}
          section={section}
          plain={!section || away}
          tools={
            <>
              {tools}
              {profile ? <ProfileLink /> : null}
            </>
          }
          strip={
            <>
              {strip}
              <NetworkStrip detail={offline} />
            </>
          }
        />
        {hero ? (
          <div ref={ref} data-section={section} data-hero="">
            {hero}
          </div>
        ) : null}
      </Tone>
      <Tone section={inside}>
        <main
          data-section={inside}
          className={cn(
            'mx-auto grid w-full max-w-155 flex-1 content-start gap-3 pt-3 pb-8 md:pt-7 md:pb-12',
            className,
          )}
        >
          {children}
        </main>
      </Tone>
    </>
  )
}
