import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useCurrentUser } from '@/auth/session'
import { useRefreshPrograms } from './cache'
import { scheduleFits, type Schedule } from './format'
import {
  startChosenProgram,
  suggestedWeekdays,
  todayIn,
  workoutsPerWeek,
  type ProgramChoice,
} from './programChoice'

type Startable = Exclude<ProgramChoice, { kind: 'none' }>

/**
 * Holds the choice of a program and its days, and starts it. Shared by "Add a
 * program" and the section setup.
 */
export function useProgramStart(onStarted: (id: string) => void) {
  const user = useCurrentUser()
  const refresh = useRefreshPrograms()
  const [choice, setChoice] = useState<ProgramChoice | null>(null)
  const [schedule, setSchedule] = useState<Schedule>({
    weekdays: [],
    startDate: todayIn(user.timezone),
  })
  const start = useMutation({
    mutationFn: (chosen: Startable) => startChosenProgram(chosen, schedule),
    onSuccess: (program) => {
      void refresh()
      onStarted(program.id)
    },
  })
  const choose = (next: ProgramChoice) => {
    setChoice(next)
    setSchedule((current) => ({
      ...current,
      weekdays: suggestedWeekdays(workoutsPerWeek(next)),
    }))
    start.reset()
  }
  return { choice, choose, schedule, setSchedule, start }
}

export type ProgramStartState = ReturnType<typeof useProgramStart>

/** True when the schedule step can go on: a program is chosen and its days fit. */
export function readyToStart(state: ProgramStartState): boolean {
  const { choice, schedule } = state
  return (
    choice !== null &&
    choice.kind !== 'none' &&
    scheduleFits(schedule, workoutsPerWeek(choice))
  )
}
