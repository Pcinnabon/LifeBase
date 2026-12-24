import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useGetProgram,
  useUpdateProgram,
  type PlanExercise,
  type ProgramResponse,
  type WorkoutSessionResponse,
} from '@/api/generated'
import { Row } from '@/components/Block'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { useOnline } from '@/pwa/online'
import { useRefreshPrograms } from '../cache'
import {
  exerciseOf,
  expandSets,
  newKey,
  type ExerciseDraft,
} from '../editor/draft'
import {
  exerciseAt,
  replaceExercise,
  type ExercisePlace,
} from '../editor/editExercise'
import { ExerciseSheet } from '../editor/ExerciseSheet'
import { conditions, setText } from '../load'

/** What an exercise is and how it is done, over the open workout. Its load is changed
 * right here, for this and later workouts. */
export function AboutExercise({
  workout,
  stage,
  exercise,
  onReplan,
  onClose,
}: {
  workout: WorkoutSessionResponse
  stage: number
  exercise: number
  /** Plans the workout again by the changed program, keeping what is ticked off. */
  onReplan: () => Promise<unknown>
  onClose: () => void
}) {
  const [editing, setEditing] = useState(false)
  const program = useGetProgram(workout.program_id)
  const { workout_index, variant_index, stages } = workout.workout
  const planned = stages[stage].exercises[exercise]
  const place: ExercisePlace = {
    workout: workout_index,
    variant: variant_index,
    stage,
    exercise,
  }
  const found =
    program.data && exerciseAt(program.data.document, place, planned.name)
  if (editing && program.data && found) {
    return (
      <EditHere
        program={program.data}
        place={place}
        onReplan={onReplan}
        onClose={onClose}
      />
    )
  }
  return (
    <About
      exercise={planned}
      onEdit={found ? () => setEditing(true) : undefined}
      onClose={onClose}
    />
  )
}

function About({
  exercise,
  onEdit,
  onClose,
}: {
  exercise: PlanExercise
  onEdit?: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('workouts')
  const online = useOnline()
  const { sets, description } = exercise
  const facts = [...conditions(s, exercise), exercise.hint].filter(Boolean)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        sheet
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <DialogTitle>{exercise.name}</DialogTitle>
        {description ? (
          <DialogDescription className="whitespace-pre-line text-foreground">
            {description}
          </DialogDescription>
        ) : null}
        {facts.length > 0 ? (
          <p className="text-[0.9375rem]/5.5 text-muted-foreground">
            {facts.join(' · ')}
          </p>
        ) : null}
        <div className="divide-y divide-(--outline-variant)">
          {sets.map((set, index) => (
            <Row
              key={index}
              title={s('session.set', { number: index + 1 })}
              value={setText(s, i18n.language, set)}
            />
          ))}
        </div>
        <DialogFooter>
          {onEdit && online ? (
            <Button variant="secondary" onClick={onEdit}>
              {s('session.edit')}
            </Button>
          ) : null}
          {online ? null : (
            <p className="text-sm/5 text-muted-foreground">
              {s('session.editOffline')}
            </p>
          )}
          <DialogClose asChild>
            <Button variant="ghost">{t('common.close')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EditHere({
  program,
  place,
  onReplan,
  onClose,
}: {
  program: ProgramResponse
  place: ExercisePlace
  onReplan: () => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const update = useUpdateProgram()
  const refresh = useRefreshPrograms()
  const [failed, setFailed] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const [exercise] = useState<ExerciseDraft>(() => {
    const { workout, variant, stage } = place
    const now =
      program.document.workouts[workout].variants[variant].stages[stage]
        .exercises[place.exercise]
    return {
      key: newKey(),
      name: now.name,
      hint: now.hint ?? '',
      description: now.description ?? '',
      perSide: now.per_side ?? false,
      rest: now.rest_seconds ?? 0,
      sets: expandSets(now.sets),
      short: null,
    }
  })
  async function save(next: ExerciseDraft) {
    setSaving(true)
    setFailed(null)
    try {
      await update.mutateAsync({
        programId: program.id,
        data: {
          document: replaceExercise(program.document, place, exerciseOf(next)),
        },
      })
      await onReplan()
      void refresh()
      onClose()
    } catch (error) {
      setFailed(error)
      setSaving(false)
    }
  }
  return (
    <ExerciseSheet
      exercise={exercise}
      submit={t('common.save')}
      saving={saving}
      error={failed}
      onSave={(next) => void save(next)}
      onClose={onClose}
    />
  )
}
