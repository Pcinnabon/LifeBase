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
  type ExpenseReceiptResponse,
  type ExpenseReview,
  type ExpenseTransactionDetails,
  type ExpenseTransactionUpdate,
} from '@/api/generated'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { GuardedSheet } from '@/components/GuardedSheet'
import { NoteField } from '@/components/NoteField'
import { Skeleton } from '@/components/Skeleton'
import { Remember } from '@/components/Remember'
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
import { BankWords } from './BankWords'
import { ChipChoice } from './ChipChoice'
import { Facts } from './Facts'
import { sellerAddress } from './addresses'
import { boughtText } from './bought'
import { useCategories } from './categories'
import { CategoryChips } from './CategoryChips'
import { recentDayText } from './days'
import { KindRows } from './KindRows'
import { moneyText } from './money'
import { PastDialog } from './PastDialog'
import { PickTitle } from './PickTitle'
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

/** What an operation of the bank can be: the side it moved the money to decides. */
const OUT = ['expense', 'transfer'] as const
const CAME = ['income', 'refund', 'transfer'] as const

/** What the key of an operation is about: the server puts it before the name. */
function aboutOf(key: string): ExpenseReview {
  const [prefix] = key.split(':')
  if (prefix === 'to') return 'person'
  if (prefix === 'from') return 'sender'
  if (prefix === 'word') return 'operation'
  return prefix === 'cash' ? 'cash' : 'merchant'
}

