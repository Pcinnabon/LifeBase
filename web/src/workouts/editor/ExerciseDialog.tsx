import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { exerciseIssues, type ExerciseDraft, type LoadDraft } from './draft'
import { DoseFields, Field } from './fields'
import { IssuesContext } from './issues'

/**
 * An exercise with one load per phase, edited in a bottom sheet on phones and a
 * centred dialog on desktop. Saves only a complete exercise; Cancel drops the changes.
 */
export function ExerciseDialog({
  exercise,
  path,
  phases,
  isNew,
  onSave,
  onClose,
}: {
  exercise: ExerciseDraft
  /** Its place in the program, for the problems' paths. */
  path: string
  /** The phases' names (empty when not given yet), over their loads. */
  phases: string[]
  isNew: boolean
  onSave: (exercise: ExerciseDraft) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(exercise)
  const [checked, setChecked] = useState(false)
  const issues = checked ? exerciseIssues(path, draft) : []
  const setLoad = (index: number, change: Partial<LoadDraft>) =>
    setDraft({
      ...draft,
      loads: draft.loads.map((load, other) =>
        other === index ? { ...load, ...change } : load,
      ),
    })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl max-sm:top-auto max-sm:bottom-0 max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none">
        <DialogHeader>
          <DialogTitle>
            {isNew
              ? t('workouts.editor.newExercise')
              : t('workouts.editor.editExercise')}
          </DialogTitle>
          <DialogDescription>
            {t('workouts.editor.exerciseText')}
          </DialogDescription>
        </DialogHeader>
        <IssuesContext value={issues}>
          <form
            id="exercise-form"
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              setChecked(true)
              if (exerciseIssues(path, draft).length === 0) {
                onSave(draft)
              }
            }}
          >
            <Field
              path={`${path}.name`}
              label={t('workouts.editor.exerciseName')}
              maxLength={100}
              value={draft.name}
              onChange={(name) => setDraft({ ...draft, name })}
            />
            <Field
              path={`${path}.tip`}
              label={t('workouts.editor.tip')}
              maxLength={500}
              multiline
              value={draft.tip}
              onChange={(tip) => setDraft({ ...draft, tip })}
            />
            {draft.loads.map((load, index) => {
              const loadPath = `${path}.loads.${index}`
              const phase = phases[index]
              const previous = draft.loads[index - 1]
              return (
                <fieldset
                  key={index}
                  className="space-y-2 rounded-md bg-muted/40 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <legend className="text-sm font-medium">
                      {phase ||
                        t('workouts.editor.phaseNumber', { number: index + 1 })}
                    </legend>
                    {previous ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setLoad(index, { ...previous })}
                      >
                        {t('workouts.editor.copyPrevious')}
                      </Button>
                    ) : null}
                  </div>
                  <DoseFields
                    path={loadPath}
                    value={load}
                    onChange={(change) => setLoad(index, change)}
                    after={
                      <Field
                        path={`${loadPath}.rest_seconds`}
                        label={t('workouts.editor.rest')}
                        numeric="numeric"
                        className="w-20"
                        value={load.rest}
                        onChange={(rest) => setLoad(index, { rest })}
                      />
                    }
                  >
                    <Field
                      path={`${loadPath}.sets`}
                      label={t('workouts.editor.sets')}
                      numeric="numeric"
                      className="w-20"
                      value={load.sets}
                      onChange={(sets) => setLoad(index, { sets })}
                    />
                  </DoseFields>
                </fieldset>
              )
            })}
          </form>
        </IssuesContext>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="exercise-form">
            {t('workouts.editor.saveExercise')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
