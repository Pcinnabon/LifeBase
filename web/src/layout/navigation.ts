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

const isUnder = (path: string, pathname: string) =>
  pathname === path || pathname.startsWith(`${path}/`)

/** Whether a page stands under this item. The plan of the day opens from Today. */
export const isOpen = (path: string, pathname: string): boolean =>
  path === '/'
    ? pathname === '/' || isUnder('/plan', pathname)
    : isUnder(path, pathname)

/** The section a page belongs to. */
export function sectionAt(pathname: string): Section | undefined {
  return SECTIONS.find(({ path }) => isUnder(path, pathname))
}
