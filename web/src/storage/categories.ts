import {
  Beef,
  Croissant,
  CupSoda,
  Milk,
  Package,
  Salad,
  Snowflake,
  SprayCan,
  Wheat,
  Bath,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  useListStorageCategories,
  type StorageCategoryResponse,
} from '@/api/generated'

/** The starting set: the API sends codes, the names are in the texts. */
const ICONS = {
  dairy: Milk,
  meat: Beef,
  produce: Salad,
  bakery: Croissant,
  grocery: Wheat,
  drinks: CupSoda,
  frozen: Snowflake,
  cleaning: SprayCan,
  hygiene: Bath,
} satisfies Record<string, LucideIcon>

type Code = keyof typeof ICONS
const isCode = (code: string | null): code is Code =>
  code !== null && code in ICONS

export interface Category {
  id: string
  name: string
  icon: LucideIcon
}

/** The categories of the household with their names in the language. */
export function useCategories() {
  const { t } = useTranslation('storage')
  const query = useListStorageCategories()
  const named = ({ id, code, name }: StorageCategoryResponse): Category => ({
    id,
    name: name ?? (isCode(code) ? t(`category.${code}`) : ''),
    icon: isCode(code) ? ICONS[code] : Package,
  })
  const categories = (query.data?.items ?? []).map(named)
  return {
    query,
    categories,
    of: (id: string | null) => categories.find((one) => one.id === id),
  }
}
