import { Check, CircleAlert, CircleSlash, PackagePlus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useAnswerStorageReceipts,
  useGetStorageOverview,
  useListStorageReceipts,
  useReopenStorageReceiptRow,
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
import { ShelfArt } from '@/illustrations/ShelfArt'
import { useOnline } from '@/pwa/online'
import { pastDayText } from '@/workouts/format'
import { OVERVIEW } from './addresses'
import { amountText } from './amounts'
import { isReady, offered, toApi, type RowAnswer } from './receiptAnswers'
import { RowSheet } from './RowSheet'
import { InnerPage } from './SectionPage'
import { useRefreshStorage } from './useRefreshStorage'
import { ReceiptLink } from './WithOverview'

const PAGE = 20

const ICONS = { known: Check, new: PackagePlus, skip: CircleSlash }

/** What came home by the member's receipts: open rows to look through, then the rest. */
export function ReceiptsPage() {
  const { t } = useTranslation('storage')
  const overview = useGetStorageOverview()
  const receipts = useListStorageReceipts({ limit: PAGE, offset: 0 })
  const today = overview.data?.today
  const failed = receipts.error ?? overview.error
  let content
  if (receipts.data && today) {
    const all = receipts.data.items
    const open = all.filter((receipt) => receipt.open > 0)
    const done = all.filter((receipt) => receipt.open === 0)
    content = (
      <>
        {open.map((receipt, index) => (
          <OpenReceipt
            // A row that is asked again brings its own offer.
            key={`${receipt.id}-${receipt.open}`}
            receipt={receipt}
            explained={index === 0}
            today={today}
          />
        ))}
        {open.length === 0 && done.length > 0 ? (
          <Block
            title={t('receipts.done')}
            actions={<ReceiptLink variant="secondary" />}
          >
            <p className="text-sm/5 text-muted-foreground">
              {t('receipts.doneText')}
            </p>
          </Block>
        ) : null}
        {all.length === 0 ? (
          <Summary
            art={<ShelfArt />}
            title={t('receipts.empty')}
            text={t('receipts.emptyText')}
          >
            <ReceiptLink />
          </Summary>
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

/** What the receipt prints, and that the shop has taken it back. */
function useRowName() {
  const { t } = useTranslation('storage')
  return (
    { printed_name: printed, quantity }: StorageReceiptRowResponse,
    name = '',
  ) => {
    const known = printed ?? (name || t('receipts.unnamed'))
    return quantity < 0 ? t('receipts.refund', { name: known }) : known
  }
}

function OpenReceipt({
  receipt,
  explained,
  today,
}: {
  receipt: StorageReceiptResponse
  /** The first one says what to do, for all of them. */
  explained: boolean
  today: string
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('storage')
  const online = useOnline()
  const refresh = useRefreshStorage()
  const title = useReceiptTitle(today)
  const nameOf = useRowName()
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
    const answer = answerOf(row)
    const { choice, item, name, unit, pack } = answer
    if (choice === 'skip') return s('receipts.skip')
    if (!isReady(answer)) return s('receipts.sayWhat')
    const kept = choice === 'known' ? item?.unit : unit
    const amount = kept
      ? amountText(
          Math.round(Math.abs(row.quantity) * pack),
          kept,
          s,
          i18n.language,
        )
      : null
    return [
      choice === 'known' ? item?.name : name,
      amount && row.quantity < 0 ? s('receipts.refunded', { amount }) : amount,
      choice === 'new' ? s('receipts.new') : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const iconOf = (answer: RowAnswer) =>
    isReady(answer) ? ICONS[answer.choice] : CircleAlert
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
      {explained ? (
        <div className="grid gap-2 pt-1 pb-3 text-sm/5 text-muted-foreground">
          <p>{s('receipts.text')}</p>
          <p>{s('receipts.private')}</p>
        </div>
      ) : null}
      {rows.map((row) => (
        <RowButton
          key={row.id}
          icon={iconOf(answerOf(row))}
          title={nameOf(row)}
          detail={describe(row)}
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
  const nameOf = useRowName()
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
          icon: row.item_name ? Check : CircleSlash,
          title: nameOf(row, row.item_name ?? undefined),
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
