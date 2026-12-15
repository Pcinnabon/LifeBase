import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import type { DoseDraft, Problem } from './draft'
import { useIssue } from './issues'

export function ProblemText({
  id,
  problem,
}: {
  id?: string
  problem: Problem | undefined
}) {
  const { t } = useTranslation()
  if (!problem) {
    return null
  }
  return (
    <p id={id} className="text-sm text-destructive">
      {t(`workouts.editor.problem.${problem}`)}
    </p>
  )
}

/** A labelled text or number field with its problem under it. */
export function Field({
  path,
  label,
  value,
  onChange,
  maxLength,
  numeric,
  multiline,
  className,
  hideLabel,
}: {
  path: string
  label: string
  value: string
  onChange: (value: string) => void
  maxLength?: number
  numeric?: 'numeric' | 'decimal'
  multiline?: boolean
  className?: string
  hideLabel?: boolean
}) {
  const id = useId()
  const problem = useIssue(path)
  const shared = {
    id,
    value,
    maxLength,
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': problem ? `${id}-problem` : undefined,
  }
  return (
    <div className={cn('space-y-1', className)}>
      <Label
        htmlFor={id}
        className={cn(numeric && 'text-xs', hideLabel && 'sr-only')}
      >
        {label}
      </Label>
      {multiline ? (
        <Textarea
          {...shared}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          {...shared}
          inputMode={numeric}
          placeholder={hideLabel ? label : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <ProblemText id={`${id}-problem`} problem={problem} />
    </div>
  )
}

export function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-2 pb-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  )
}

/** The amount of an exercise or a warmup item: reps, time, weight, per side, a note.
 * `children` adds fields before them (the sets of a load). */
export function DoseFields({
  path,
  value,
  onChange,
  children,
  after,
}: {
  path: string
  value: DoseDraft
  onChange: (change: Partial<DoseDraft>) => void
  children?: ReactNode
  after?: ReactNode
}) {
  const { t } = useTranslation()
  const amount = useIssue(path)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        {children}
        <Field
          path={`${path}.reps_min`}
          label={t('workouts.editor.repsMin')}
          numeric="numeric"
          className="w-20"
          value={value.repsMin}
          onChange={(repsMin) => onChange({ repsMin })}
        />
        <Field
          path={`${path}.reps_max`}
          label={t('workouts.editor.repsMax')}
          numeric="numeric"
          className="w-20"
          value={value.repsMax}
          onChange={(repsMax) => onChange({ repsMax })}
        />
        <Field
          path={`${path}.duration_seconds`}
          label={t('workouts.editor.seconds')}
          numeric="numeric"
          className="w-20"
          value={value.seconds}
          onChange={(seconds) => onChange({ seconds })}
        />
        <Field
          path={`${path}.weight_kg`}
          label={t('workouts.editor.weight')}
          numeric="decimal"
          className="w-20"
          value={value.weight}
          onChange={(weight) => onChange({ weight })}
        />
        {after}
        <CheckField
          label={t('workouts.editor.perSide')}
          checked={value.perSide}
          onChange={(perSide) => onChange({ perSide })}
        />
      </div>
      <Field
        path={`${path}.note`}
        label={t('workouts.editor.note')}
        maxLength={100}
        value={value.note}
        onChange={(note) => onChange({ note })}
      />
      <ProblemText problem={amount} />
    </div>
  )
}

/** Move up, move down and remove buttons of an item in a list. */
export function ItemActions({
  name,
  index,
  count,
  minimum,
  onMove,
  onRemove,
}: {
  /** The item as people read it, for the buttons' labels. */
  name: string
  index: number
  count: number
  /** The list keeps at least this many items. */
  minimum: number
  onMove: (to: number) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={index === 0}
        aria-label={t('workouts.editor.moveUp', { name })}
        onClick={() => onMove(index - 1)}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={index === count - 1}
        aria-label={t('workouts.editor.moveDown', { name })}
        onClick={() => onMove(index + 1)}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={count <= minimum}
        aria-label={t('workouts.editor.remove', { name })}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  )
}
