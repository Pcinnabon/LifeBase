import { useTranslation } from 'react-i18next'
import {
  useListAssistantActions,
  type AssistantActionResponse,
} from '@/api/generated'
import { Facts } from '@/expenses/Facts'
import { useMoment } from './moment'

/** So many of the latest changes stand on the page itself. */
export const SHOWN = 3

/** What the member reads about an operation of the API, or about what a tool did with it
 * when that says more (`give_to_friend`, `switch_section_on`). */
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
  create_plan_item: 'planItem',
  update_plan_item: 'planChange',
  arrange_plan_day: 'planChange',
  postpone_plan_item: 'planChange',
  finish_plan_item: 'planMark',
  reopen_plan_item: 'planMark',
  skip_plan_item: 'planMark',
  plan_title: 'planTitle',
  answer_plan_item: 'planAnswer',
  put_plan_hours: 'planHours',
  create_plan_chain: 'planChain',
  put_plan_chain: 'planChain',
  delete_plan_item: 'deletePlanItem',
  delete_plan_chain: 'deletePlanChain',
  create_errand: 'errand',
  create_errands: 'errand',
  update_errand: 'errandChange',
  move_errand: 'errandChange',
  finish_errand: 'errandMark',
  skip_errand: 'errandMark',
  reopen_errand: 'errandMark',
  tick_errand_step: 'errandMark',
  accept_errand: 'errandAnswer',
  decline_errand: 'errandAnswer',
  create_errand_label: 'errandLabel',
  update_errand_label: 'errandLabel',
  create_errand_template: 'errandTemplate',
  update_errand_template: 'errandTemplate',
  delete_errand: 'deleteErrand',
  delete_errand_label: 'deleteErrandLabel',
  delete_errand_template: 'deleteErrandTemplate',
  create_stock_item: 'homeItem',
  put_away_scanned: 'homeItem',
  update_stock_item: 'homeItemChange',
  update_stock_movement: 'homeItemChange',
  link_stock_barcode: 'homeItemChange',
  unlink_stock_barcode: 'homeItemChange',
  change_stock_item: 'homeAmount',
  check_stock_item: 'homeAmount',
  delete_stock_movement: 'homeAmount',
  create_storage_category: 'homeCategory',
  update_storage_category: 'homeCategory',
  import_storage_receipts: 'homeReceipts',
  answer_storage_receipts: 'homeReceipts',
  reopen_storage_receipt_row: 'homeReceipts',
  add_to_shopping_list: 'homeShopping',
  mark_shopping_row: 'homeShopping',
  finish_shopping: 'homeShopping',
  create_storage_order: 'homeOrder',
  update_storage_order: 'homeOrder',
  receive_storage_order: 'homeOrder',
  add_recipes: 'homeRecipes',
  create_meal: 'homeMenu',
  update_meal: 'homeMenu',
  delete_meal: 'homeMenu',
  cook_meal: 'homeMenu',
  uncook_meal: 'homeMenu',
  delete_stock_item: 'deleteHomeItem',
  delete_storage_category: 'deleteHomeCategory',
  delete_storage_rule: 'deleteHomeRule',
  delete_storage_order: 'deleteHomeOrder',
  delete_recipe: 'deleteRecipe',
  start_program: 'program',
  update_program: 'programChange',
  keep_program: 'programChange',
  archive_program: 'programChange',
  restore_program: 'programChange',
  start_workout: 'workout',
  update_workout_session: 'workout',
  mark_workout_sets: 'workout',
  mark_missed_days: 'missedDays',
  delete_program: 'deleteProgram',
  delete_workout_session: 'deleteWorkout',
  put_body_weight: 'weight',
  put_body_weight_goal: 'weightGoal',
  delete_body_weight: 'deleteWeight',
  delete_body_weight_goal: 'deleteWeightGoal',
  create_watchlist: 'watchlist',
  update_watchlist: 'watchlist',
  create_title: 'movie',
  update_title: 'movieChange',
  rate_title: 'movieRating',
  remove_title_rating: 'movieRating',
  create_watchlist_label: 'movieLabel',
  update_label: 'movieLabel',
  delete_watchlist: 'deleteWatchlist',
  delete_title: 'deleteMovie',
  delete_label: 'deleteMovieLabel',
  give_to_friend: 'toFriend',
  switch_section_on: 'sectionOn',
  switch_section_off: 'sectionOff',
  update_reminder: 'reminder',
  reset_reminder: 'reminder',
  send_feedback: 'feedback',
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
