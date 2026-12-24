import { Delete, Search } from 'lucide-react'
import { useRef, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

/**
 * A search field in the top bar. `cover` puts it in the place of the title on a phone;
 * without it the field is only on a wide screen, where a phone has an icon. `onClear`
 * gives a filled field a button that empties it.
 */
export function BarSearch({
  label,
  cover = false,
  onClear,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & {
  label: string
  cover?: boolean
  onClear?: () => void
}) {
  const { t } = useTranslation()
  const field = useRef<HTMLInputElement>(null)
  return (
    <label
      className={cn('page-bar-search', className)}
      data-cover={cover ? '' : undefined}
    >
      <Search aria-hidden="true" className="size-5.5 shrink-0" />
      <input
        ref={field}
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        enterKeyHint="search"
        {...props}
      />
      {onClear && props.value ? (
        <button
          type="button"
          aria-label={t('common.clear')}
          onClick={() => {
            onClear()
            // The keyboard of a phone stays open.
            field.current?.focus()
          }}
          className="-mr-3 grid size-12 shrink-0 place-items-center rounded-md outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current"
        >
          <Delete aria-hidden="true" className="size-5.5" />
        </button>
      ) : null}
    </label>
  )
}
