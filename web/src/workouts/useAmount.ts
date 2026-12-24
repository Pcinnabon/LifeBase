import { useTranslation } from 'react-i18next'
import type { WorkoutPlan } from '@/api/generated'
import { countExercises, countSets, workoutOf } from './plan'

/** What a workout is made of: "Upper body A · 9 exercises · 10 sets · 40 min". */
export function useAmount() {
  const { t: day } = useTranslation('today')
  return (program: string, plan: WorkoutPlan) =>
    [
      workoutOf(day, program, plan),
      day('exercises', { count: countExercises(plan.stages) }),
      day('sets', { count: countSets(plan.stages) }),
      day('minutes', { count: plan.minutes }),
    ]
      .filter(Boolean)
      .join(' · ')
}
