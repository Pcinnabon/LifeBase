import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useDeleteExpenseStatement,
  type ExpenseStatementResponse,
} from '@/api/generated'
import { Row, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { dateText } from '@/workouts/format'
import { monthTransactions, TRANSACTIONS } from './addresses'
import { moneyText } from './money'
import { accountText, periodText, statementTitle } from './statementText'
import { useRefreshExpenses } from './useRefreshExpenses'

/** Uploaded statements. A row opens the details, and the upload is undone from there. */
export function StatementRows({
  statements,
}: {
  statements: ExpenseStatementResponse[]
}) {
  const { t, i18n } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const [open, setOpen] = useState<ExpenseStatementResponse | null>(null)
  const [undoing, setUndoing] = useState<ExpenseStatementResponse | null>(null)
  const remove = useDeleteExpenseStatement({
    mutation: {
      onSuccess: () => {
        setUndoing(null)
        showToast({ text: t('upload.undone'), section: 'expenses' })
        return refresh()
      },
    },
  })
  return (
    <>
      {statements.map((statement) => (
        <RowButton
          key={statement.id}
          title={statementTitle(statement, i18n.language)}
          detail={accountText(statement)}
          value={
            <b className="text-base font-semibold text-foreground">
              {t('upload.rows', { count: statement.added })}
            </b>
          }
          aria-haspopup="dialog"
          onClick={() => setOpen(statement)}
        />
      ))}
      {open ? (
        <Details
          statement={open}
          onUndo={() => {
            remove.reset()
            setUndoing(open)
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(next) => {
          if (!next) setUndoing(null)
        }}
        title={t('upload.undoTitle')}
        text={t('upload.undoText', { count: undoing?.added ?? 0 })}
        confirm={t('upload.undo')}
        cancel={t('upload.keep')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (undoing) remove.mutate({ statementId: undoing.id })
        }}
      />
    </>
  )
}

function Details({
  statement,
  onUndo,
  onClose,
}: {
  statement: ExpenseStatementResponse
  onUndo: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const state = openedFrom(useLocation())
  const { gap_minor: gap, currency, period_last: last } = statement
  const sum = moneyText(Math.abs(gap ?? 0), currency, language)
  const rows = [
    [s('upload.period'), periodText(statement, language)],
    [s('upload.card'), accountText(statement)],
    [s('upload.date'), dateText(statement.created_at.slice(0, 10), language)],
    [s('upload.operations'), String(statement.added)],
    [
      s('upload.total'),
      // The bank printed no total: nothing to say about it.
      gap === null
        ? ''
        : gap === 0
          ? s('upload.totalMatch')
          : s(gap > 0 ? 'upload.totalLess' : 'upload.totalMore', { sum }),
    ],
  ]
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{statementTitle(statement, language)}</DialogTitle>
        <div className="divide-y divide-(--outline-variant)">
          {rows.map(([title, value]) =>
            value ? <Row key={title} title={title} value={value} /> : null,
          )}
        </div>
        <DialogFooter>
          <Button asChild variant="secondary">
            <Link
              to={last ? monthTransactions(last.slice(0, 7)) : TRANSACTIONS}
              state={state}
            >
              {s('upload.showOperations')}
            </Link>
          </Button>
          <Button variant="destructive" disabled={!online} onClick={onUndo}>
            {s('upload.undo')}
          </Button>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.close')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
