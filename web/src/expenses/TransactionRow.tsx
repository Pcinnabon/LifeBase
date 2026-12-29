import { ArrowLeftRight, Plus, Tag, Undo2, type LucideIcon } from 'lucide-react'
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
  let icon: LucideIcon = category?.icon ?? Tag
  if (kind === 'transfer') icon = ArrowLeftRight
  else if (kind === 'income') icon = Plus
  else if (kind === 'refund' && !category) icon = Undo2
  let what = category?.name ?? t('category.none')
  if (kind === 'transfer') what = t(review ? 'kind.transfer' : 'row.aside')
  else if (kind === 'income' || !category) {
    what = kind === 'expense' ? t('category.none') : t(`kind.${kind}`)
  }
  const { found_product: found } = transaction
  const detail = found
    ? [extra, t('row.found', { name: found })]
    : [
        extra,
        transaction.item === transaction.name ? null : transaction.item,
        what,
        review ? t('row.review') : null,
        count > 0 ? t('row.items', { count }) : null,
        transaction.cash && transaction.source === 'manual'
          ? t('row.cash')
          : null,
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
              : kind === 'income'
                ? 'text-base font-semibold text-on-label-green-container'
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
