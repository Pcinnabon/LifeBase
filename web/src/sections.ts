import { Clapperboard, Dumbbell, type LucideIcon } from 'lucide-react'
import type { Section as SectionId } from '@/api/generated'

interface SectionOptions {
  icon: LucideIcon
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
    /** What stays after the section is disabled. */
    disabled: `sections.${id}.disabled` as const,
  }
}

export const watchlist = defineSection('watchlist', { icon: Clapperboard })
export const workouts = {
  ...defineSection('workouts', {
    icon: Dumbbell,
  }),
  setupPath: '/workouts/setup',
  emptyTitle: 'workouts.emptyTitle' as const,
  emptyText: 'workouts.emptyText' as const,
}

export const SECTIONS = [watchlist, workouts] as const
export type Section = (typeof SECTIONS)[number]

export function enabledSections(enabledIds?: readonly SectionId[]): Section[] {
  return SECTIONS.filter(
    ({ id }) => enabledIds === undefined || enabledIds.includes(id),
  )
}
