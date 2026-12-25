import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useAddExpenseBank,
  useChangeExpenseBank,
  useUploadExpenseStatement,
  type ExpenseImportResponse,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { Field } from '@/components/Field'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { dayText } from '@/workouts/format'
import { rangeText } from '@/workouts/statsFormat'
import type { Tried } from './BankPage'
import { noteForAssistant } from './bankProblems'
import { moneyText } from './money'
import { useRefreshExpenses } from './useRefreshExpenses'

const FIRST_ROWS = 10
const NAME_MAX = 60

/** What the section sees in the statement by a new template, before anything is kept. */
export function BankPreview({
  tried: { check, template, statement },
  bankId,
  onUploaded,
  onChanged,
  onBack,
}: {
  tried: Tried
  /** The bank whose template is replaced; null for a new one. */
  bankId: string | null
  onUploaded: (result: ExpenseImportResponse) => void
  onChanged: () => void
  onBack: () => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const refresh = useRefreshExpenses()
  const [name, setName] = useState(template.bank)
  const [all, setAll] = useState(false)
  const add = useAddExpenseBank()
  const change = useChangeExpenseBank()
  const upload = useUploadExpenseStatement()
  // The bank is kept, its statement is not yet: a second try does not add another bank.
  const kept = useRef<string | null>(null)

  const { count = 0, unread = 0, rows = [], totals_match: match } = check
  const currency = check.currency ?? template.currency ?? 'KZT'
  const money = (minor = 0) => moneyText(minor, currency, language)
  const sums = s('banks.sums', {
    spent: money(check.spent_minor),
    received: money(check.received_minor),
  })
  const isRight = match !== false && unread === 0
  const bank = name.trim()
  const pending = add.isPending || change.isPending || upload.isPending
  const error = add.error ?? change.error ?? upload.error

  const save = async () => {
    const data = { template: { ...template, bank } }
    if (bankId) {
      await change.mutateAsync({ bankId, data })
      onChanged()
    } else {
      kept.current ??= (await add.mutateAsync({ data })).id
      onUploaded(
        await upload.mutateAsync({
          data: { file: statement, bank: kept.current },
        }),
      )
    }
    await refresh()
  }
  const saveButton = (
    <Button
      key="save"
      variant={isRight ? 'default' : 'secondary'}
      disabled={!online || !bank}
      pending={pending}
      onClick={() => void save().catch(() => undefined)}
    >
      {bankId
        ? s('banks.saveChange')
        : isRight
          ? s('banks.save', { count })
          : s('banks.saveAnyway')}
    </Button>
  )
  const noteButton = (
    <CopyButton
      key="note"
      variant={isRight ? 'ghost' : 'default'}
      text={noteForAssistant(s, check, sums)}
      label={s('banks.copyNote')}
      copied={s('assistant.copied')}
    />
  )
  return (
    <>
      <Block title={s('banks.found', { count })}>
        <p>
          {check.first && check.last ? (
            <span className="block text-sm/5 text-muted-foreground">
              {rangeText(check.first, check.last, language)}
            </span>
          ) : null}
          {sums}
        </p>
        <p
          role="status"
          className={isRight ? 'font-medium' : 'text-destructive'}
        >
          {[
            unread > 0 ? s('banks.unread', { count: unread }) : null,
            match === false
              ? s('banks.mismatch')
              : match
                ? s('upload.match')
                : s('banks.noTotals'),
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
        <Field
          label={s('banks.name')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          disabled={pending}
          error={bank ? undefined : s('fields.noName')}
          onChange={({ target }) => setName(target.value)}
        />
        {bankId ? (
          <p className="text-sm/5 text-muted-foreground">
            {s('banks.changedText')}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <div className="grid gap-2 md:flex md:flex-wrap">
          {isRight ? [saveButton, noteButton] : [noteButton, saveButton]}
          <Button variant="ghost" disabled={pending} onClick={onBack}>
            {s('assistant.other')}
          </Button>
        </div>
        <p className="text-sm/5 text-muted-foreground">{s('banks.noteText')}</p>
      </Block>
      <Block
        rows
        title={s('banks.rows')}
        actions={
          !all && rows.length > FIRST_ROWS ? (
            <Button variant="ghost" onClick={() => setAll(true)}>
              {s('list.more')}
            </Button>
          ) : null
        }
      >
        {rows.slice(0, all ? undefined : FIRST_ROWS).map((row, index) => (
          <Row
            key={index}
            title={row.name}
            detail={`${dayText(row.date, language)} · ${s(`kind.${row.kind}`)}`}
            value={
              <span className="text-base font-semibold text-foreground">
                {moneyText(row.amount_minor, row.currency, language, {
                  signed: true,
                })}
              </span>
            }
          />
        ))}
      </Block>
      <LeaveGuard
        changed
        text={s('banks.unsaved')}
        canSave={online && Boolean(bank)}
        onSave={save}
      />
    </>
  )
}
