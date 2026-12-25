import type {
  ExpenseImportResponse,
  ExpenseStatementResponse,
} from '@/api/generated'
import { rangeText } from '@/workouts/statsFormat'
import { monthText } from './money'

function periodOf(
  first: string | null,
  last: string | null,
  language: string,
): string {
  return first && last ? rangeText(first, last, language) : ''
}

export function periodText(
  { period_first, period_last }: ExpenseStatementResponse,
  language: string,
): string {
  return periodOf(period_first, period_last, language)
}

/** "Freedom Bank · •• 1234"; a template may not say where the number is. */
function cardText(name: string, digits: string[]): string {
  const cards = digits.filter(Boolean).map((one) => `•• ${one}`)
  return [name, cards.join(', ')].filter(Boolean).join(' · ')
}

export function accountText({
  account_name,
  last_digits,
}: ExpenseStatementResponse): string {
  return cardText(account_name, [last_digits])
}

/** What the statement is known by in a list: its month, or its days when it has more. */
export function statementTitle(
  statement: ExpenseStatementResponse,
  language: string,
): string {
  const { period_first: first, period_last: last } = statement
  return first && last && first.slice(0, 7) === last.slice(0, 7)
    ? monthText(last.slice(0, 7), language)
    : periodText(statement, language) || statement.account_name
}

/** "Freedom Bank · •• 1234 · 1–31 May": the statement on the page about its upload. */
export function aboutText(
  { account_name, last_digits, first, last }: ExpenseImportResponse,
  language: string,
): string {
  return [cardText(account_name, last_digits), periodOf(first, last, language)]
    .filter(Boolean)
    .join(' · ')
}
