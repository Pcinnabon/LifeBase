import { useId, type ComponentProps } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

/** A text of several lines as a row of a form (Field for one line). */
export function NoteField({
  label,
  hint,
  long,
  ...props
}: ComponentProps<'textarea'> & {
  label: string
  /** Under the line: what the text is for. */
  hint?: string
  /** A text of many screens: the field stops growing and scrolls inside. */
  long?: boolean
}) {
  const id = useId()
  return (
    <div data-slot="field" className="grid gap-2">
      <div className="relative">
        <Label
          htmlFor={id}
          className="pointer-events-none absolute top-2 left-0 z-1"
        >
          {label}
        </Label>
        <Textarea
          id={id}
          className={
            long
              ? // What scrolls up fades out before the label.
                'max-h-60 min-h-28 mask-[linear-gradient(transparent_1.625rem,black_2rem)] pt-7 pb-3'
              : 'min-h-16 pt-7 pb-3'
          }
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
        />
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm/5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
