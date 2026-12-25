import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useCurrentUser } from '@/auth/session'
import { Logo } from '@/components/Logo'
import { Toaster } from '@/components/Toaster'
import { useDeviceTimeZone } from '@/timezone/useDeviceTimeZone'
import { useSendOutbox } from '@/workouts/useSendOutbox'
import { CloseTargetContext } from './closeTarget'
import { isOpen, navItems, sectionAt, type NavItem } from './navigation'

function SideMenu({ items }: { items: NavItem[] }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <aside className="side-menu sticky top-0 hidden h-dvh w-56 shrink-0 flex-col overflow-auto bg-card px-3.5 pt-[env(safe-area-inset-top)] md:flex">
      <div className="mx-2 mb-3.5 flex h-16 shrink-0 items-center gap-2 font-heading font-bold">
        <Logo size={32} />
        LifeBase
      </div>
      <nav aria-label={t('nav.label')} className="grid gap-1.5">
        {items.map(({ path, icon: Icon, labelKey, section }) => (
          <Link
            key={path}
            to={path}
            aria-current={isOpen(path, pathname) ? 'page' : undefined}
            data-section={section}
            className="flex h-12 items-center gap-3.5 rounded-md px-3.5 font-medium transition-colors duration-(--duration-fast) hover:bg-muted aria-[current]:bg-tone-container aria-[current]:text-on-tone-container"
          >
            <Icon className="size-5.5" />
            {t(labelKey)}
          </Link>
        ))}
      </nav>
    </aside>
  )
}

/** Phones: Today and the sections. The profile opens from the picture in the top bar and
 * leads back to Today, so it stands under that tab. */
function BottomBar({ items }: { items: NavItem[] }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const tabs = items.filter(({ path }) => path === '/' || path === '/sections')
  const open = pathname === '/sections' ? 1 : 0
  return (
    <nav aria-label={t('nav.label')} className="bottom-bar md:hidden">
      <div className="relative grid grid-cols-2 justify-items-center">
        <span
          aria-hidden="true"
          className="bottom-bar-line"
          style={{ translate: `${open * 100}% 0` }}
        />
        {tabs.map(({ path, icon: Icon, labelKey }, index) => (
          <NavLink
            key={path}
            to={path}
            end
            aria-label={t(labelKey)}
            data-open={index === open ? '' : undefined}
            className="grid h-18 w-19 place-items-center text-muted-foreground transition-colors duration-(--duration-base) data-open:text-on-primary-container"
          >
            <Icon className="size-5.5" />
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** The shared screens: a phone has the bottom bar there. */
const SHARED = ['/', '/plan/calendar', '/plan/someday', '/sections', '/profile']

/**
 * What stays around the pages of the portal: the side menu of a computer, the bottom bar
 * of a phone on the shared screens, and short messages. A page draws its own top bar
 * (Page.tsx).
 */
export function AppLayout() {
  const { pathname } = useLocation()
  const user = useCurrentUser()
  useSendOutbox()
  useDeviceTimeZone()
  const items = navItems(user.enabled_sections)
  // Close leaves a section for the shared screen it was opened from.
  const [origin, setOrigin] = useState('/')
  const entry = pathname === '/sections' ? '/sections' : '/'
  if (!sectionAt(pathname) && origin !== entry) setOrigin(entry)
  const tabs = SHARED.includes(pathname)
  return (
    <CloseTargetContext value={origin}>
      <div
        data-app=""
        className="flex min-h-dvh bg-background text-foreground transition-colors duration-(--duration-sheet)"
      >
        <SideMenu items={items} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Outlet />
          {tabs ? <BottomBar items={items} /> : null}
        </div>
        <Toaster />
      </div>
    </CloseTargetContext>
  )
}
