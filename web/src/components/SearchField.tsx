import { Delete, Search } from 'lucide-react'
import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Input } from './ui/input'

/** Looks through the list under it: a filled box with a glass, what is looked for inside
 * it, and a button while there is something to clear. */
export function SearchField({
  label,
  hint,
  value,
  onChange,
  className,
}: {
  /** What is looked for: stands in the empty field and names it. */
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className={cn('grid gap-2', className)}>
      <div className="relative flex items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 size-5 text-muted-foreground"
        />
        <Input
          ref={input}
          type="search"
          aria-label={label}
          aria-describedby={hint ? id : undefined}
          placeholder={label}
          value={value}
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 bg-background pr-12 pl-11.5 [&::-webkit-search-cancel-button]:hidden"
          onChange={({ target }) => onChange(target.value)}
        />
        {value ? (
          <button
            type="button"
            aria-label={t('common.clear')}
            className="absolute right-0 grid size-12 place-items-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
            onClick={() => {
              onChange('')
              input.current?.focus()
            }}
          >
            <Delete aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>
      {hint ? (
        <p
          id={id}
          aria-live="polite"
          className="text-sm/5 text-muted-foreground"
        >
          {hint}
        </p>
      ) : null}
    </div>
  )
}
