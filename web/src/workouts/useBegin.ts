import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import type { TodayProgram, WorkoutPlan } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { openedFrom } from '@/layout/goBack'
import { useRefreshWorkouts } from './cache'
import { todayIn } from './format'
import { startedHere, storeWorkout, submitWorkoutChange } from './outbox'

/** Starts one of the workouts the program offers today (`choices`) and opens it; without
 * a network it starts on the device and is sent later (src/workouts/outbox.ts). */
export function useBegin(item: TodayProgram) {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const refresh = useRefreshWorkouts()
  const { timezone } = useCurrentUser()
  const start = useMutation({
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    mutationFn: ({ id, plan }: { id: string; plan: WorkoutPlan }) =>
      submitWorkoutChange(
        {
          kind: 'start',
          workoutId: id,
          body: {
            id,
            program_id: item.program_id,
            workout_index: plan.workout_index,
            variant_index: plan.variant_index,
          },
        },
        todayIn(timezone),
      ),
    onSuccess: (workout, { id, plan }) => {
      if (workout) {
        void refresh()
      } else {
        storeWorkout(
          queryClient,
          startedHere(id, item, plan, todayIn(timezone)),
          { asToday: true },
        )
      }
      void navigate(`/workouts/sessions/${id}`, {
        state: openedFrom(location),
      })
    },
  })
  /** Without a plan: the workout whose turn it is. */
  const begin = (plan: WorkoutPlan = item.choices[0]) =>
    start.mutate({ id: crypto.randomUUID(), plan })
  return { start, begin }
}
