import { useTranslation } from 'react-i18next'
import {
  useListAssistantActions,
  type AssistantActionResponse,
} from '@/api/generated'
import { Facts } from '@/expenses/Facts'
import { useMoment } from './moment'

/** So many of the latest changes stand on the page itself. */
export const SHOWN = 3

/** What the member reads about an operation of the API. */
const NAMES = {
  create_expense_transaction: 'transaction',
  update_expense_transaction: 'correction',
  add_expense_receipt: 'receipt',
  add_expense_receipts: 'receipt',
  add_expense_statement: 'statement',
  answer_expense_question: 'answer',
  undo_expense_answer: 'undo',
  update_expense_rule: 'rule',
  create_expense_category: 'newCategory',
  update_expense_category: 'category',
  update_expense_product: 'product',
  merge_expense_products: 'merge',
  delete_expense_transaction: 'deleteTransaction',
  delete_expense_receipt: 'deleteReceipt',
  delete_expense_statement: 'deleteStatement',
  delete_expense_bank: 'deleteBank',
  delete_expense_rule: 'deleteRule',
  delete_expense_category: 'deleteCategory',
} as const

const isNamed = (operation: string): operation is keyof typeof NAMES =>
  operation in NAMES

/** What an assistant has changed, and what it tried to and could not. */
export function Actions({ actions }: { actions: AssistantActionResponse[] }) {
  const { t: s } = useTranslation('assistants')
  const moment = useMoment()
  return (
    <Facts
      facts={actions.map(({ operation, status_code, created_at }) => {
        const name = s(`log.${isNamed(operation) ? NAMES[operation] : 'other'}`)
        return [
          status_code < 400 ? name : s('log.refused', { name }),
          moment(created_at),
        ]
      })}
    />
  )
}

export function ActionPage({
  connectionId,
  limit,
  offset,
}: {
  connectionId: string
  limit: number
  offset: number
}) {
  const { t: s } = useTranslation('assistants')
  const { data, error } = useListAssistantActions(connectionId, {
    limit,
    offset,
  })
  if (data) return <Actions actions={data.items} />
  return error ? (
    <p role="alert" className="py-3 text-sm/5 text-destructive">
      {s('log.failed')}
    </p>
  ) : null
}
