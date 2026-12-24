import { Dumbbell, ListChecks, type LucideIcon } from 'lucide-react'

/** A program of workouts that take turns is a dumbbell, a routine done the same way each
 * time is a list to tick off. */
export function programIcon(inTurn: boolean): LucideIcon {
  return inTurn ? Dumbbell : ListChecks
}
