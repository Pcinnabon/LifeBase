import { ChevronRight, Pencil, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Block } from '@/components/Block'
import { SortableList } from '@/components/SortableList'
import { moved } from '@/components/sortable'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MAX_EXERCISES, MAX_STAGES } from '../limits'
import { lineText } from '../load'
import {
  emptyStage,
  type ExerciseDraft,
  type StageDraft,
  type VariantDraft,
} from './draft'
import { ExerciseSheet } from './ExerciseSheet'
import { isExerciseDone } from './problems'
import { StageSheet } from './StageSheet'

/** What is open over the page: an exercise, or the words of a stage. */
export type OpenPart =
  | { stage: number; exercise: number | null }
  | { stage: number; exercise?: undefined }

/** One variant of a workout: its stages, each with its exercises in order. */
export function VariantEditor({
  variant,
  joined,
  open,
  onOpen,
  onChange,
  children,
}: {
  variant: VariantDraft
  /** The short version is a part of the same list. */
  joined: boolean
  /** Kept by the page: it takes its own guard away while a sheet is open. */
  open: OpenPart | null
  onOpen: (part: OpenPart | null) => void
  onChange: (variant: VariantDraft) => void
  /** Buttons of the whole workout, next to "Add a stage". */
  children?: ReactNode
}) {
  const { t } = useTranslation('workouts')
  const { stages } = variant
  const setStage = (index: number, stage: StageDraft | null) =>
    onChange({
      ...variant,
      stages: stages.flatMap((item, i) => (i === index ? (stage ?? []) : item)),
    })
  const shown = open && stages[open.stage]
  const several = stages.length > 1
  return (
    <>
      {stages.map((stage, index) => (
        <StageBlock
          key={stage.key}
          stage={stage}
          named={several || stage.name !== '' || !stage.required}
          onChange={(next) => setStage(index, next)}
          onOpen={(part) => onOpen({ stage: index, ...part })}
        />
      ))}
      <Block
        className="not-has-[button]:hidden"
        actions={
          <>
            {stages.length < MAX_STAGES ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  onChange({ ...variant, stages: [...stages, emptyStage()] })
                  onOpen({ stage: stages.length })
                }}
              >
                <Plus />
                {t('editor.addStage')}
              </Button>
            ) : null}
            {children}
          </>
        }
      />
      {shown && open.exercise === undefined ? (
        <StageSheet
          stage={shown}
          onSave={(words) => {
            setStage(open.stage, { ...shown, ...words })
            onOpen(null)
          }}
          onDelete={
            several
              ? () => {
                  setStage(open.stage, null)
                  onOpen(null)
                }
              : undefined
          }
          onClose={() => onOpen(null)}
        />
      ) : null}
      {shown && open.exercise !== undefined ? (
        <ExerciseEditor
          key={open.exercise}
          stage={shown}
          index={open.exercise}
          shortVersion={
            joined
              ? stages.some(({ exercises }) =>
                  exercises.some(({ short }) => short),
                )
              : undefined
          }
          onChange={(exercises) => {
            setStage(open.stage, { ...shown, exercises })
            onOpen(null)
          }}
          onClose={() => onOpen(null)}
        />
      ) : null}
    </>
  )
}

function ExerciseEditor({
  stage: { exercises },
  index,
  shortVersion,
  onChange,
  onClose,
}: {
  stage: StageDraft
  /** Null for a new one. */
  index: number | null
  shortVersion?: boolean
  onChange: (exercises: ExerciseDraft[]) => void
  onClose: () => void
}) {
  const { t } = useTranslation('workouts')
  return (
    <ExerciseSheet
      exercise={index === null ? null : exercises[index]}
      shortVersion={shortVersion}
      submit={t('editor.done')}
      onSave={(next) =>
        onChange(
          index === null
            ? [...exercises, next]
            : exercises.map((item, i) => (i === index ? next : item)),
        )
      }
      onDelete={
        index === null
          ? undefined
          : () => onChange(exercises.filter((_, i) => i !== index))
      }
      onClose={onClose}
    />
  )
}

function StageBlock({
  stage,
  named,
  onChange,
  onOpen,
}: {
  stage: StageDraft
  /** The only stage without a name is just a list of exercises. */
  named: boolean
  onChange: (stage: StageDraft) => void
  onOpen: (part: { exercise?: number | null }) => void
}) {
  const { t, i18n } = useTranslation('workouts')
  const { exercises } = stage
  const [name] = useState(() => t('editor.stage'))
  const title = stage.name || (named ? name : t('editor.exercises'))
  return (
    <Block aria-label={title}>
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base/5.5 font-bold break-words">{title}</h2>
          {named ? (
            <small className="mt-0.5 block text-sm/5 text-muted-foreground">
              {t(stage.required ? 'editor.counts' : 'editor.countsNot')}
            </small>
          ) : null}
        </div>
        {named ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mr-2"
            aria-label={t('editor.editStage', { name: title })}
            onClick={() => onOpen({})}
          >
            <Pencil />
          </Button>
        ) : null}
      </header>
      {exercises.length > 0 ? (
        <SortableList
          items={exercises}
          itemKey={({ key }) => key}
          name={(exercise) => exercise.name}
          onMove={(from, to) =>
            onChange({ ...stage, exercises: moved(exercises, from, to) })
          }
        >
          {(exercise) => {
            const load = lineText(t, i18n.language, exercise.sets)
            return (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() =>
                  onOpen({ exercise: exercises.indexOf(exercise) })
                }
                className="flex min-h-11 w-full items-center gap-2 text-left"
              >
                <span className="min-w-0 flex-1 text-base/5.5 font-semibold break-words">
                  {exercise.name || t('exercise.title')}
                  <small
                    className={cn(
                      'mt-0.5 block text-sm/5 font-normal',
                      isExerciseDone(exercise)
                        ? 'text-muted-foreground'
                        : 'text-destructive',
                    )}
                  >
                    {isExerciseDone(exercise)
                      ? exercise.short
                        ? t('editor.alsoShort', { load })
                        : load
                      : t('editor.checkSets')}
                  </small>
                </span>
                {exercises.length === 1 ? (
                  <ChevronRight aria-hidden="true" className="size-6" />
                ) : null}
              </button>
            )
          }}
        </SortableList>
      ) : null}
      {exercises.length < MAX_EXERCISES ? (
        <Button
          type="button"
          variant="secondary"
          className="lg:justify-self-start"
          onClick={() => onOpen({ exercise: null })}
        >
          <Plus />
          {t('editor.addExercise')}
        </Button>
      ) : null}
    </Block>
  )
}
