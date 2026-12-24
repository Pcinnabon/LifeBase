import { ChevronRight, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { cn } from '@/lib/utils'
import { loadView } from '../format'
import {
  addPhase,
  emptyDayType,
  emptyExercise,
  emptyPhase,
  emptyVariant,
  emptyWarmup,
  LIMITS,
  loadFromDraft,
  move,
  movePhase,
  removePhase,
  type ExerciseDraft,
  type Issue,
  type ProgramDraft,
  type WarmupDraft,
} from './draft'
import { ExerciseDialog } from './ExerciseDialog'
import { DoseFields, Field, ItemActions, ProblemText } from './fields'
import { IssuesContext, useHasIssues, useIssue } from './issues'
import { useDefaultNames } from './names'

/** Which exercise the dialog edits; `exercise` is null for a new one. */
interface ExerciseTarget {
  dayType: number
  variant: number
  exercise: number | null
}

/**
 * The program editor: one page of blocks. The program and its phases at the top, then
 * the day types, each with its warmup and variants; a variant lists its exercises, and
 * an exercise with its load in every phase opens in a dialog. `issues` are shown next
 * to their fields (empty until the member tries to go on).
 */
export function ProgramEditor({
  draft,
  onChange,
  issues,
}: {
  draft: ProgramDraft
  onChange: (draft: ProgramDraft) => void
  issues: Issue[]
}) {
  const { t } = useTranslation()
  const names = useDefaultNames()
  const [target, setTarget] = useState<ExerciseTarget | null>(null)
  /** Changes a copy of the draft and reports it. */
  const change = (edit: (next: ProgramDraft) => void) => {
    const next = structuredClone(draft)
    edit(next)
    onChange(next)
  }
  const weeks = draft.phases.reduce(
    (sum, phase) => sum + (Number(phase.weeks) || 0),
    0,
  )
  const phaseNames = draft.phases.map(
    (phase, index) =>
      phase.name.trim() ||
      t('workouts.editor.phaseNumber', { number: index + 1 }),
  )
  const targetExercise =
    target === null
      ? null
      : target.exercise === null
        ? emptyExercise(draft.phases.length)
        : draft.dayTypes[target.dayType]?.variants[target.variant]?.exercises[
            target.exercise
          ]

  return (
    <IssuesContext value={issues}>
      <div className="space-y-8">
        <Section title={t('workouts.editor.general')}>
          <div className="space-y-3">
            <Field
              path="name"
              label={t('workouts.editor.programName')}
              maxLength={100}
              value={draft.name}
              onChange={(name) => change((next) => (next.name = name))}
            />
            <Field
              path="description"
              label={t('workouts.editor.description')}
              maxLength={4000}
              multiline
              value={draft.description}
              onChange={(description) =>
                change((next) => (next.description = description))
              }
            />
            <PerWeekField
              value={draft.workoutsPerWeek}
              onChange={(value) =>
                change((next) => (next.workoutsPerWeek = value))
              }
            />
          </div>
        </Section>

        <Section
          title={t('workouts.editor.phases')}
          text={t('workouts.editor.phasesText', {
            weeks: t('workouts.add.weeks', { count: weeks }),
          })}
        >
          <IssueAt path="phases" />
          <ol className="grid gap-3 sm:grid-cols-2">
            {draft.phases.map((phase, index) => (
              <li key={index} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium">
                    {t('workouts.editor.phaseNumber', { number: index + 1 })}
                  </h3>
                  <ItemActions
                    name={phaseNames[index] ?? ''}
                    index={index}
                    count={draft.phases.length}
                    minimum={1}
                    onMove={(to) =>
                      change((next) => movePhase(next, index, to))
                    }
                    onRemove={() => change((next) => removePhase(next, index))}
                  />
                </div>
                <div className="flex gap-3">
                  <Field
                    path={`phases.${index}.name`}
                    label={t('workouts.editor.phaseName')}
                    maxLength={100}
                    className="flex-1"
                    value={phase.name}
                    onChange={(name) =>
                      change((next) => {
                        next.phases[index] = { ...phase, name }
                      })
                    }
                  />
                  <Field
                    path={`phases.${index}.weeks`}
                    label={t('workouts.editor.weeks')}
                    numeric="numeric"
                    className="w-20"
                    value={phase.weeks}
                    onChange={(value) =>
                      change((next) => {
                        next.phases[index] = { ...phase, weeks: value }
                      })
                    }
                  />
                </div>
                <Field
                  path={`phases.${index}.note`}
                  label={t('workouts.editor.phaseNote')}
                  maxLength={500}
                  value={phase.note}
                  onChange={(note) =>
                    change((next) => {
                      next.phases[index] = { ...phase, note }
                    })
                  }
                />
              </li>
            ))}
          </ol>
          <AddButton
            disabled={draft.phases.length >= LIMITS.phases}
            onClick={() =>
              change((next) =>
                addPhase(next, emptyPhase(names, next.phases.length + 1)),
              )
            }
          >
            {t('workouts.editor.addPhase')}
          </AddButton>
        </Section>

        <Section
          title={t('workouts.editor.dayTypes')}
          text={t('workouts.editor.dayTypesText')}
        >
          <ol className="grid gap-4 lg:grid-cols-2">
            {draft.dayTypes.map((dayType, d) => {
              const path = `day_types.${d}`
              const label =
                dayType.name.trim() ||
                t('workouts.editor.dayTypeLetter', {
                  letter: String.fromCharCode(65 + d),
                })
              return (
                <li key={d} className="space-y-3 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold break-words">{label}</h3>
                    <ItemActions
                      name={label}
                      index={d}
                      count={draft.dayTypes.length}
                      minimum={1}
                      onMove={(to) =>
                        change((next) => move(next.dayTypes, d, to))
                      }
                      onRemove={() =>
                        change((next) => next.dayTypes.splice(d, 1))
                      }
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Field
                      path={`${path}.name`}
                      label={t('workouts.editor.dayTypeName')}
                      maxLength={100}
                      className="min-w-40 flex-1"
                      value={dayType.name}
                      onChange={(name) =>
                        change((next) => {
                          next.dayTypes[d] = { ...dayType, name }
                        })
                      }
                    />
                    <Field
                      path={`${path}.focus`}
                      label={t('workouts.editor.focus')}
                      maxLength={200}
                      className="min-w-40 flex-1"
                      value={dayType.focus}
                      onChange={(focus) =>
                        change((next) => {
                          next.dayTypes[d] = { ...dayType, focus }
                        })
                      }
                    />
                  </div>
                  <Collapsible
                    path={`${path}.warmup`}
                    title={t('workouts.editor.warmupCount', {
                      count: dayType.warmup.length,
                    })}
                  >
                    <p className="text-sm text-muted-foreground">
                      {t('workouts.editor.dayWarmupText')}
                    </p>
                    <WarmupList
                      path={`${path}.warmup`}
                      items={dayType.warmup}
                      onChange={(warmup) =>
                        change((next) => {
                          next.dayTypes[d] = { ...dayType, warmup }
                        })
                      }
                    />
                  </Collapsible>
                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      {t('workouts.editor.variants')}
                    </p>
                    {dayType.variants.length > 1 ? (
                      <p className="text-sm text-muted-foreground">
                        {t('workouts.editor.variantsText')}
                      </p>
                    ) : null}
                    {dayType.variants.map((variant, v) => {
                      const variantPath = `${path}.variants.${v}`
                      const variantLabel =
                        variant.name.trim() ||
                        t('workouts.editor.variantNumber', { number: v + 1 })
                      return (
                        <Collapsible
                          key={v}
                          path={variantPath}
                          open={v === 0}
                          title={variantLabel}
                          actions={
                            <ItemActions
                              name={variantLabel}
                              index={v}
                              count={dayType.variants.length}
                              minimum={1}
                              onMove={(to) =>
                                change((next) =>
                                  move(next.dayTypes[d]?.variants ?? [], v, to),
                                )
                              }
                              onRemove={() =>
                                change((next) =>
                                  next.dayTypes[d]?.variants.splice(v, 1),
                                )
                              }
                            />
                          }
                        >
                          <Field
                            path={`${variantPath}.name`}
                            label={t('workouts.editor.variantName')}
                            maxLength={100}
                            value={variant.name}
                            onChange={(name) =>
                              change((next) => {
                                const edited = next.dayTypes[d]?.variants[v]
                                if (edited) {
                                  edited.name = name
                                }
                              })
                            }
                          />
                          <ExerciseList
                            path={variantPath}
                            exercises={variant.exercises}
                            onOpen={(exercise) =>
                              setTarget({ dayType: d, variant: v, exercise })
                            }
                            onChange={(exercises) =>
                              change((next) => {
                                const edited = next.dayTypes[d]?.variants[v]
                                if (edited) {
                                  edited.exercises = exercises
                                }
                              })
                            }
                          />
                          <Collapsible
                            path={`${variantPath}.warmup`}
                            title={t('workouts.editor.variantWarmupCount', {
                              count: variant.warmup.length,
                            })}
                          >
                            <p className="text-sm text-muted-foreground">
                              {t('workouts.editor.variantWarmupText')}
                            </p>
                            <WarmupList
                              path={`${variantPath}.warmup`}
                              items={variant.warmup}
                              onChange={(warmup) =>
                                change((next) => {
                                  const edited = next.dayTypes[d]?.variants[v]
                                  if (edited) {
                                    edited.warmup = warmup
                                  }
                                })
                              }
                            />
                          </Collapsible>
                        </Collapsible>
                      )
                    })}
                    <AddButton
                      disabled={dayType.variants.length >= LIMITS.variants}
                      onClick={() =>
                        change((next) =>
                          next.dayTypes[d]?.variants.push(
                            emptyVariant(names, dayType.variants.length + 1),
                          ),
                        )
                      }
                    >
                      {t('workouts.editor.addVariant')}
                    </AddButton>
                  </div>
                </li>
              )
            })}
          </ol>
          <AddButton
            disabled={draft.dayTypes.length >= LIMITS.dayTypes}
            onClick={() =>
              change((next) => {
                const dayType = emptyDayType(names, next.dayTypes.length + 1)
                next.dayTypes.push(dayType)
              })
            }
          >
            {t('workouts.editor.addDayType')}
          </AddButton>
        </Section>
      </div>
      {target && targetExercise ? (
        <ExerciseDialog
          key={`${target.dayType}-${target.variant}-${target.exercise}`}
          exercise={targetExercise}
          isNew={target.exercise === null}
          path={`day_types.${target.dayType}.variants.${target.variant}.exercises.${
            target.exercise ??
            draft.dayTypes[target.dayType]?.variants[target.variant]?.exercises
              .length ??
            0
          }`}
          phases={draft.phases.map((phase) => phase.name.trim())}
          onClose={() => setTarget(null)}
          onSave={(exercise) => {
            change((next) => {
              const exercises =
                next.dayTypes[target.dayType]?.variants[target.variant]
                  ?.exercises
              if (!exercises) {
                return
              }
              if (target.exercise === null) {
                exercises.push(exercise)
              } else {
                exercises[target.exercise] = exercise
              }
            })
            setTarget(null)
          }}
        />
      ) : null}
    </IssuesContext>
  )
}

export function Section({
  title,
  text,
  children,
}: {
  title: string
  text?: string
  children: ReactNode
}) {
  return (
    <section className="space-y-3">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {text ? <p className="text-sm text-muted-foreground">{text}</p> : null}
      </div>
      {children}
    </section>
  )
}

function AddButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={disabled}
      onClick={onClick}
    >
      <Plus aria-hidden="true" />
      {children}
    </Button>
  )
}

