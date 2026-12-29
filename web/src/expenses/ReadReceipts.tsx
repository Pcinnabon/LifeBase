import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useAddExpenseReceipts,
  type ExpenseReadReceiptCreate,
  type ExpenseReceiptRead,
  type ExpenseReceiptsAdded,
  type ExpenseReceiptsCheck,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { useCategories } from './categories'
import { moneyText } from './money'
import { ReadReceiptSheet } from './ReadReceiptSheet'
import { useRefreshExpenses } from './useRefreshExpenses'

interface Draft {
  receipt: ExpenseReceiptRead
  /** It goes into the section. */
  taken: boolean
}

/** The body for the API, or null while something in it is missing or wrong. */
function ready(
  { known: _known, here, ...receipt }: ExpenseReceiptRead,
  today: string,
): ExpenseReadReceiptCreate | null {
  const { seller, date, total_minor } = receipt
  if (!seller || !date || date > today || !total_minor) return null
  // Ticked though it looks like one that is here: the member knows better.
  return { ...receipt, seller, date, total_minor, again: here }
}

/** What an assistant has read, to look through before it is added. */
export function ReadReceipts({
  check: { receipts, today },
  onAdded,
  onBack,
}: {
  check: ExpenseReceiptsCheck
  onAdded: (result: ExpenseReceiptsAdded) => void
  onBack: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    (receipts ?? []).map((receipt) => ({ receipt, taken: !receipt.here })),
  )
  const [open, setOpen] = useState<number | null>(null)
  const save = useAddExpenseReceipts({
    mutation: {
      onSuccess: (result) => {
        onAdded(result)
        return refresh()
      },
    },
  })
  const change = (index: number, draft: Partial<Draft>) =>
    setDrafts((all) =>
      all.map((one, at) => (at === index ? { ...one, ...draft } : one)),
    )
  const taken = drafts.filter((one) => one.taken)
  const bodies = taken.flatMap(({ receipt }) => ready(receipt, today) ?? [])
  const isReady = taken.length > 0 && bodies.length === taken.length
  const submit = () => save.mutateAsync({ data: { receipts: bodies } })
  const opened = open === null ? undefined : drafts[open]
  return (
    <>
      <Block>
        <Lead
          title={s('read.receipts', { count: drafts.length })}
          caption={s('read.found')}
        >
          {s('read.foundText')}
        </Lead>
        <div className="divide-y divide-(--outline-variant)">
          {drafts.map((draft, index) => (
            <DraftRow
              key={index}
              draft={draft}
              today={today}
              onTake={(value) => change(index, { taken: value })}
              onOpen={() => setOpen(index)}
            />
          ))}
        </div>
        {taken.length > bodies.length ? (
          <p role="alert" className="text-sm text-destructive">
            {s('read.fix')}
          </p>
        ) : null}
        {save.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, save.error)}
          </p>
        ) : null}
        <div className="grid gap-2 md:flex">
          <Button
            disabled={!online || !isReady}
            pending={save.isPending}
            onClick={() => void submit().catch(() => undefined)}
          >
            {taken.length > 0
              ? s('read.save', { count: taken.length })
              : s('read.saveNone')}
          </Button>
          <Button variant="ghost" disabled={save.isPending} onClick={onBack}>
            {s('assistant.other')}
          </Button>
        </div>
      </Block>
      {opened && open !== null ? (
        <ReadReceiptSheet
          receipt={opened.receipt}
          today={today}
          onSave={(receipt) => {
            change(open, { receipt, taken: true })
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      ) : (
        <LeaveGuard
          changed={!save.isSuccess}
          text={s('read.unsaved')}
          canSave={online && isReady}
          onSave={submit}
        />
      )}
    </>
  )
}

function DraftRow({
  draft: { receipt, taken },
  today,
  onTake,
  onOpen,
}: {
  draft: Draft
  today: string
  onTake: (taken: boolean) => void
  onOpen: () => void
}) {
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const { of } = useCategories()
  const { seller, date, total_minor: total, currency, items } = receipt
  const money = (minor: number) => moneyText(minor, currency, language)
  const products = items.reduce((sum, item) => sum + item.total_minor, 0)
  const wrong = [
    seller ? null : s('read.noSeller'),
    date ? (date > today ? s('read.future') : null) : s('read.noDate'),
    total ? null : s('read.noTotal'),
  ].filter(Boolean)
  const warnings = [
    receipt.here ? s('read.here') : null,
    total && items.length > 0 && products !== total
      ? s('read.mismatch', { products: money(products) })
      : null,
  ].filter(Boolean)
  const name = seller ?? s('read.unknownSeller')
  return (
    <div className="flex items-center gap-4">
      <Checkbox
        aria-label={s('read.take', { name })}
        checked={taken}
        onCheckedChange={(value) => onTake(value === true)}
      />
      <RowButton
        aria-haspopup="dialog"
        title={name}
        value={
          total ? (
            <b className="text-base font-semibold text-foreground">
              {moneyText(receipt.refund ? total : -total, currency, language, {
                signed: true,
              })}
            </b>
          ) : null
        }
        end={null}
        detail={
          <>
            {[
              date ? pastDayText(date, today, language) : null,
              of(receipt.category_id)?.name ?? s('read.noCategory'),
              items.length > 0 ? s('row.items', { count: items.length }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            {taken && wrong.length > 0 ? (
              <span className="block text-destructive">{wrong.join(' ')}</span>
            ) : null}
            {warnings.length > 0 ? (
              <span className="block font-medium text-foreground">
                {warnings.join(' ')}
              </span>
            ) : null}
          </>
        }
        onClick={onOpen}
      />
    </div>
  )
}
