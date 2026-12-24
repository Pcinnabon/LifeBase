import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import type { TodayProgram, WorkoutPlan } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { beforeAddress } from '@/health/addresses'
import { useWeightDue } from '@/health/weight'
import { openedFrom, type OpenedFrom } from '@/layout/goBack'
import { sessionAddress } from './addresses'
import { useRefreshWorkouts } from './cache'
import { todayIn } from './format'
import { startedHere, storeWorkout, submitWorkoutChange } from './outbox'

/** Starts one of the workouts the program offers today (`choices`) and opens it; without
 * a network it starts on the device and is sent later (src/workouts/outbox.ts). */
export function useStart(
  item: TodayProgram,
  /** Where the page of the workout goes back to. `replace`: this page is over. */
  { from, replace }: OpenedFrom & { replace?: boolean },
) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const refresh = useRefreshWorkouts()
  const { timezone } = useCurrentUser()
  return useMutation({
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
      void navigate(sessionAddress(id), { replace, state: { from } })
    },
  })
}

/** The button that starts a workout. While today's weight is missing, a page that asks
 * for it comes first (src/health/BeforePage.tsx). */
export function useBegin(item: TodayProgram) {
  const navigate = useNavigate()
  const from = openedFrom(useLocation())
  const start = useStart(item, from)
  const due = useWeightDue()
  /** Without a plan: the workout whose turn it is. */
  const begin = (plan: WorkoutPlan = item.choices[0]) => {
    if (due) {
      void navigate(beforeAddress(item.program_id, plan), { state: from })
    } else {
      start.mutate({ id: crypto.randomUUID(), plan })
    }
  }
  return { start, begin }
}
