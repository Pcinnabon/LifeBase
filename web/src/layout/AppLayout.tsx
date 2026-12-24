import { useListWatchlists } from '@/api/generated'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useCurrentUser } from '@/auth/session'
import { Logo } from '@/components/Logo'
import { Tone } from '@/components/Tone'
import { OfflineNotice } from '@/pwa/OfflineNotice'
import { OutboxStatus } from '@/workouts/OutboxStatus'
import { TimeZonePrompt } from '@/timezone/TimeZonePrompt'
import { SECTIONS } from '@/sections'
import { navItems, type NavItem } from './navigation'
import { Toolbar } from './Toolbar'

function MenuLink({
  item,
  mobile = false,
}: {
  item: NavItem
  mobile?: boolean
}) {
  const { t } = useTranslation()
  const Icon = item.icon
  const section = SECTIONS.find((s) => s.path === item.path)
  const label = t(section?.id === 'watchlist' ? 'nav.movies' : item.labelKey)
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      aria-label={label}
      className={
        mobile
          ? 'relative flex min-h-12 flex-1 items-center justify-center aria-[current]:text-on-primary-container'
          : 'flex min-h-12 items-center gap-3 rounded-md px-2 font-medium hover:bg-muted aria-[current]:bg-primary-container aria-[current]:text-on-primary-container'
      }
    >
      <span
        data-section={section?.id}
        className={section ? 'rounded-md bg-tone p-1 text-on-tone' : 'p-1'}
      >
        <Icon className="size-5" />
      </span>
      {!mobile && label}
    </NavLink>
  )
}

export function AppLayout() {
  const { t } = useTranslation()
  const { t: member } = useTranslation('member')
  const { pathname } = useLocation()
  const user = useCurrentUser()
  const items = navItems(user.enabled_sections)
  const section = SECTIONS.find(
    (s) => pathname === s.path || pathname.startsWith(s.path + '/'),
  )
  const home = pathname === '/'
  const catalog = pathname === '/sections'
  const profile = pathname === '/profile' || pathname.startsWith('/profile/')
  const nestedProfile = profile && pathname !== '/profile'
  const [origin, setOrigin] = useState('/')
  const entry = catalog ? '/sections' : '/'
  if (!section && origin !== entry) setOrigin(entry)
  const fullscreen =
    /^\/workouts\/(setup|new|practices\/new|programs\/[^/]+\/edit|sessions\/[^/]+)$/.test(
      pathname,
    )
  // A single list opens directly, so Back would redirect to the same page.
  const lists = useListWatchlists(WATCHLISTS_PAGE, {
    query: { enabled: false },
  })
  const onlyList = section?.id === 'watchlist' && lists.data?.total === 1
  const back =
    section && !onlyList && section.path !== pathname
      ? section.path
      : nestedProfile
        ? pathname.slice(0, pathname.lastIndexOf('/'))
        : undefined
  const titles: Record<string, string> = {
    details: member('details'),
    avatar: t('profile.avatar'),
    interface: member('interface'),
    account: t('profile.accountTitle'),
    about: t('profile.about.title'),
  }
  const title = profile
    ? (titles[pathname.split('/').at(-1) ?? ''] ?? t('nav.profile'))
    : catalog
      ? t('nav.sections')
      : section
        ? t(section.id === 'watchlist' ? 'nav.movies' : section.title)
        : ''
  const tabs = home || catalog || pathname === '/profile'
  return (
    <div
      className={`flex bg-background pt-[env(safe-area-inset-top)] text-foreground ${home ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}
    >
      {!fullscreen && (
        <aside className="sticky top-[env(safe-area-inset-top)] hidden h-[calc(100dvh-env(safe-area-inset-top))] w-48 shrink-0 flex-col overflow-auto bg-card p-3 md:flex">
          <div className="mb-4 flex items-center gap-2 p-2 font-heading font-bold">
            <Logo size={32} />
            LifeBase
          </div>
          <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
            {items.map((item) => (
              <MenuLink key={item.path} item={item} />
            ))}
          </nav>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {!home && !fullscreen && title && (
          <Toolbar
            title={title}
            back={back}
            close={section ? origin : undefined}
            profile={profile}
          />
        )}
        <main
          data-section={section?.id}
          className={
            home
              ? 'flex min-h-0 flex-1 flex-col'
              : pathname === '/watchlist'
                ? 'flex flex-1 flex-col'
                : 'mx-auto w-full max-w-6xl flex-1 px-3 py-5 md:px-6'
          }
        >
          <OfflineNotice />
          <OutboxStatus />
          <TimeZonePrompt />
          <Tone section={section?.id}>
            <Outlet />
          </Tone>
        </main>
        {tabs && (
          <nav
            aria-label={t('nav.label')}
            className="sticky bottom-0 z-10 shrink-0 bg-card px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] md:hidden"
          >
            <div className="relative flex gap-2">
              {!profile && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-y-0 left-0 w-[calc(50%-0.25rem)] rounded-md bg-primary-container transition-transform duration-(--duration-base) ease-standard ${catalog ? 'translate-x-[calc(100%+0.5rem)]' : 'translate-x-0'}`}
                />
              )}
              {items
                .filter((i) => i.path === '/' || i.path === '/sections')
                .map((item) => (
                  <MenuLink key={item.path} item={item} mobile />
                ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}
