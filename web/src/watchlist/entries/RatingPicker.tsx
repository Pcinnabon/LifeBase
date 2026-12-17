import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { ratingClasses } from './colors'

/**
 * Ten buttons, 1 to 10, all neutral until a rating is chosen; then the buttons from 1
 * up to the rating light up one after another. `tint` colours them all in the chosen
 * rating's colour or each in its own. Choosing the current rating again clears it.
 */
export function RatingPicker({
  value,
  onChange,
  label,
  tint = 'chosen',
}: {
  value: number | null
  onChange: (rating: number | null) => void
  label: string
  tint?: 'chosen' | 'own'
}) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={label} className="grid grid-cols-10 gap-1">
      {Array.from({ length: 10 }, (_, index) => index + 1).map((rating) => {
        const chosen = value === rating
        const lit = value !== null && rating <= value
        return (
          <button
            key={rating}
            type="button"
            aria-pressed={chosen}
            aria-label={t('entries.sheet.rate', { rating })}
            onClick={() => onChange(chosen ? null : rating)}
            className={cn(
              'h-10 rounded-md text-sm font-semibold tabular-nums transition-[background-color,color,scale] duration-(--duration-fast) ease-standard focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.95]',
              lit
                ? ratingClasses(tint === 'own' ? rating : (value ?? rating))
                : 'bg-muted text-muted-foreground hover:bg-[color-mix(in_oklch,var(--rating-hover)_30%,var(--muted))]',
            )}
            // Hovering tints a button in its own rating's colour. Lighting up runs
            // from 1 upwards and starts at once; going dark happens at once.
            style={{
              '--rating-hover': `var(--rating-${rating})`,
              transitionDelay: lit
                ? `calc(${rating - 1} * var(--stagger) * 0.5)`
                : '0ms',
            }}
          >
            {rating}
          </button>
        )
      })}
    </div>
  )
}
