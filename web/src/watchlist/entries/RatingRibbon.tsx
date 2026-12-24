import { useTranslation } from 'react-i18next'
import '../watchlist.css'
import { scoreStyle } from './colors'

/** Ten numbers, 1 to 10, each in its own soft colour; the chosen one is filled. */
export function RatingRibbon({
  value,
  onChange,
  label,
  disabled = false,
}: {
  value: number | null
  onChange: (rating: number) => void
  label: string
  disabled?: boolean
}) {
  const { t } = useTranslation('watchlist')
  return (
    <div role="group" aria-label={label} className="rating-ribbon">
      {Array.from({ length: 10 }, (_, index) => index + 1).map((rating) => (
        <button
          key={rating}
          type="button"
          style={scoreStyle(rating)}
          aria-pressed={value === rating}
          aria-label={t('card.rate', { rating })}
          disabled={disabled}
          onClick={() => {
            if (rating !== value) onChange(rating)
          }}
        >
          {rating}
        </button>
      ))}
    </div>
  )
}