function Form({
  transaction,
  transaction: { receipt, review, currency, key, seller_id: seller },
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
  const { of, other } = useCategories()
  const manual = transaction.source === 'manual'
  const came = transaction.amount_minor > 0
  // Does it count at all? Until the member says so, nothing is chosen.
  const isAsked = review !== null && review !== 'merchant'
  // Without a place the item stands for the name.
  const wasItem = transaction.item ?? ''
  const wasName = manual && transaction.name === wasItem ? '' : transaction.name
  const [name, setName] = useState(wasName)
  const [item, setItem] = useState(wasItem)
  const [kind, setKind] = useState<ExpenseKind | undefined>(
    isAsked ? undefined : transaction.kind,
  )
  const [chosen, setCategory] = useState(transaction.category_id)
  const [note, setNote] = useState(transaction.note ?? '')
  const [day, setDay] = useState(transaction.date)
  // An open question is answered for good; a correction is for this operation only.
  const [remember, setRemember] = useState(review !== null)
  const [step, setStep] = useState<'delete' | 'past' | null>(null)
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

  const counted = kind === 'expense' || kind === 'refund'
  const category = counted
    ? (chosen ?? (review === 'cash' ? (other?.id ?? null) : null))
    : null
  const isSorted =
    kind !== undefined &&
    (kind !== transaction.kind || category !== transaction.category_id)
  const changed =
    isSorted ||
    name.trim() !== wasName ||
    item.trim() !== wasItem ||
    note.trim() !== (transaction.note ?? '') ||
    (manual && (sum.changed || day !== transaction.date))
  const isNamed = name.trim() !== '' || (manual && item.trim() !== '')
  // A shop's purchase may lose its category. An open question is not closed by that alone:
  // the note can be corrected without answering it.
  const canBeNone =
    review === null && key !== null && aboutOf(key) === 'merchant'
  const isAnswered =
    kind !== undefined && (!counted || category !== null || canBeNone)
  const valid =
    isNamed &&
    (!isAsked || isAnswered) &&
    (!manual || (sum.minor !== null && day !== '' && day <= today))
  // Without a change, an open question can still be settled as it stands.
  const canSave = changed || (review !== null && isAnswered)
  // The past ones hold the old answer; there are none after an open question.
  const isPastAsked =
    remember && isSorted && review === null && transaction.alike > 0
  const send = (past: boolean) => {
    const data: ExpenseTransactionUpdate = {
      name: name.trim(),
      note: note.trim(),
      // Naming the kind or the category settles the question, so only when they are known.
      ...(isSorted || (review !== null && isAnswered)
        ? { kind, category_id: category }
        : {}),
      ...(manual && sum.minor !== null
        ? { item: item.trim(), date: day, amount_minor: sum.minor }
        : {}),
      ...(key && remember && isAnswered ? { remember: true, past } : {}),
    }
    save.mutate({ transactionId: transaction.id, data })
  }
  const submit = () => {
    if (save.isPending) return
    if (!canSave) onClose()
    else if (!valid) sum.check()
    else if (isPastAsked) setStep('past')
    else send(false)
  }

  const when = [
    recentDayText(transaction.date, today, language),
    receipt?.time?.slice(0, 5),
  ]
  const about = manual
    ? s(transaction.cash ? 'sheet.manualCash' : 'sheet.manual')
    : [
        when.filter(Boolean).join(', '),
        transaction.account_name,
        transaction.account_digits &&
          `\u2022\u2022 ${transaction.account_digits}`,
        transaction.pending ? s('row.pending') : null,
      ]
        .filter(Boolean)
        .join(' \u00b7 ')
  const isRuled = key !== null && !manual && kind !== undefined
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
          <p className="text-sm/5 text-muted-foreground">{about}</p>
        </div>
        {transaction.details ? <BankWords text={transaction.details} /> : null}
        {transaction.source === 'receipt' && !transaction.cash ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('receipt.alone')}
          </p>
        ) : null}
        {manual ? (
          <>
            <ManualNames
              kind={transaction.kind}
              place={name}
              item={item}
              onPlace={setName}
              onItem={setItem}
              missing={!isNamed}
            />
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
        {isAsked ? (
          <>
            <PickTitle>{s(came ? 'choice.money' : 'choice.count')}</PickTitle>
            <KindRows
              about={review}
              came={came}
              value={kind}
              onChange={setKind}
            />
          </>
        ) : manual || receipt ? null : (
          <ChipChoice
            label={s('fields.kind')}
            options={(came ? CAME : OUT).map((value) => ({
              value,
              label: s(`kind.${value}`),
            }))}
            value={kind}
            onChange={setKind}
          />
        )}
        {counted ? (
          <>
            <PickTitle>{s('fields.category')}</PickTitle>
            <CategoryChips
              none={canBeNone ? s('category.none') : undefined}
              value={category}
              onChange={setCategory}
            />
          </>
        ) : null}
        {receipt && !transaction.note ? null : (
          <NoteField
            label={s('fields.note')}
            value={note}
            maxLength={NOTE_MAX}
            onChange={({ target }) => setNote(target.value)}
          />
        )}
        {isRuled && (!receipt || review) ? (
          <Remember
            label={s('fields.remember')}
            text={s(`sheet.remember.${aboutOf(key)}`)}
            checked={remember}
            onChange={setRemember}
          />
        ) : null}
        {seller &&
        !receipt &&
        !changed &&
        location.pathname !== sellerAddress(seller) ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              // The open sheet holds the page: it goes first.
              flushSync(onClose)
              void navigate(sellerAddress(seller), {
                state: openedFrom(location),
              })
            }}
          >
            {s('sheet.seller')}
          </Button>
        ) : null}
        {receipt ? <Bought receipt={receipt} /> : null}
        {save.error && step === null ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            type="submit"
            pending={save.isPending}
            disabled={!online || !canSave || (isAsked && !isAnswered)}
          >
            {t('common.save')}
          </Button>
          {manual || receipt ? (
            <Button
              type="button"
              variant="destructive"
              disabled={!online || save.isPending}
              onClick={() => setStep('delete')}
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
        today={today}
        open={step === 'delete'}
        onOpenChange={() => setStep(null)}
        onDeleted={onClose}
      />
      {step === 'past' ? (
        <PastDialog
          name={transaction.name}
          from={
            transaction.kind === 'expense'
              ? of(transaction.category_id)?.name
              : undefined
          }
          to={kind === 'expense' ? of(category)?.name : undefined}
          count={transaction.alike}
          pending={save.isPending}
          error={save.error}
          onSave={send}
          onClose={() => {
            save.reset()
            setStep(null)
          }}
        />
      ) : null}
    </GuardedSheet>
  )
}

/** Products of a receipt shown at once. */
const FIRST = 3

function Bought({ receipt }: { receipt: ExpenseReceiptResponse }) {
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const { items, currency } = receipt
  const [all, setAll] = useState(items.length <= FIRST + 1)
  if (items.length === 0) return null
  return (
    <section>
      <h3 className="pb-1 text-base font-bold">{s('sheet.receipt')}</h3>
      <Facts
        facts={items
          .slice(0, all ? undefined : FIRST)
          .map((item) => [
            boughtText(s, item, currency, language),
            moneyText(item.total_minor, currency, language),
          ])}
      />
      {all ? null : (
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => setAll(true)}
        >
          {s('sheet.showAll', { count: items.length })}
        </Button>
      )}
    </section>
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
  transaction: { id, source, receipt, name, amount_minor, currency, date },
  today,
  open,
  onOpenChange,
  onDeleted,
}: {
  transaction: ExpenseTransactionDetails
  today: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}) {
  const { t: s, i18n } = useTranslation('expenses')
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
          ? s('sheet.deleteText', {
              name,
              sum: moneyText(Math.abs(amount_minor), currency, i18n.language),
              day: pastDayText(date, today, i18n.language),
            })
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
