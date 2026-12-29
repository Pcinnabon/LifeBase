import { useTranslation } from 'react-i18next'
import type { ExpenseKind, ExpenseSuggestion } from '@/api/generated'
import { sameName } from '@/components/names'
import { SuggestField } from '@/components/SuggestField'
import type { useSuggestions } from './useSuggestions'

const NAME_MAX = 200

/** Where a manual transaction was and what for. One of them is enough. */
export function WhereWhat({
  kind,
  suggestions: { places, items, loaded },
  place,
  item,
  onPlace,
  onItem,
  missing,
}: {
  kind: ExpenseKind
  suggestions: ReturnType<typeof useSuggestions>
  place: string
  item: string
  onPlace: (value: string) => void
  onItem: (value: string) => void
  /** Neither is given, and it is time to say so. */
  missing: boolean
}) {
  const { t } = useTranslation('expenses')
  const income = kind === 'income'
  const hint = (known: ExpenseSuggestion[], value: string) =>
    loaded && value.trim() && !sameName(known, value)
      ? t('manual.new')
      : undefined
  return (
    <>
      <SuggestField
        label={t(income ? 'manual.whatFor' : 'manual.what')}
        names={items.map(({ name }) => name)}
        value={item}
        maxLength={NAME_MAX}
        hint={hint(items, item)}
        error={missing ? t('manual.nothing') : undefined}
        onChange={onItem}
      />
      <SuggestField
        label={t(income ? 'manual.from' : 'manual.where')}
        names={places.map(({ name }) => name)}
        value={place}
        maxLength={NAME_MAX}
        hint={hint(places, place) ?? t('manual.optional')}
        onChange={onPlace}
      />
    </>
  )
}
