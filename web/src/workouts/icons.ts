import { Activity, Dumbbell, type LucideIcon } from 'lucide-react'

/** A program of workouts that take turns is a dumbbell, a routine done the same way each
 * time is a pulse. */
export function programIcon(inTurn: boolean): LucideIcon {
  return inTurn ? Dumbbell : Activity
}
