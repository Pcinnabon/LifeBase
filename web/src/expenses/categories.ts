import {
  Baby,
  Car,
  CarTaxiFront,
  Coffee,
  Dumbbell,
  Ellipsis,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  PawPrint,
  Plane,
  ReceiptText,
  Repeat,
  Shirt,
  ShoppingCart,
  Sparkles,
  Ticket,
  Wine,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  useListExpenseCategories,
  type ExpenseCategoryResponse,
  type ExpenseIcon,
} from '@/api/generated'

export const CATEGORY_ICONS: Record<ExpenseIcon, LucideIcon> = {
  cart: ShoppingCart,
  coffee: Coffee,
  taxi: CarTaxiFront,
  fuel: Fuel,
  car: Car,
  home: House,
  receipt: ReceiptText,
  health: HeartPulse,
  beauty: Sparkles,
  clothes: Shirt,
  ticket: Ticket,
  repeat: Repeat,
  plane: Plane,
  gift: Gift,
  wine: Wine,
  child: Baby,
  pet: PawPrint,
  study: GraduationCap,
  sport: Dumbbell,
  tools: Wrench,
  dots: Ellipsis,
}

/** The starting set: the API sends a code, the names are in the texts. */
const CODES = [
  'groceries',
  'cafes',
  'transport',
  'fuel',
  'car',
  'home',
  'bills',
  'health',
  'beauty',
  'clothes',
  'fun',
  'subscriptions',
  'travel',
  'gifts',
  'alcohol',
  'other',
] as const

export interface Category {
  id: string
  name: string
  icon: LucideIcon
  source: ExpenseCategoryResponse
}

/** The member's categories with their names in the language. */
export function useCategories() {
  const { t } = useTranslation('expenses')
  const query = useListExpenseCategories()
  const items: Category[] = (query.data?.items ?? []).map((source) => {
    const code = CODES.find((known) => known === source.code)
    return {
      id: source.id,
      name: source.name ?? (code ? t(`category.${code}`) : t('category.other')),
      icon: CATEGORY_ICONS[source.icon],
      source,
    }
  })
  return {
    query,
    items,
    /** Where cash goes: nobody knows what it was spent on. */
    other: items.find(({ source }) => source.code === 'other'),
    of: (id: string | null | undefined) =>
      items.find((category) => category.id === id),
  }
}
