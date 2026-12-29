import { useTranslation } from 'react-i18next'
import type { ExpenseKind, ExpenseReview } from '@/api/generated'
import { ChoiceRow } from '@/components/Choices'

/** What the money can be, by what is asked about: the text of each answer. */
const ANSWERS = {
  out: [
    ['expense', 'choice.expense', 'choice.expenseText'],
    ['transfer', 'choice.transfer', 'choice.transferText'],
  ],
  came: [
    ['income', 'choice.income', 'choice.incomeText'],
    ['refund', 'choice.refund', 'choice.refundText'],
    ['transfer', 'choice.aside', 'choice.asideText'],
  ],
  cash: [
    ['expense', 'choice.cashAll', 'choice.cashAllText'],
    ['transfer', 'choice.cashNone', 'choice.cashNoneText'],
  ],
} as const

/** Is it spending? A transfer, money that came or cash: nothing counts until one of these
 * is chosen. */
export function KindRows({
  about,
  came,
  value,
  onChange,
  onDiffer,
}: {
  about: ExpenseReview
  /** The money came. */
  came: boolean
  value: ExpenseKind | undefined
  onChange: (kind: ExpenseKind) => void
  /** Several at once, and one answer does not suit them all. */
  onDiffer?: () => void
}) {
  const { t } = useTranslation('expenses')
  const answers = ANSWERS[about === 'cash' ? 'cash' : came ? 'came' : 'out']
  return (
    <div
      role="group"
      aria-label={t(came ? 'choice.money' : 'choice.count')}
      className="-mx-3 grid gap-1"
    >
      {answers.map(([kind, name, detail]) => (
        <ChoiceRow
          key={kind}
          selected={kind === value}
          detail={t(detail)}
          onSelect={() => onChange(kind)}
        >
          {t(name)}
        </ChoiceRow>
      ))}
      {onDiffer ? (
        <ChoiceRow
          selected={false}
          detail={t('choice.differText')}
          onSelect={onDiffer}
        >
          {t('choice.differ')}
        </ChoiceRow>
      ) : null}
    </div>
  )
}
