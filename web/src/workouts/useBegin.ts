import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCurrentUser } from '@/auth/session'
import { useRefreshWorkouts } from './cache'
import { startedHere, storeWorkout, submitWorkoutChange } from './outbox'
import { todayIn } from './programChoice'
import { useNavigate } from 'react-router'
import type { PracticeVersion, TodayProgram } from '@/api/generated'

/** Starts today's workout (or practice day) and opens it; without a network it starts
 * on the device and is sent later (src/workouts/outbox.ts). */
export function useBegin(item: TodayProgram) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const refresh = useRefreshWorkouts()
  const { timezone } = useCurrentUser()
  const start = useMutation({
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    mutationFn: ({ id, version }: { id: string; version?: PracticeVersion }) =>
      submitWorkoutChange(
        {
          kind: 'start',
          workoutId: id,
          body: { id, program_id: item.program_id, version },
        },
        todayIn(timezone),
      ),
    onSuccess: (workout, { id, version }) => {
      if (workout) {
        void refresh()
      } else {
        const [next] = item.choices
        const plan =
          version === 'short'
            ? (item.choices.find((choice) => choice.short) ?? next)
            : next
        storeWorkout(
          queryClient,
          startedHere(id, item, plan, todayIn(timezone)),
          { asToday: true },
        )
      }
      void navigate(`/workouts/sessions/${id}`)
    },
  })
  const begin = (version?: PracticeVersion) =>
    start.mutate({ id: crypto.randomUUID(), version })
  return { start, begin }
}
