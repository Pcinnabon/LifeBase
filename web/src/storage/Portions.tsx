import { Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

const MAX_PORTIONS = 50

/** For how many people this time: everybody eats differently every day. */
export function Portions({
  value,
  onChange,
  disabled = false,
}: {
  value: number
  onChange: (portions: number) => void
  disabled?: boolean
}) {
  const { t } = useTranslation('storage')
  return (
    <div
      role="group"
      aria-label={t('menu.portionsLabel')}
      className="flex items-center justify-between gap-3"
    >
      <span className="font-medium">{t('menu.portionsLabel')}</span>
      <span className="flex items-center gap-1">
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={t('menu.fewer')}
          disabled={disabled || value <= 1}
          onClick={() => onChange(value - 1)}
        >
          <Minus />
        </Button>
        <b
          aria-live="polite"
          className="min-w-10 text-center text-lg font-bold tabular-nums"
        >
          {value}
        </b>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={t('menu.more')}
          disabled={disabled || value >= MAX_PORTIONS}
          onClick={() => onChange(value + 1)}
        >
          <Plus />
        </Button>
      </span>
    </div>
  )
}
