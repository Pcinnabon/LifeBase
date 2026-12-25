import type { ExpenseStatementResponse } from '@/api/generated'
import { rangeText } from '@/workouts/statsFormat'

export function periodText(
  { period_first: first, period_last: last }: ExpenseStatementResponse,
  language: string,
) {
  return first && last ? rangeText(first, last, language) : ''
}

/** "Freedom Bank · 1234"; a template may not say where the number is. */
export function accountText({
  account_name: name,
  last_digits: digits,
}: ExpenseStatementResponse) {
  return [name, digits].filter(Boolean).join(' · ')
}
