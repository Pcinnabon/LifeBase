import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { PERIODS, type Period } from './statsFormat'

interface PeriodPickerProps {
  value: Period
  onChange: (value: Period) => void
}

/** Buttons that choose a statistics period. */
export function PeriodPicker({ value, onChange }: PeriodPickerProps) {
  const { t } = useTranslation()
  return (
    <div
      role="group"
      aria-label={t('workouts.periodLabel')}
      className="flex flex-wrap gap-2"
    >
      {PERIODS.map((period) => (
        <Button
          key={period}
          size="sm"
          variant={period === value ? 'default' : 'outline'}
          aria-pressed={period === value}
          onClick={() => onChange(period)}
        >
          {t(`workouts.periods.${period}`)}
        </Button>
      ))}
    </div>
  )
}
