import {
  Activity,
  Clapperboard,
  Dumbbell,
  ListTodo,
  Refrigerator,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Section as SectionId } from '@/api/generated'

interface SectionOptions {
  icon: LucideIcon
  /** Still tried out by the members: the lists of sections say so. */
  trial?: boolean
}

/** The API id also selects the design token scope and translation namespace. */
function defineSection<T extends SectionId>(id: T, options: SectionOptions) {
  const path = `/${id}`
  return {
    id,
    path,
    icon: options.icon,
    trial: options.trial ?? false,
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
}

export const health = defineSection('health', { icon: Activity })

export const expenses = defineSection('expenses', {
  icon: Wallet,
  trial: true,
})

export const storage = defineSection('storage', { icon: Refrigerator })

export const personal = defineSection('personal', {
  icon: ListTodo,
  trial: true,
})

export const SECTIONS = [
  watchlist,
  workouts,
  health,
  expenses,
  storage,
  personal,
] as const
export type Section = (typeof SECTIONS)[number]

export function enabledSections(enabledIds?: readonly SectionId[]): Section[] {
  return SECTIONS.filter(
    ({ id }) => enabledIds === undefined || enabledIds.includes(id),
  )
}
