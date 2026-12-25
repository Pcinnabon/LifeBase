import {
  ArrowDownToLine,
  ArrowLeftRight,
  CircleQuestionMark,
  Undo2,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ExpenseTransactionResponse } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { useCategories } from './categories'
import { moneyText } from './money'

/** One operation: what it was, its category and the sum. */
export function TransactionRow({
  transaction,
  extra,
  onOpen,
}: {
  transaction: ExpenseTransactionResponse
  /** Before the category, for example the day. */
  extra?: string
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation('expenses')
  const category = useCategories().of(transaction.category_id)
  const { kind, review, items_count: count = 0 } = transaction
  let icon: LucideIcon = category?.icon ?? CircleQuestionMark
  if (review) icon = CircleQuestionMark
  else if (kind === 'transfer') icon = ArrowLeftRight
  else if (kind === 'income') icon = ArrowDownToLine
  else if (kind === 'refund' && !category) icon = Undo2
  const what =
    kind === 'expense' || (kind === 'refund' && category)
      ? (category?.name ?? t('category.none'))
      : t(`kind.${kind}`)
  const detail = [
    extra,
    transaction.item === transaction.name ? null : transaction.item,
    review ? t('row.review') : what,
    count > 0 ? t('row.items', { count }) : null,
    transaction.pending ? t('row.pending') : null,
  ]
  return (
    <RowButton
      icon={icon}
      title={transaction.name}
      detail={detail.filter(Boolean).join(' · ')}
      value={
        <b
          className={
            kind === 'transfer'
              ? 'text-base font-medium'
              : 'text-base font-semibold text-foreground'
          }
        >
          {moneyText(
            transaction.amount_minor,
            transaction.currency,
            i18n.language,
            { signed: true },
          )}
        </b>
      }
      end={null}
      aria-haspopup="dialog"
      onClick={onOpen}
    />
  )
}
