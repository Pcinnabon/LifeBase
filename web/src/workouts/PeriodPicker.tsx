import { useTranslation } from 'react-i18next'
import { Choices } from '@/components/Choices'
import { PERIODS, type Period } from './statsFormat'

interface PeriodPickerProps {
  value: Period
  onChange: (value: Period) => void
}

/** Buttons that choose a statistics period. */
export function PeriodPicker({ value, onChange }: PeriodPickerProps) {
  const { t } = useTranslation()
  return (
    <Choices
      label={t('workouts.periodLabel')}
      options={PERIODS.map((period) => ({
        value: period,
        label: t(`workouts.periods.${period}`),
      }))}
      value={value}
      onChange={onChange}
    />
  )
}
