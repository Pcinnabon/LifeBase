import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useDeleteExpenseRule,
  useListExpenseTransactions,
  useUpdateExpenseRule,
  type ExpenseKind,
  type ExpenseRuleResponse,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { GuardedSheet } from '@/components/GuardedSheet'
import { Skeleton } from '@/components/Skeleton'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { useCategories } from './categories'
import { CategoryChips } from './CategoryChips'
import { KindRows } from './KindRows'
import { PastDialog } from './PastDialog'
import { PickTitle } from './PickTitle'
import { Transfers } from './Transfers'
import { useRefreshExpenses } from './useRefreshExpenses'

/** As many as one page of the list can have. */
const LATEST = 100

/** One answer: it can be changed, not only forgotten. */
export function RuleSheet({
  rule,
  rule: { id: ruleId, about, name, settled = 0 },
  today,
  onClose,
}: {
  rule: ExpenseRuleResponse
  today: string
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const { of, other } = useCategories()
  const [kind, setKind] = useState<ExpenseKind>(rule.kind)
  const [category, setCategory] = useState(rule.category_id)
  const [step, setStep] = useState<'past' | 'forget' | null>(null)
  const counted = kind === 'expense' || kind === 'refund'
  // A shop is asked what it sells; only one that is not spending can become it again.
  const isShop = about === 'merchant' && rule.kind === 'expense'
  const chosen = counted
    ? (category ?? (about === 'cash' ? (other?.id ?? null) : null))
    : null
  const changed =
    kind !== rule.kind || (counted && category !== rule.category_id)
  const canSave =
    changed && (!counted || about === 'merchant' || chosen !== null)

  const update = useUpdateExpenseRule({
    mutation: {
      onSuccess: ({ updated }) => {
        onClose()
        showToast({
          text:
            updated === 0
              ? s('sheet.saved')
              : isShop
                ? s('rules.changed', { count: updated })
                : s('rules.changedOther', { count: updated }),
          section: 'expenses',
        })
        return refresh()
      },
    },
  })
  const forget = useDeleteExpenseRule({
    mutation: {
      onSuccess: () => {
        onClose()
        return refresh()
      },
    },
  })
  const save = (past: boolean) =>
    update.mutate({ ruleId, data: { kind, category_id: chosen, past } })
  const submit = () => {
    if (!canSave) return
    if (settled > 0) setStep('past')
    else save(false)
  }
  return (
    <GuardedSheet
      changed={changed}
      text={s('rules.unsaved')}
      canSave={canSave}
      saving={update.isPending || forget.isPending}
      onSave={submit}
      onClose={onClose}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="grid gap-1">
          <DialogTitle>{name}</DialogTitle>
          <p className="text-sm/5 text-muted-foreground">
            {[
              s('rules.given', {
                day: pastDayText(
                  rule.answered_at.slice(0, 10),
                  today,
                  i18n.language,
                ),
              }),
              settled > 0 ? s('rules.settled', { count: settled }) : null,
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
        </div>
        {about === 'merchant' ? null : <Held about={rule.key} today={today} />}
        {isShop ? null : (
          <KindRows
            about={about}
            came={about === 'sender' || rule.kind === 'income'}
            value={kind}
            onChange={setKind}
          />
        )}
        {counted ? (
          <>
            <PickTitle>{s('fields.category')}</PickTitle>
            <CategoryChips
              none={about === 'merchant' ? s('category.none') : undefined}
              value={chosen}
              onChange={setCategory}
            />
          </>
        ) : null}
        {update.error && step === null ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, update.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            disabled={!online || !canSave}
            pending={update.isPending}
            onClick={submit}
          >
            {t('common.save')}
          </Button>
          <Button
            variant="destructive"
            disabled={!online || update.isPending}
            onClick={() => setStep('forget')}
          >
            {s('rules.forgetOpen')}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost" disabled={update.isPending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </div>
      {step === 'past' ? (
        <PastDialog
          name={name}
          from={isShop ? of(rule.category_id)?.name : undefined}
          to={isShop ? of(chosen)?.name : undefined}
          count={settled}
          pending={update.isPending}
          error={update.error}
          onSave={save}
          onClose={() => {
            update.reset()
            setStep(null)
          }}
        />
      ) : null}
      <ConfirmDialog
        open={step === 'forget'}
        onOpenChange={() => setStep(null)}
        title={s('rules.forgetTitle', { name })}
        text={s('rules.forgetText')}
        confirm={s('rules.forget')}
        pending={forget.isPending}
        error={forget.error}
        onConfirm={() => forget.mutate({ ruleId })}
      />
    </GuardedSheet>
  )
}

/** The transfers an answer is about, in the words of the bank: a short name does not say
 * who it was. */
function Held({ about, today }: { about: string; today: string }) {
  const { t } = useTranslation()
  const list = useListExpenseTransactions({
    key: about,
    limit: LATEST,
    offset: 0,
  })
  if (list.data) {
    const { items } = list.data
    return items.length > 0 ? (
      <Transfers
        transactions={items}
        currency={items[0].currency}
        today={today}
      />
    ) : null
  }
  return list.isError ? (
    <p role="alert" className="text-sm text-destructive">
      {errorMessage(t, list.error)}
    </p>
  ) : (
    <Skeleton shape="rows" count={1} />
  )
}
