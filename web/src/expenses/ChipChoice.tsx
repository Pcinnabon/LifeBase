import { ChoiceChip } from '@/components/Choices'

/** One of a few short options: what to show, a period, spending or income. */
export function ChipChoice<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What is chosen, for screen readers. */
  label: string
  options: readonly { value: Value; label: string }[]
  value: Value | undefined
  onChange: (value: Value) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => (
        <ChoiceChip
          key={option.value}
          selected={option.value === value}
          onSelect={() => onChange(option.value)}
        >
          {option.label}
        </ChoiceChip>
      ))}
    </div>
  )
}
