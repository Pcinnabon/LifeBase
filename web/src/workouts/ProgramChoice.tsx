import { useTranslation } from 'react-i18next'
import { ChoiceChip, Choices } from '@/components/Choices'

const ALL = 'all'

/** All programs or one of them. Two names fit side by side, more take several rows; with
 * a single program there is nothing to choose. */
export function ProgramChoice({
  programs,
  value,
  onChange,
}: {
  programs: readonly { id: string; name: string }[]
  /** Null for all. */
  value: string | null
  onChange: (programId: string | null) => void
}) {
  const { t } = useTranslation('workouts')
  if (programs.length < 2) return null
  const label = t('stats.program')
  const all = { value: ALL, label: t('stats.all') }
  const options = [
    all,
    ...programs.map(({ id, name }) => ({ value: id, label: name })),
  ]
  const choose = (chosen: string) => onChange(chosen === ALL ? null : chosen)
  if (options.length <= 3) {
    return (
      <Choices
        label={label}
        options={options}
        value={value ?? ALL}
        onChange={choose}
      />
    )
  }
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <ChoiceChip
          key={option.value}
          selected={option.value === (value ?? ALL)}
          onSelect={() => choose(option.value)}
        >
          {option.label}
        </ChoiceChip>
      ))}
    </div>
  )
}
