import {
  Activity,
  Clapperboard,
  Dumbbell,
  ListTodo,
  Refrigerator,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { PlanItemResponse, PlanSource } from '@/api/generated'
import type { PageTone } from '@/layout/PageBar'
import { SECTIONS } from '@/sections'

/** The glyph of every section an item can come from. Its colour is in planner.css
 * (`data-source`). */
export const SOURCE_ICONS: Record<PlanSource, LucideIcon> = {
  workouts: Dumbbell,
  watchlist: Clapperboard,
  health: Activity,
  expenses: Wallet,
  storage: Refrigerator,
  personal: ListTodo,
}

/** The colour of an item: its section's. */
export const toneOf = ({ source_section }: PlanItemResponse): PageTone =>
  SECTIONS.find(({ id }) => id === source_section)?.id ?? 'brand'
