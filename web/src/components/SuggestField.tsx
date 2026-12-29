import { useId, useState, type ComponentProps, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { Field } from './Field'
import { plain } from './names'

const SHOWN = 5

/** The ones that begin with the words first, then the ones that hold them. */
function matching(names: readonly string[], text: string): string[] {
  const typed = plain(text)
  const begin = names.filter((name) => plain(name).startsWith(typed))
  const hold = names.filter(
    (name) => !begin.includes(name) && plain(name).includes(typed),
  )
  return [...begin, ...hold].slice(0, SHOWN)
}

/** A field that offers what was written before. Anything else can be typed as well. */
export function SuggestField({
  names,
  value,
  onChange,
  onBlur,
  ...props
}: Omit<ComponentProps<typeof Field>, 'onChange' | 'value'> & {
  /** Everything to offer, the most used first. */
  names: readonly string[]
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const found = open ? matching(names, value) : []
  // Nothing to offer when the only one is what stands in the field.
  const shown = found.length === 1 && found[0] === value.trim() ? [] : found
  const isOpen = shown.length > 0
  const show = (next: boolean) => {
    setOpen(next)
    setActive(-1)
  }
  const choose = (name: string) => {
    onChange(name)
    show(false)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step) {
      event.preventDefault()
      if (isOpen) {
        // The field itself is between the last one and the first.
        const places = shown.length + 1
        setActive(((active + 1 + step + places) % places) - 1)
      } else {
        show(true)
      }
    } else if (event.key === 'Enter' && isOpen && active >= 0) {
      event.preventDefault()
      choose(shown[active])
    }
  }
  return (
    <Field
      {...props}
      value={value}
      autoComplete="off"
      role="combobox"
      aria-autocomplete="list"
      aria-expanded={isOpen}
      aria-controls={isOpen ? id : undefined}
      aria-activedescendant={
        isOpen && active >= 0 ? `${id}-${active}` : undefined
      }
      onChange={({ target }) => {
        onChange(target.value)
        show(true)
      }}
      onFocus={() => show(true)}
      onClick={() => setOpen(true)}
      onBlur={(event) => {
        show(false)
        onBlur?.(event)
      }}
      onKeyDown={onKeyDown}
    >
      {isOpen ? (
        <ul
          id={id}
          role="listbox"
          aria-label={props.label}
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl bg-popover p-1 text-popover-foreground shadow-[0_2px_14px_#0000001f]"
          // The field keeps the focus, so the list does not go before the tap.
          onMouseDown={(event) => event.preventDefault()}
        >
          {shown.map((name, index) => (
            <li
              key={name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              className={cn(
                'flex min-h-11 cursor-pointer items-center rounded-md px-3 py-2 text-base/5.5 break-words hover:bg-muted',
                index === active && 'bg-muted',
              )}
              onClick={() => choose(name)}
            >
              <span className="min-w-0">{name}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </Field>
  )
}
