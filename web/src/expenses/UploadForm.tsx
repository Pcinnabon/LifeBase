import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useDeleteExpenseBank,
  type ExpenseBankResponse,
  type ExpenseStatementResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ChoiceRow } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Step } from '@/components/Step'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { useOnline } from '@/pwa/online'
import { NEW_BANK, UPLOADS } from './addresses'
import { WaitingStatements } from './HandOver'
import { PickTitle } from './PickTitle'
import { StatementRows } from './StatementRows'
import { useRefreshExpenses } from './useRefreshExpenses'

/** Whose statement it is, how to get it, and the ones uploaded before. */
export function UploadForm({
  banks,
  bank,
  statements,
  total,
  reading,
  onBank,
  onFile,
}: {
  banks: ExpenseBankResponse[]
  bank: ExpenseBankResponse
  /** The latest ones. */
  statements: ExpenseStatementResponse[]
  /** How many there are. */
  total: number
  reading: boolean
  onBank: (id: string) => void
  onFile: () => void
}) {
  const { t } = useTranslation('expenses')
  const online = useOnline()
  const state = openedFrom(useLocation())
  return (
    <>
      <div className="split">
        <Block>
          <PickTitle>{t('banks.choose')}</PickTitle>
          <div
            role="group"
            aria-label={t('banks.choose')}
            className="-mx-3 grid gap-1"
          >
            {banks.map(({ id, name, own }) => (
              <ChoiceRow
                key={id}
                selected={id === bank.id}
                disabled={reading}
                detail={own ? t('banks.own') : undefined}
                onSelect={() => onBank(id)}
              >
                {name}
              </ChoiceRow>
            ))}
          </div>
          <p className="text-sm/5 text-muted-foreground">
            {t('banks.noneText')}
          </p>
          <Button
            asChild
            variant="secondary"
            className="md:justify-self-start md:px-8"
          >
            <Link to={NEW_BANK} state={state}>
              {t('banks.none')}
            </Link>
          </Button>
        </Block>
        <Block>
          <ol className="grid gap-6">
            <Step
              number={1}
              title={t(bank.own ? 'upload.order' : 'upload.openCard')}
              text={t(bank.own ? 'upload.orderText' : 'upload.openCardText')}
            />
            <Step
              number={2}
              title={t('upload.save')}
              text={t('upload.saveText')}
            />
            <Step
              number={3}
              title={t('upload.file')}
              text={t('upload.fileText')}
            >
              <Button disabled={!online} pending={reading} onClick={onFile}>
                {t(reading ? 'upload.reading' : 'upload.choose')}
              </Button>
            </Step>
          </ol>
          <p className="text-sm/5 text-muted-foreground">
            {t('upload.privacy')}
          </p>
          {bank.own ? (
            <DeleteBank key={bank.id} bank={bank} disabled={reading} />
          ) : null}
        </Block>
      </div>
      <WaitingStatements />
      {statements.length > 0 ? (
        <Block
          rows
          title={t('upload.earlier')}
          actions={
            total > statements.length ? (
              <Button asChild variant="secondary">
                <Link to={UPLOADS} state={state}>
                  {t('upload.showAll', { count: total })}
                </Link>
              </Button>
            ) : null
          }
        >
          <StatementRows statements={statements} />
        </Block>
      ) : null}
    </>
  )
}

function DeleteBank({
  bank: { id, name },
  disabled,
}: {
  bank: ExpenseBankResponse
  disabled: boolean
}) {
  const { t } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const [asking, setAsking] = useState(false)
  const remove = useDeleteExpenseBank({
    mutation: {
      onSuccess: () => {
        setAsking(false)
        return refresh()
      },
    },
  })
  return (
    <>
      <Button
        variant="ghost"
        className="md:justify-self-start"
        disabled={!online || disabled}
        onClick={() => {
          remove.reset()
          setAsking(true)
        }}
      >
        {t('banks.delete')}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('banks.deleteTitle', { bank: name })}
        text={t('banks.deleteText')}
        confirm={t('banks.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ bankId: id })}
      />
    </>
  )
}
