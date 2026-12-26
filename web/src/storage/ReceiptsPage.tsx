import { Check, CircleSlash, PackagePlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useAnswerStorageReceipts,
  useGetStorageOverview,
  useListStockItems,
  useListStorageReceipts,
  useReopenStorageReceiptRow,
  type StockItemResponse,
  type StorageReceiptResponse,
  type StorageReceiptRowResponse,
} from '@/api/generated'
import { Block, Row, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { quantityText } from '@/expenses/money'
import { errorMessage } from '@/i18n/errors'
import { DoneArt } from '@/illustrations/DoneArt'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { OVERVIEW } from './addresses'
import { amountText } from './amounts'
import { isReady, offered, toApi, type RowAnswer } from './receiptAnswers'
import { RowSheet } from './RowSheet'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'

const PAGE = 20

/** What came home by the member's receipts: open rows to look through, then the rest. */
export function ReceiptsPage() {
  const { t } = useTranslation('storage')
  const overview = useGetStorageOverview()
  const receipts = useListStorageReceipts({ limit: PAGE, offset: 0 })
  const items = useListStockItems({ limit: 100, offset: 0 })
  const today = overview.data?.today
  const failed = receipts.error ?? overview.error ?? items.error
  let content
  if (receipts.data && items.data && today) {
    const all = receipts.data.items
    const open = all.filter((receipt) => receipt.open > 0)
    const done = all.filter((receipt) => receipt.open === 0)
    content = (
      <>
        {open.map((receipt) => (
          <OpenReceipt
            // A row that is asked again brings its own offer.
            key={`${receipt.id}-${receipt.open}`}
            receipt={receipt}
            items={items.data.items}
            today={today}
          />
        ))}
        {open.length === 0 ? (
          <Summary
            art={<DoneArt />}
            title={t('receipts.done')}
            text={t('receipts.doneText')}
          />
        ) : null}
        {done.map((receipt) => (
          <SortedReceipt key={receipt.id} receipt={receipt} today={today} />
        ))}
      </>
    )
  } else if (failed) {
    content = (
      <LoadFailed
        error={failed}
        onRetry={() => {
          void receipts.refetch()
          void overview.refetch()
          void items.refetch()
        }}
      />
    )
  } else {
    content = <PageLoading shape="rows" />
  }
  return (
    <InnerPage title={t('receipts.title')} back={OVERVIEW}>
      {content}
    </InnerPage>
  )
}

function useReceiptTitle(today: string) {
  const { i18n } = useTranslation('storage')
  return ({ seller, date }: StorageReceiptResponse) =>
    `${seller} · ${pastDayText(date, today, i18n.language)}`
}

function OpenReceipt({
  receipt,
  items,
  today,
}: {
  receipt: StorageReceiptResponse
  items: StockItemResponse[]
  today: string
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const title = useReceiptTitle(today)
  const rows = receipt.rows.filter(({ state }) => state === 'open')
  const [answers, setAnswers] = useState<Record<string, RowAnswer>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, offered(row)])),
  )
  const [editing, edit] = useState<StorageReceiptRowResponse | null>(null)
  const save = useAnswerStorageReceipts({
    mutation: {
      onSuccess: () => {
        showToast({ text: s('receipts.saved'), section: 'storage' })
        return refresh()
      },
    },
  })
  const answerOf = (row: StorageReceiptRowResponse) =>
    answers[row.id] ?? offered(row)
  const unnamed = rows.filter((row) => !isReady(answerOf(row))).length
  const describe = (row: StorageReceiptRowResponse) => {
    const { choice, itemId, name, unit, pack } = answerOf(row)
    if (choice === 'skip') return s('receipts.skip')
    const known = items.find(({ id }) => id === itemId)
    const kept = choice === 'known' ? (known?.unit ?? null) : unit
    const sum = Math.round(Math.abs(row.quantity) * pack)
    return [
      choice === 'known' ? known?.name : name || null,
      kept ? amountText(sum, kept, s, i18n.language) : null,
      choice === 'new' ? s('receipts.new') : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const icons = { known: Check, new: PackagePlus, skip: CircleSlash }
  return (
    <Block
      rows
      title={title(receipt)}
      actions={
        <>
          {save.error ? (
            <p role="alert" className="w-full text-sm text-destructive">
              {errorMessage(t, save.error)}
            </p>
          ) : null}
          {unnamed > 0 ? (
            <p className="w-full text-sm/5 text-muted-foreground">
              {s('receipts.needName', { count: unnamed })}
            </p>
          ) : null}
          <Button
            disabled={!online || unnamed > 0}
            pending={save.isPending}
            onClick={() =>
              save.mutate({
                data: { rows: rows.map((row) => toApi(row.id, answerOf(row))) },
              })
            }
          >
            {s('receipts.allRight')}
          </Button>
        </>
      }
    >
      <p className="pt-1 pb-3 text-sm/5 text-muted-foreground">
        {s('receipts.text')} {s('receipts.private')}
      </p>
      {rows.map((row) => (
        <RowButton
          key={row.id}
          icon={icons[answerOf(row).choice]}
          title={
            row.printed_name ?? (answerOf(row).name || s('receipts.unnamed'))
          }
          detail={`${row.quantity < 0 ? `${s('receipts.refund')} · ` : ''}${describe(row)}`}
          value={`× ${quantityText(Math.abs(row.quantity), i18n.language)}`}
          disabled={!online}
          aria-haspopup="dialog"
          onClick={() => edit(row)}
        />
      ))}
      {editing ? (
        <RowSheet
          title={editing.printed_name}
          quantity={editing.quantity}
          answer={answerOf(editing)}
          items={items}
          onClose={() => edit(null)}
          onSave={(answer) => {
            setAnswers({ ...answers, [editing.id]: answer })
            edit(null)
          }}
        />
      ) : null}
    </Block>
  )
}

/** Where every row went. A tap asks about it again. */
function SortedReceipt({
  receipt,
  today,
}: {
  receipt: StorageReceiptResponse
  today: string
}) {
  const { t, i18n } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const title = useReceiptTitle(today)
  const [asking, ask] = useState<StorageReceiptRowResponse | null>(null)
  const reopen = useReopenStorageReceiptRow({
    mutation: {
      onSuccess: () => {
        ask(null)
        return refresh()
      },
    },
  })
  return (
    <Block rows title={title(receipt)}>
      {receipt.rows.map((row) => {
        const content = {
          title: row.printed_name ?? row.item_name ?? t('receipts.unnamed'),
          detail: row.item_name
            ? t('receipts.added', { name: row.item_name })
            : t('receipts.skipped'),
          value: `× ${quantityText(Math.abs(row.quantity), i18n.language)}`,
        }
        return online ? (
          <RowButton
            key={row.id}
            {...content}
            aria-haspopup="dialog"
            onClick={() => {
              reopen.reset()
              ask(row)
            }}
          />
        ) : (
          <Row key={row.id} {...content} />
        )
      })}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={() => ask(null)}
        title={t('receipts.reopen')}
        text={t('receipts.reopenText')}
        confirm={t('receipts.reopen')}
        pending={reopen.isPending}
        error={reopen.error}
        onConfirm={() => {
          if (asking) reopen.mutate({ rowId: asking.id })
        }}
      />
    </Block>
  )
}
