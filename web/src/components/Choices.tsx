import type { LucideIcon } from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import { TickIcon } from '@/components/TickIcon'
import { cn } from '@/lib/utils'

/** The colour of a chosen option spreads from the point of the tap to the farthest corner:
 * remember both. The animation itself is in index.css (`option-fill`). */
function fillFrom(event: MouseEvent<HTMLElement>) {
  const option = event.currentTarget
  // The one that is chosen already has its colour.
  if (option.getAttribute('aria-pressed') === 'true') return
  const { left, top, width, height } = option.getBoundingClientRect()
  // A key press has no point: the colour spreads from the middle.
  const x = event.detail ? event.clientX - left : width / 2
  const y = event.detail ? event.clientY - top : height / 2
  const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
  option.style.setProperty('--x', `${Math.round(x)}px`)
  option.style.setProperty('--y', `${Math.round(y)}px`)
  option.style.setProperty('--reach', `${Math.ceil(reach)}px`)
  option.dataset.fill = ''
}

const CHIP =
  'items-center rounded-md font-semibold transition-[scale,filter] duration-(--duration-press) ease-standard outline-none select-none hover:brightness-[0.96] active:scale-y-[0.95833] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:pointer-events-none'
/** Only the words of the chosen one fade into their colour: the others would lag behind the
 * page when it changes its theme. */
const OPTION = cn(
  CHIP,
  'option-fill aria-pressed:transition-[color,scale,filter]',
)

export interface Choice<Value extends string> {
  value: Value
  label: string
  /** Shown where there is room for it. */
  icon?: LucideIcon
}

/** One of a few options side by side: a language, a theme, a period. The chosen one is
 * filled with the tone and has a tick (four and more have no room for it), the others
 * are plain text. */
export function Choices<Value extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: {
  /** What is chosen, for screen readers. */
  label: string
  options: readonly Choice<Value>[]
  value: Value | undefined
  onChange: (value: Value) => void
  disabled?: boolean
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        '@container/choices grid auto-cols-fr grid-flow-col gap-2',
        className,
      )}
    >
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          disabled={disabled}
          onClick={(event) => {
            fillFrom(event)
            onChange(option)
          }}
          className={cn(
            OPTION,
            'flex h-12 min-w-0 justify-center gap-1.5 px-1 text-sm',
          )}
        >
          {Icon ? (
            <Icon
              aria-hidden="true"
              className="hidden size-5 shrink-0 @md/choices:block"
            />
          ) : null}
          <span className="truncate">{text}</span>
          {options.length <= 3 ? (
            <span
              className={cn(
                'option-tick shrink-0',
                // Three words need the room of the tick in a narrow column.
                options.length === 3 && 'hidden @min-[19rem]/choices:block',
              )}
            >
              <TickIcon drawn={option === value} className="size-4.5" />
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

/** One of many options, side by side in as many rows as they need: a genre, a label, an
 * order. Not chosen it is plain text; `chosen` replaces the tone with other colours. */
export function ChoiceChip({
  selected,
  onSelect,
  chosen = 'bg-tone text-on-tone',
  disabled,
  children,
}: {
  selected: boolean
  onSelect: () => void
  chosen?: string
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        CHIP,
        'min-h-10 max-w-full px-3.5 py-2 text-left text-sm/5 break-words',
        selected && chosen,
      )}
    >
      {children}
    </button>
  )
}

/** One option of a list in a window: a row with an explanation under its name. */
export function ChoiceRow({
  selected,
  onSelect,
  detail,
  disabled,
  children,
}: {
  selected: boolean
  onSelect: () => void
  detail?: ReactNode
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={(event) => {
        fillFrom(event)
        onSelect()
      }}
      className={cn(
        OPTION,
        'group/choice flex min-h-13 w-full justify-between gap-3 px-3 py-2 text-left',
      )}
    >
      <span className="min-w-0 break-words">
        {children}
        {detail ? (
          <small className="mt-0.5 block text-sm/5 font-normal text-muted-foreground group-aria-pressed/choice:text-inherit">
            {detail}
          </small>
        ) : null}
      </span>
      <TickIcon drawn={selected} className="size-4.5 shrink-0" />
    </button>
  )
}
