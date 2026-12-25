import { useTranslation } from 'react-i18next'
import { ChoiceChip } from '@/components/Choices'
import { useCategories } from './categories'

/** One category of the member's, in one tap. */
export function CategoryChips({
  value,
  onChange,
  none,
}: {
  value: string | null
  onChange: (id: string | null) => void
  /** Offers to choose none, in these words. */
  none?: string
}) {
  const { t } = useTranslation('expenses')
  const { items } = useCategories()
  return (
    <div
      role="group"
      aria-label={t('fields.category')}
      className="-mx-2 flex flex-wrap gap-1"
    >
      {none ? (
        <ChoiceChip selected={value === null} onSelect={() => onChange(null)}>
          {none}
        </ChoiceChip>
      ) : null}
      {items.map(({ id, name, icon: Icon }) => (
        <ChoiceChip
          key={id}
          selected={id === value}
          onSelect={() => onChange(id)}
        >
          <span className="inline-flex items-center gap-2">
            <Icon aria-hidden="true" className="size-4.5 shrink-0" />
            {name}
          </span>
        </ChoiceChip>
      ))}
    </div>
  )
}
