import { useCurrentUser } from '@/auth/session'

/** Sorts workouts as the member put them in order; one without a place goes last. */
export function useInOrder() {
  const { workout_program_order: order } = useCurrentUser()
  const place = (id: string) => {
    const index = order.indexOf(id)
    return index < 0 ? order.length : index
  }
  return <T extends { program_id: string }>(items: readonly T[]): T[] =>
    [...items].sort((a, b) => place(a.program_id) - place(b.program_id))
}
