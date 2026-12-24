import { House, Inbox, UserRound, type LucideIcon } from 'lucide-react'
import { enabledSections, SECTIONS, type Section } from '@/sections'

export interface NavItem {
  path: string
  icon: LucideIcon
  labelKey: 'nav.today' | 'nav.sections' | 'nav.profile' | Section['title']
  /** The section whose colour the open item takes. */
  section?: Section['id']
}

/** Today, then the enabled sections, the section catalogue and the profile. */
export function navItems(enabledIds?: readonly Section['id'][]): NavItem[] {
  return [
    { path: '/', icon: House, labelKey: 'nav.today' },
    ...enabledSections(enabledIds).map((section) => ({
      path: section.path,
      icon: section.icon,
      labelKey: section.title,
      section: section.id,
    })),
    { path: '/sections', icon: Inbox, labelKey: 'nav.sections' },
    { path: '/profile', icon: UserRound, labelKey: 'nav.profile' },
  ]
}

/** The section a page belongs to. */
export function sectionAt(pathname: string): Section | undefined {
  return SECTIONS.find(
    ({ path }) => pathname === path || pathname.startsWith(`${path}/`),
  )
}

/** Pages of Workouts without a menu and a top bar until step 11.5: the setup, the
 * editors and an open workout. */
export function isFullScreen(pathname: string): boolean {
  return /^\/workouts\/(setup|new|practices\/new|programs\/[^/]+\/edit|sessions\/[^/]+)$/.test(
    pathname,
  )
}
