import {
  Activity,
  Clapperboard,
  Dumbbell,
  ListChecks,
  Refrigerator,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { PlanSource } from '@/api/generated'

/** The glyph of every section an item can come from. Its colour is in planner.css
 * (`data-source`): some of these sections have no pages, and no colour of their own, yet. */
export const SOURCE_ICONS: Record<PlanSource, LucideIcon> = {
  workouts: Dumbbell,
  watchlist: Clapperboard,
  health: Activity,
  expenses: Wallet,
  storage: Refrigerator,
  errands: ListChecks,
}
