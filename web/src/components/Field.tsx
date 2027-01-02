import * as React from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/**
 * A text field as one row: its name, the value under it and a line. The whole row can be
 * tapped. `hint` explains the field; `error` takes its place and turns the row red.
 */
export function Field({
  id: givenId,
  label,
  hint,
  error,
  className,
  inputClassName,
  prefix,
  children,
  ...props
}: Omit<React.ComponentProps<'input'>, 'prefix' | 'type'> & {
  /** Never a search or a time: those are fields of their own (SearchField, TimeField). */
  type?: 'text' | 'email' | 'date' | 'url' | 'number'
  label: string
  hint?: React.ReactNode
  error?: React.ReactNode
  inputClassName?: string
  /** A sign before the value, such as "@". */
  prefix?: string
}) {
  const ownId = React.useId()
  const id = givenId ?? ownId
  const note = error ?? hint
  return (
    <div data-slot="field" className={cn('grid gap-2', className)}>
      <div className="relative">
        <Label
          htmlFor={id}
          className="pointer-events-none absolute top-2 left-0 z-1"
        >
          {label}
        </Label>
        {prefix ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-0 text-[1.0625rem]/6 text-muted-foreground"
          >
            {prefix}
          </span>
        ) : null}
        <Input
          id={id}
          className={cn('h-16 pt-7 pb-3', prefix && 'pl-5', inputClassName)}
          aria-describedby={note ? `${id}-note` : undefined}
          {...(error ? { 'aria-invalid': true } : {})}
          {...props}
        />
        {children}
      </div>
      {note ? (
        <p
          id={`${id}-note`}
          aria-live="polite"
          className={cn(
            'text-sm/5',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}
