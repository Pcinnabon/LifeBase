import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import {
  useDeleteExpenseBank,
  useDeleteExpenseStatement,
  useListExpenseBanks,
  useListExpenseStatements,
  useUploadExpenseStatement,
  type ExpenseBankResponse,
  type ExpenseStatementResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ChoiceRow } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { bankAddress, NEW_BANK, OVERVIEW } from './addresses'
import { InnerPage } from './SectionPage'
import { accountText, periodText } from './statementText'
import { UploadResult } from './UploadResult'
import { useRefreshExpenses } from './useRefreshExpenses'

const PAGE = 20

/** A bank statement: whose it is, how to get it, what came of it, and the earlier ones. */
export function UploadPage() {
  const { t: s } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const banks = useListExpenseBanks()
  const statements = useListExpenseStatements({ limit: PAGE, offset: 0 })
  const [query, setQuery] = useSearchParams()
  const upload = useUploadExpenseStatement({ mutation: { onSuccess: refresh } })
  const items = banks.data?.items ?? []
  const earlier = statements.data?.items ?? []
  // The bank asked for, or the one of the last statement: most people have one.
  const asked = query.get('bank')
  const bank =
    items.find(({ id }) => id === asked) ??
    items.find(({ name }) => name === earlier[0]?.account_name) ??
    items.at(0)
  const choose = (id: string) => {
    upload.reset()
    setQuery({ bank: id }, { replace: true })
  }
  return (
    <InnerPage title={s('upload.title')} back={OVERVIEW}>
      {banks.isError ? (
        <LoadFailed error={banks.error} onRetry={() => void banks.refetch()} />
      ) : !bank || statements.isPending ? (
        <PageLoading shape="rows" />
      ) : (
        <>
          {upload.data ? <UploadResult result={upload.data} /> : null}
          <BankChoice
            banks={items}
            chosen={bank.id}
            disabled={upload.isPending}
            onChoose={choose}
          />
          <Statement
            key={bank.id}
            bank={bank}
            pending={upload.isPending}
            error={upload.error}
            onFile={(file) => upload.mutate({ data: { file, bank: bank.id } })}
          />
          <Uploads items={earlier} />
        </>
      )}
    </InnerPage>
  )
}

function BankChoice({
  banks,
  chosen,
  disabled,
  onChoose,
}: {
  banks: ExpenseBankResponse[]
  chosen: string
  disabled: boolean
  onChoose: (id: string) => void
}) {
  const { t } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  return (
    <Block title={t('banks.choose')}>
      <div
        role="group"
        aria-label={t('banks.choose')}
        className="-mx-3 grid gap-1"
      >
        {banks.map(({ id, name, own }) => (
          <ChoiceRow
            key={id}
            selected={id === chosen}
            disabled={disabled}
            detail={own ? t('banks.own') : undefined}
            onSelect={() => onChoose(id)}
          >
            {name}
          </ChoiceRow>
        ))}
      </div>
      <div className="grid gap-2">
        <p className="text-sm/5 text-muted-foreground">{t('banks.noneText')}</p>
        <Button
          asChild
          variant="secondary"
          className="md:justify-self-start md:px-8"
        >
          <Link to={NEW_BANK} state={state}>
            {t('banks.none')}
          </Link>
        </Button>
      </div>
    </Block>
  )
}

/** How to get a statement of the bank, and the button that uploads it. */
function Statement({
  bank: { id, name, own },
  pending,
  error,
  onFile,
}: {
  bank: ExpenseBankResponse
  pending: boolean
  error: unknown
  onFile: (file: File) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const state = openedFrom(useLocation())
  const file = useRef<HTMLInputElement>(null)
  const [deleting, setDeleting] = useState(false)
  const remove = useDeleteExpenseBank({
    mutation: {
      onSuccess: () => {
        setDeleting(false)
        return refresh()
      },
    },
  })
  return (
    <>
      <Block title={s('upload.how', { bank: name })}>
        <ol className="grid list-decimal gap-1.5 pl-5">
          <li>{own ? s('upload.stepOwn') : s('upload.step1')}</li>
          <li>{s('upload.step2')}</li>
          <li>{s('upload.step3')}</li>
        </ol>
        <p className="text-sm/5 text-muted-foreground">{s('upload.privacy')}</p>
        <input
          ref={file}
          type="file"
          hidden
          accept=".pdf,application/pdf"
          aria-label={s('upload.choose')}
          onChange={({ target }) => {
            const [chosen] = target.files ?? []
            target.value = ''
            if (chosen) onFile(chosen)
          }}
        />
        <Button
          className="md:justify-self-start md:px-8"
          disabled={!online}
          pending={pending}
          onClick={() => file.current?.click()}
        >
          {s(pending ? 'upload.reading' : 'upload.choose')}
        </Button>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        {own ? (
          <div className="grid gap-2 md:flex">
            <Button asChild variant="ghost">
              <Link to={bankAddress(id)} state={state}>
                {s('banks.change')}
              </Link>
            </Button>
            <Button
              variant="ghost"
              disabled={!online || pending}
              onClick={() => {
                remove.reset()
                setDeleting(true)
              }}
            >
              {s('banks.delete')}
            </Button>
          </div>
        ) : null}
      </Block>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={s('banks.deleteTitle', { bank: name })}
        text={s('banks.deleteText')}
        confirm={s('banks.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ bankId: id })}
      />
    </>
  )
}

/** Every upload can be taken back, with everything it added. */
function Uploads({ items }: { items: ExpenseStatementResponse[] }) {
  const { t, i18n } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const [chosen, setChosen] = useState<ExpenseStatementResponse | null>(null)
  const [open, setOpen] = useState(false)
  const remove = useDeleteExpenseStatement({
    mutation: {
      onSuccess: () => {
        setOpen(false)
        return refresh()
      },
    },
  })
  if (items.length === 0) return null
  return (
    <>
      <Block rows title={t('upload.earlier')}>
        {items.map((statement) => (
          <RowButton
            key={statement.id}
            title={
              periodText(statement, i18n.language) || statement.account_name
            }
            detail={accountText(statement)}
            value={t('upload.rows', { count: statement.added })}
            disabled={!online}
            aria-haspopup="dialog"
            onClick={() => {
              remove.reset()
              setChosen(statement)
              setOpen(true)
            }}
          />
        ))}
      </Block>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t('upload.undoTitle')}
        text={t('upload.undoText', { count: chosen?.added ?? 0 })}
        confirm={t('upload.undo')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (chosen) remove.mutate({ statementId: chosen.id })
        }}
      />
    </>
  )
}
