import { Dumbbell, Film, type LucideIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import type { Section as SectionId } from '@/api/generated'
import { WorkoutsHomeSummary } from '@/workouts/HomeSummary'

interface SectionOptions {
  icon: LucideIcon
  HomeSummary?: ComponentType
}

/** The API id also selects the design token scope and translation namespace. */
function defineSection<T extends SectionId>(id: T, options: SectionOptions) {
  const path = `/${id}`
  return {
    id,
    path,
    icon: options.icon,
    title: `sections.${id}.title` as const,
    summary: `sections.${id}.summary` as const,
    emptyTitle: `${id}.emptyTitle` as const,
    emptyText: `${id}.emptyText` as const,
    HomeSummary: options.HomeSummary,
  }
}

export const watchlist = defineSection('watchlist', { icon: Film })
export const workouts = {
  ...defineSection('workouts', {
    icon: Dumbbell,
    HomeSummary: WorkoutsHomeSummary,
  }),
  setupPath: '/workouts/setup',
}

export const SECTIONS = [watchlist, workouts] as const
export type Section = (typeof SECTIONS)[number]

export function enabledSections(enabledIds?: readonly SectionId[]): Section[] {
  return SECTIONS.filter(
    ({ id }) => enabledIds === undefined || enabledIds.includes(id),
  )
}
