import {
  Activity,
  Clapperboard,
  Dumbbell,
  ListChecks,
  Refrigerator,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { PlanItemResponse, PlanSource } from '@/api/generated'
import type { PageTone } from '@/layout/PageBar'
import { SECTIONS } from '@/sections'

/** The glyph of every section an item can come from. Its colour is in planner.css
 * (`data-source`): errands have no pages, and no colour of their own, yet. */
export const SOURCE_ICONS: Record<PlanSource, LucideIcon> = {
  workouts: Dumbbell,
  watchlist: Clapperboard,
  health: Activity,
  expenses: Wallet,
  storage: Refrigerator,
  errands: ListChecks,
}

/** The colour of an item: its section's, or the lime of LifeBase for one's own errands. */
export const toneOf = ({ source_section }: PlanItemResponse): PageTone =>
  SECTIONS.find(({ id }) => id === source_section)?.id ?? 'brand'
