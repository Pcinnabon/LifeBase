import { House, LayoutGrid, type LucideIcon } from 'lucide-react'
import { enabledSections, type Section } from '@/sections'

export interface NavItem {
  path: string
  icon: LucideIcon
  labelKey: 'nav.home' | 'nav.sections' | Section['title']
}

/** Home, then the enabled sections, then the section catalogue. */
export function navItems(enabledIds?: readonly Section['id'][]): NavItem[] {
  return [
    { path: '/', icon: House, labelKey: 'nav.home' },
    ...enabledSections(enabledIds).map((section) => ({
      path: section.path,
      icon: section.icon,
      labelKey: section.title,
    })),
    { path: '/sections', icon: LayoutGrid, labelKey: 'nav.sections' },
  ]
}
