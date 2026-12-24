import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import {
  getGetWorkoutSessionQueryKey,
  useDeleteWorkoutSession,
  useUpdateWorkoutSession,
  type WorkoutSessionResponse,
} from '@/api/generated'
import { useRefreshWorkouts } from '../cache'
import {
  dropUnsentWorkout,
  forgetWorkout,
  storeWorkout,
  submitWorkoutChange,
  type WorkoutChange,
} from '../outbox'
import { counts } from '../plan'
import type { SetPlace } from '../timer'

/** The workout with one of its sets ticked off or not, as the server will answer. */
function withMark(
  workout: WorkoutSessionResponse,
  place: SetPlace,
  done: boolean,
): WorkoutSessionResponse {
  const marks = workout.marks.map((mark) =>
    mark.stage === place.stage &&
    mark.exercise === place.exercise &&
    mark.set === place.set
      ? { ...mark, done }
      : mark,
  )
  const counted = ({ stage }: { stage: number }) =>
    workout.workout.stages[stage].required !== false
  return {
    ...workout,
    marks,
    done_sets: marks.filter((mark) => mark.done && counted(mark)).length,
  }
}

/** A workout finished while its changes wait to be sent, as the server will log it. */
function finishedHere(workout: WorkoutSessionResponse): WorkoutSessionResponse {
  return {
    ...workout,
    status: counts(workout.done_sets, workout.total_sets) ? 'done' : 'partial',
    open: false,
    finished_at: new Date().toISOString(),
  }
}

/**
 * Everything the member can do to a logged workout. Ticks, the note and finishing work
 * without a network too: they wait in the outbox (a null answer) and the page shows them
 * as made. Reopening, deleting and planning again need the server.
 */
export function useSessionChanges(workout: WorkoutSessionResponse) {
  const queryClient = useQueryClient()
  const refresh = useRefreshWorkouts()
  const key = getGetWorkoutSessionQueryKey(workout.id)
  const current = () =>
    queryClient.getQueryData<WorkoutSessionResponse>(key) ?? workout
  const store = (next: WorkoutSessionResponse) =>
    storeWorkout(queryClient, next)
  const submit = (change: WorkoutChange) =>
    submitWorkoutChange(change, workout.date)

  // Taps are shown at once; the server's answer is read once no tap is on its way, so
  // a slow answer never undoes a later tap.
  const pending = useRef(0)
  const change = useMutation({
    mutationFn: submit,
    // Sent at once or kept in the outbox, never paused without a network.
    networkMode: 'always',
    onSettled: (answer) => {
      pending.current -= 1
      if (pending.current === 0 && answer) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
    },
  })
  const send = (item: WorkoutChange) => {
    pending.current += 1
    change.mutate(item)
  }
  const finish = useMutation({
    mutationFn: submit,
    networkMode: 'always',
    onSuccess: (next) => {
      store(next ?? finishedHere(current()))
      if (next) void refresh()
    },
  })
  const onServer = {
    mutation: {
      onSuccess: (next: WorkoutSessionResponse) => {
        store(next)
        void refresh()
      },
    },
  }
  const reopen = useUpdateWorkoutSession(onServer)
  const replan = useUpdateWorkoutSession(onServer)
  const remove = useDeleteWorkoutSession()

  return {
    error: change.error ?? reopen.error ?? replan.error,
    markSet: (place: SetPlace, done: boolean) => {
      store(withMark(current(), place, done))
      send({
        kind: 'sets',
        workoutId: workout.id,
        body: { sets: [{ ...place, done }] },
      })
    },
    saveNote: (note: string) => {
      const before = current()
      if (note.trim() === before.note) return
      store({ ...before, note: note.trim() })
      send({ kind: 'update', workoutId: workout.id, body: { note } })
    },
    finish: {
      pending: finish.isPending,
      error: finish.error,
      run: (note: string, onDone: () => void) => {
        store({ ...current(), note: note.trim() })
        finish.mutate(
          {
            kind: 'update',
            workoutId: workout.id,
            body: { finished: true, note },
          },
          { onSuccess: onDone },
        )
      },
    },
    reopen: {
      pending: reopen.isPending,
      run: (onDone?: () => void) =>
        reopen.mutate(
          { workoutId: workout.id, data: { finished: false } },
          { onSuccess: onDone },
        ),
    },
    /** Another version of the workout, or the same one after its exercise was edited. */
    replan: {
      pending: replan.isPending,
      run: (variantIndex: number) =>
        replan.mutateAsync({
          workoutId: workout.id,
          data: { variant_index: variantIndex },
        }),
    },
    remove: {
      pending: remove.isPending,
      error: remove.error,
      run: async (onDone: () => void) => {
        // A workout the server has never seen goes at once.
        if (!(await dropUnsentWorkout(workout.id))) {
          await remove.mutateAsync({ workoutId: workout.id })
        }
        onDone()
        forgetWorkout(queryClient, workout.id)
        void refresh()
      },
    },
  }
}

export type SessionChanges = ReturnType<typeof useSessionChanges>
