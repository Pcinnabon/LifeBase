import { useId, type ComponentProps } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

/** A text of several lines as a row of a form (Field for one line). */
export function NoteField({
  label,
  hint,
  ...props
}: ComponentProps<'textarea'> & {
  label: string
  /** Under the line: what the text is for. */
  hint?: string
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
          // A long text scrolls under the label, so it fades out there.
          className="mask-[linear-gradient(transparent_1.5rem,black_1.75rem)] min-h-16 pt-7 pb-3"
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