/** A block that opens and closes; marked when something inside has a problem. */
function Collapsible({
  path,
  title,
  open,
  actions,
  children,
}: {
  path: string
  title: string
  open?: boolean
  actions?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const hasIssues = useHasIssues(path)
  return (
    <div className="relative rounded-md bg-muted/40">
      <details open={open}>
        <summary
          className={cn(
            'flex cursor-pointer list-none items-center gap-2 p-2 [&::-webkit-details-marker]:hidden',
            actions && 'pr-32',
          )}
        >
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform [details[open]>summary>&]:rotate-90"
          />
          <span className="min-w-0 flex-1 text-sm font-medium break-words">
            {title}
          </span>
          {hasIssues ? (
            <span className="text-xs text-destructive">
              {t('workouts.editor.hasProblems')}
            </span>
          ) : null}
        </summary>
        <div className="space-y-3 p-3 pt-1">{children}</div>
      </details>
      {/* Outside the summary, so a click on a button does not open or close the block. */}
      {actions ? <div className="absolute top-0 right-0">{actions}</div> : null}
    </div>
  )
}

export function IssueAt({ path }: { path: string }) {
  return <ProblemText problem={useIssue(path)} />
}

function PerWeekField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const problem = useIssue('workouts_per_week')
  return (
    <div className="space-y-1">
      <Label htmlFor="program-per-week">{t('workouts.editor.perWeek')}</Label>
      <NativeSelect
        id="program-per-week"
        value={value}
        aria-invalid={problem ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        {problem ? (
          <NativeSelectOption value={value}>—</NativeSelectOption>
        ) : null}
        {[1, 2, 3, 4, 5, 6, 7].map((count) => (
          <NativeSelectOption key={count} value={String(count)}>
            {count}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p className="text-sm text-muted-foreground">
        {t('workouts.editor.perWeekText')}
      </p>
      <ProblemText problem={problem} />
    </div>
  )
}

/** A variant's exercises as rows with their loads; a row opens the exercise dialog. */
function ExerciseList({
  path,
  exercises,
  onOpen,
  onChange,
}: {
  path: string
  exercises: ExerciseDraft[]
  onOpen: (exercise: number | null) => void
  onChange: (exercises: ExerciseDraft[]) => void
}) {
  const { t, i18n } = useTranslation()
  const empty = useIssue(`${path}.exercises`)
  return (
    <div className="space-y-2">
      <ol className="space-y-1">
        {exercises.map((exercise, index) => {
          const label =
            exercise.name.trim() ||
            t('workouts.editor.exerciseNumber', { number: index + 1 })
          const loads = exercise.loads.map((load) => {
            const parsed = loadFromDraft(load)
            return parsed
              ? (loadView(t, i18n.language, parsed).main ?? '·')
              : '?'
          })
          return (
            <ExerciseRow
              key={index}
              path={`${path}.exercises.${index}`}
              label={label}
              loads={loads.join(' → ')}
              onOpen={() => onOpen(index)}
              actions={
                <ItemActions
                  name={label}
                  index={index}
                  count={exercises.length}
                  minimum={0}
                  onMove={(to) => {
                    const next = [...exercises]
                    move(next, index, to)
                    onChange(next)
                  }}
                  onRemove={() =>
                    onChange(exercises.filter((_, other) => other !== index))
                  }
                />
              }
            />
          )
        })}
      </ol>
      <ProblemText problem={empty} />
      <AddButton
        disabled={exercises.length >= LIMITS.exercises}
        onClick={() => onOpen(null)}
      >
        {t('workouts.editor.addExercise')}
      </AddButton>
    </div>
  )
}

function ExerciseRow({
  path,
  label,
  loads,
  onOpen,
  actions,
}: {
  path: string
  label: string
  loads: string
  onOpen: () => void
  actions: ReactNode
}) {
  const { t } = useTranslation()
  const hasIssues = useHasIssues(path)
  return (
    <li className="flex items-center gap-1 rounded-md border bg-background">
      <button
        type="button"
        className="min-w-0 flex-1 p-2 text-left"
        aria-label={t('workouts.editor.openExercise', { name: label })}
        onClick={onOpen}
      >
        <span className="block font-medium break-words">{label}</span>
        <span className="block text-sm text-muted-foreground tabular-nums">
          {loads}
        </span>
        {hasIssues ? (
          <span className="block text-xs text-destructive">
            {t('workouts.editor.hasProblems')}
          </span>
        ) : null}
      </button>
      {actions}
    </li>
  )
}

/** Warmup items (or practice items) edited in place: a name, the amount and a tip. */
export function WarmupList({
  path,
  items,
  onChange,
  labels,
  max = LIMITS.warmup,
}: {
  path: string
  items: WarmupDraft[]
  onChange: (items: WarmupDraft[]) => void
  /** The list's labels; warmup ones by default. */
  labels?: { item: string; numbered: (number: number) => string; add: string }
  max?: number
}) {
  const { t } = useTranslation()
  const words = labels ?? {
    item: t('workouts.editor.warmupName'),
    numbered: (number: number) => t('workouts.editor.warmupNumber', { number }),
    add: t('workouts.editor.addWarmup'),
  }
  const setItem = (index: number, item: WarmupDraft) =>
    onChange(items.map((other, at) => (at === index ? item : other)))
  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {items.map((item, index) => {
          const itemPath = `${path}.${index}`
          const label = item.name.trim() || words.numbered(index + 1)
          return (
            <li
              key={index}
              className="space-y-2 rounded-md border bg-background p-2"
            >
              <div className="flex items-start gap-2">
                <Field
                  path={`${itemPath}.name`}
                  label={words.item}
                  hideLabel
                  maxLength={100}
                  className="flex-1"
                  value={item.name}
                  onChange={(name) => setItem(index, { ...item, name })}
                />
                <ItemActions
                  name={label}
                  index={index}
                  count={items.length}
                  minimum={0}
                  onMove={(to) => {
                    const next = [...items]
                    move(next, index, to)
                    onChange(next)
                  }}
                  onRemove={() =>
                    onChange(items.filter((_, other) => other !== index))
                  }
                />
              </div>
              <DoseFields
                path={`${itemPath}.dose`}
                value={item.dose}
                onChange={(dose) =>
                  setItem(index, { ...item, dose: { ...item.dose, ...dose } })
                }
              />
              <Field
                path={`${itemPath}.tip`}
                label={t('workouts.editor.tip')}
                maxLength={500}
                value={item.tip}
                onChange={(tip) => setItem(index, { ...item, tip })}
              />
            </li>
          )
        })}
      </ol>
      <AddButton
        disabled={items.length >= max}
        onClick={() => onChange([...items, emptyWarmup()])}
      >
        {words.add}
      </AddButton>
    </div>
  )
}
