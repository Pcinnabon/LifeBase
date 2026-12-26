import { useTranslation } from 'react-i18next'
import { ChoiceChip } from '@/components/Choices'
import { useCategories } from './categories'

/** One category, in one tap; a second tap takes it back. */
export function CategoryChips({
  value,
  onChange,
}: {
  value: string | null
  onChange: (id: string | null) => void
}) {
  const { t } = useTranslation('storage')
  const { categories } = useCategories()
  const label = t('item.category')
  return (
    <div>
      <p className="pb-1 text-sm/5 text-muted-foreground">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="-mx-2 flex flex-wrap gap-1"
      >
        {categories.map(({ id, name, icon: Icon }) => (
          <ChoiceChip
            key={id}
            selected={id === value}
            onSelect={() => onChange(id === value ? null : id)}
          >
            <span className="inline-flex items-center gap-2">
              <Icon aria-hidden="true" className="size-4.5 shrink-0" />
              {name}
            </span>
          </ChoiceChip>
        ))}
      </div>
    </div>
  )
}
