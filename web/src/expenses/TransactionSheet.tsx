import { useState, type ComponentProps, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import {
  useDeleteExpenseReceipt,
  useDeleteExpenseTransaction,
  useGetExpenseTransaction,
  useUpdateExpenseTransaction,
  type ExpenseKind,
  type ExpenseTransactionDetails,
  type ExpenseTransactionUpdate,
} from '@/api/generated'
import { Row, RowButton } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { NoteField } from '@/components/NoteField'
import { Skeleton } from '@/components/Skeleton'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { sellerAddress } from './addresses'
import { CategoryChips } from './CategoryChips'
import { moneyText, quantityText } from './money'
import { Remember } from './Remember'
import { useMoneyInput } from './useMoneyInput'
import { useRefreshExpenses } from './useRefreshExpenses'
import { useSuggestions } from './useSuggestions'
import { WhereWhat } from './WhereWhat'

const NAME_MAX = 200
const NOTE_MAX = 500

/** An operation: what the bank wrote, its receipt, and everything that can be corrected. */
export function TransactionSheet({
  id,
  today,
  onClose,
}: {
  id: string
  today: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const details = useGetExpenseTransaction(id)
  if (details.data) {
    return <Form transaction={details.data} today={today} onClose={onClose} />
  }
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <DialogTitle className="sr-only">{t('common.loading')}</DialogTitle>
        {details.isError ? (
          <p role="alert" className="pr-10 text-destructive">
            {errorMessage(t, details.error)}
          </p>
        ) : (
          <Skeleton shape="rows" count={3} />
        )}
      </DialogContent>
    </Dialog>
  )
}

/** What an operation can be: the side it moved the money to decides. */
function kindsOf({
  source,
  amount_minor: amount,
}: ExpenseTransactionDetails): ExpenseKind[] {
  if (source === 'manual') return ['expense', 'income']
  return amount < 0 ? ['expense', 'transfer'] : ['income', 'refund', 'transfer']
}

function Form({
  transaction,
  today,
  onClose,
}: {
  transaction: ExpenseTransactionDetails
  today: string
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const location = useLocation()
  const navigate = useNavigate()
  const { receipt, currency, key, seller_id: seller } = transaction
  const manual = transaction.source === 'manual'
  // Without a place the item stands for the name.
  const wasItem = transaction.item ?? ''
  const wasName = manual && transaction.name === wasItem ? '' : transaction.name
  const [name, setName] = useState(wasName)
  const [item, setItem] = useState(wasItem)
  const [kind, setKind] = useState(transaction.kind)
  const [category, setCategory] = useState(transaction.category_id)
  const [note, setNote] = useState(transaction.note ?? '')
  const [day, setDay] = useState(transaction.date)
  // An open question is answered for good; a correction is for this operation only.
  const [remember, setRemember] = useState(transaction.review !== null)
  const [deleting, setDeleting] = useState(false)
  const sum = useMoneyInput(Math.abs(transaction.amount_minor))
  const save = useUpdateExpenseTransaction({
    mutation: {
      onSuccess: () => {
        onClose()
        showToast({ text: s('sheet.saved'), section: 'expenses' })
        return refresh()
      },
    },
  })
  const meant =
    name.trim() !== wasName ||
    item.trim() !== wasItem ||
    kind !== transaction.kind ||
    category !== transaction.category_id
  const changed =
    meant ||
    note.trim() !== (transaction.note ?? '') ||
    (manual && (sum.changed || day !== transaction.date))
  const counted = kind === 'expense' || kind === 'refund'
  const isNamed = name.trim() !== '' || (manual && item.trim() !== '')
  const valid =
    isNamed && (!manual || (sum.minor !== null && day !== '' && day <= today))
  // Without a change, an open question can still be settled as it stands.
  const canSave = changed || (transaction.review !== null && !!category)
  const submit = () => {
    if (save.isPending) return
    if (!canSave) {
      onClose()
      return
    }
    if (!valid) {
      sum.check()
      return
    }
    const data: ExpenseTransactionUpdate = {
      name: name.trim(),
      kind,
      category_id: counted ? category : null,
      note: note.trim(),
      ...(manual && sum.minor !== null
        ? { item: item.trim(), date: day, amount_minor: sum.minor }
        : {}),
      ...(key && remember ? { remember: true } : {}),
    }
    save.mutate({ transactionId: transaction.id, data })
  }
  const account = [transaction.account_name, transaction.account_digits]
    .filter(Boolean)
    .join(' · ')
  return (
    <GuardedSheet
      changed={changed}
      text={s('sheet.unsaved')}
      canSave={valid}
      saving={save.isPending}
      onSave={submit}
      onClose={onClose}
    >
      <form
        noValidate
        className="grid grid-cols-[minmax(0,1fr)] gap-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          event.stopPropagation()
          submit()
        }}
      >
        <div className="grid gap-1">
          <DialogTitle>
            {moneyText(transaction.amount_minor, currency, language, {
              signed: true,
            })}
          </DialogTitle>
          <p className="text-sm/5 text-muted-foreground">
            {[
              pastDayText(transaction.date, today, language),
              account || (transaction.cash ? s('sheet.cash') : null),
              transaction.pending ? s('row.pending') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {transaction.details ? (
            <p className="text-sm/5 break-words text-muted-foreground">
              {transaction.details}
            </p>
          ) : null}
        </div>
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        {manual ? (
          <ManualNames
            kind={kind}
            place={name}
            item={item}
            onPlace={setName}
            onItem={setItem}
            missing={!isNamed}
          />
        ) : (
          <Field
            label={s('fields.name')}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            error={name.trim() === '' ? s('fields.noName') : undefined}
            onChange={({ target }) => setName(target.value)}
          />
        )}
        {manual ? (
          <>
            <Field {...sum.field} label={s('fields.sum')} />
            <Field
              type="date"
              label={s('fields.date')}
              value={day}
              max={today}
              error={
                day === ''
                  ? t('weight.noDate')
                  : day > today
                    ? t('weight.future')
                    : undefined
              }
              onChange={({ target }) => setDay(target.value)}
            />
          </>
        ) : null}
        <Choices
          label={s('fields.kind')}
          options={kindsOf(transaction).map((value) => ({
            value,
            label: s(`kind.${value}`),
          }))}
          value={kind}
          onChange={setKind}
        />
        {counted ? (
          <CategoryChips value={category} onChange={setCategory} />
        ) : null}
        {kind === 'transfer' ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('kind.transferText')}
          </p>
        ) : null}
        <NoteField
          label={s('fields.note')}
          value={note}
          maxLength={NOTE_MAX}
          onChange={({ target }) => setNote(target.value)}
        />
        {key ? (
          <Remember
            text={s('sheet.remember')}
            checked={remember}
            onChange={setRemember}
          />
        ) : null}
        {seller && !changed && location.pathname !== sellerAddress(seller) ? (
          <RowButton
            title={s('sheet.seller')}
            onClick={() => {
              // The open sheet holds the page: it goes first.
              flushSync(onClose)
              void navigate(sellerAddress(seller), {
                state: openedFrom(location),
              })
            }}
          />
        ) : null}
        {receipt ? (
          <section>
            <h3 className="pb-1 text-base font-bold">
              {s('sheet.receipt', { seller: receipt.seller })}
            </h3>
            <p className="text-sm/5 text-muted-foreground">
              {[
                [pastDayText(receipt.date, today, language), receipt.time]
                  .filter(Boolean)
                  .join(', '),
                receipt.address,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="divide-y divide-(--outline-variant)">
              {receipt.items.map((bought, index) => (
                <Row
                  key={index}
                  title={bought.name ?? s('products.unnamed')}
                  detail={
                    bought.quantity === 1
                      ? null
                      : s('products.amount', {
                          quantity: quantityText(bought.quantity, language),
                          price: moneyText(
                            Math.round(bought.total_minor / bought.quantity),
                            currency,
                            language,
                          ),
                        })
                  }
                  value={moneyText(bought.total_minor, currency, language)}
                />
              ))}
            </div>
          </section>
        ) : null}
        <DialogFooter>
          <Button
            type="submit"
            pending={save.isPending}
            disabled={!online || !canSave}
          >
            {t('common.save')}
          </Button>
          {manual || receipt ? (
            <Button
              type="button"
              variant="destructive"
              disabled={!online || save.isPending}
              onClick={() => setDeleting(true)}
            >
              {s(manual ? 'sheet.delete' : 'sheet.deleteReceipt')}
            </Button>
          ) : null}
          <DialogClose asChild>
            <Button type="button" variant="ghost" disabled={save.isPending}>
              {t('common.cancel')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </form>
      <DeleteDialog
        transaction={transaction}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={onClose}
      />
    </GuardedSheet>
  )
}

/** Only a manual one needs the suggestions, so only it asks for them. */
function ManualNames(
  props: Omit<ComponentProps<typeof WhereWhat>, 'suggestions'>,
) {
  return <WhereWhat {...props} suggestions={useSuggestions(props.kind)} />
}

/** A manual operation goes whole, a receipt leaves the bank's row where it was. */
function DeleteDialog({
  transaction: { id, source, receipt, name },
  open,
  onOpenChange,
  onDeleted,
}: {
  transaction: ExpenseTransactionDetails
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const { t: s } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const mutation = {
    onSuccess: () => {
      onDeleted()
      return refresh()
    },
  }
  const whole = useDeleteExpenseTransaction({ mutation })
  const paper = useDeleteExpenseReceipt({ mutation })
  const manual = source === 'manual'
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={s(manual ? 'sheet.deleteTitle' : 'sheet.deleteReceiptTitle')}
      text={
        manual
          ? name
          : s(
              source === 'receipt'
                ? 'sheet.deleteOnlyReceipt'
                : 'sheet.deleteReceiptText',
            )
      }
      confirm={s(manual ? 'sheet.delete' : 'sheet.deleteReceipt')}
      pending={whole.isPending || paper.isPending}
      error={whole.error ?? paper.error}
      onConfirm={() => {
        if (manual) whole.mutate({ transactionId: id })
        else if (receipt) paper.mutate({ receiptId: receipt.id })
      }}
    />
  )
}
