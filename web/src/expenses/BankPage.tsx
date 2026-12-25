import { FileCheck2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useAddExpenseBank,
  useCheckExpenseBank,
  useGetExpenseBankRequest,
  useUploadExpenseStatement,
  type BankTemplate,
  type ExpenseBankCheck,
  type ExpenseImportResponse,
} from '@/api/generated'
import { Block, Row } from '@/components/Block'
import { Field } from '@/components/Field'
import { Lead } from '@/components/Lead'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Step } from '@/components/Step'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { rangeText } from '@/workouts/statsFormat'
import { OVERVIEW, UPLOAD } from './addresses'
import { bankFailure } from './assistantNotes'
import { AssistantSteps } from './AssistantSteps'
import { FoundRows } from './FoundRows'
import { HiddenFile, PDF } from './HiddenFile'
import { moneyText } from './money'
import { InnerPage } from './SectionPage'
import { UploadResult } from './UploadResult'
import { useRefreshExpenses } from './useRefreshExpenses'

/** The API takes a template of so many characters. */
const MAX_TEXT = 50_000
const NAME_MAX = 60

interface Added {
  result: ExpenseImportResponse
  asIs: boolean
}

/**
 * A bank the site does not know: any assistant describes its statement once by the
 * request, the statement is read by that description, and the member sees what came of it
 * before the bank is kept. The bank and the operations are added together.
 */
export function BankPage() {
  const { t } = useTranslation('expenses')
  const request = useGetExpenseBankRequest()
  const [added, setAdded] = useState<Added | null>(null)
  return (
    <InnerPage
      title={t(added ? 'upload.title' : 'banks.title')}
      back={added ? OVERVIEW : UPLOAD}
      offline={t('upload.offline')}
    >
      {added ? (
        <UploadResult result={added.result} asIs={added.asIs} />
      ) : request.data ? (
        <NewBank request={request.data.text} onAdded={setAdded} />
      ) : request.isError ? (
        <LoadFailed
          error={request.error}
          onRetry={() => void request.refetch()}
        />
      ) : (
        <PageLoading shape="rows" />
      )}
    </InnerPage>
  )
}

/** Keeps the bank, then adds its statement. */
function useSaveBank(onAdded: (added: Added) => void) {
  const refresh = useRefreshExpenses()
  const add = useAddExpenseBank()
  const upload = useUploadExpenseStatement()
  // The bank is kept, its statement is not yet: a second try does not add another bank.
  const kept = useRef<string | null>(null)
  return {
    pending: add.isPending || upload.isPending,
    error: add.error ?? upload.error,
    reset: () => {
      add.reset()
      upload.reset()
    },
    save: async (file: File, template: BankTemplate, asIs: boolean) => {
      kept.current ??= (await add.mutateAsync({ data: { template } })).id
      const result = await upload.mutateAsync({
        data: { file, bank: kept.current, as_is: asIs },
      })
      onAdded({ result, asIs })
      await refresh()
    },
  }
}

function NewBank({
  request,
  onAdded,
}: {
  request: string
  onAdded: (added: Added) => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  const check = useCheckExpenseBank()
  const saving = useSaveBank(onAdded)

  // As soon as both are here, in whichever order they came.
  const tryIt = (statement: File | null, template: string | null) => {
    check.reset()
    saving.reset()
    if (statement && template !== null) {
      check.mutate({ data: { file: statement, template } })
    }
  }
  const { data: found } = check
  const template = found?.template
  if (file && found?.whole && !found.problem && template) {
    return (
      <Right
        found={found}
        name={template.bank}
        pending={saving.pending}
        error={saving.error}
        onSave={(bank) => saving.save(file, { ...template, bank }, false)}
        onOther={() => {
          saving.reset()
          check.reset()
        }}
      />
    )
  }
  return (
    <>
      <AssistantSteps
        intro={s('banks.intro')}
        before={
          <Step
            number={1}
            title={s('banks.statement')}
            text={file ? undefined : s('banks.statementText')}
          >
            {file ? (
              <p className="flex w-full min-w-0 items-center gap-2.5 font-medium">
                <FileCheck2
                  aria-hidden="true"
                  className="size-5.5 shrink-0 text-on-tone-container"
                />
                <span className="min-w-0 wrap-anywhere">
                  {file.name}
                  <small className="block text-sm/5 font-normal text-muted-foreground">
                    {sizeText(file.size, language)}
                  </small>
                </span>
              </p>
            ) : null}
            <Button
              variant={file ? 'secondary' : 'default'}
              disabled={!online || check.isPending}
              onClick={() => input.current?.click()}
            >
              {s(file ? 'banks.otherStatement' : 'banks.chooseStatement')}
            </Button>
          </Step>
        }
        ready={file !== null}
        request={request}
        words={{
          fileName: s('banks.fileName'),
          request: s('banks.request'),
          sendTitle: s('assistant.sendStatement'),
          send: s('assistant.sendStatementText'),
          load: s('banks.load'),
        }}
        maxLength={MAX_TEXT}
        checking={check.isPending}
        failure={found ? bankFailure(s, found, language) : null}
        error={check.error}
        hint={answer !== null && !file ? s('banks.needStatement') : undefined}
        onAnswer={(text) => {
          setAnswer(text)
          tryIt(file, text)
        }}
        onRetry={() => tryIt(file, answer)}
      >
        {file && template && !found.problem ? (
          <>
            <Button
              variant="ghost"
              disabled={!online || check.isPending}
              pending={saving.pending}
              onClick={() =>
                void saving.save(file, template, true).catch(() => undefined)
              }
            >
              {s('partly.asIs')}
            </Button>
            {saving.error ? (
              <p role="alert" className="w-full text-sm text-destructive">
                {errorMessage(t, saving.error)}
              </p>
            ) : null}
          </>
        ) : null}
      </AssistantSteps>
      <HiddenFile
        input={input}
        label={s('banks.chooseStatement')}
        accept={PDF}
        onFiles={([chosen]) => {
          setFile(chosen)
          tryIt(chosen, answer)
        }}
      />
    </>
  )
}

/** "184 kB" */
function sizeText(bytes: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit: 'kilobyte',
    maximumFractionDigits: 0,
  }).format(Math.max(1, bytes / 1024))
}

/** The template reads the whole statement: what is in it, and the name of the bank. */
function Right({
  found,
  name: given,
  pending,
  error,
  onSave,
  onOther,
}: {
  found: ExpenseBankCheck
  name: string
  pending: boolean
  error: unknown
  onSave: (bank: string) => Promise<void>
  onOther: () => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const { language } = i18n
  const online = useOnline()
  const [name, setName] = useState(given)
  const bank = name.trim()
  const { count = 0, rows = [], currency = 'KZT' } = found
  const money = (minor = 0) => moneyText(minor, currency, language)
  // Without a total of the bank there is nothing to agree with.
  const isEqual = found.gap_minor === 0
  return (
    <>
      <Block>
        <Lead
          title={s(isEqual ? 'fix.right' : 'fix.read')}
          caption={
            found.first && found.last
              ? rangeText(found.first, found.last, language)
              : undefined
          }
        >
          {s(isEqual ? 'banks.right' : 'banks.look')}
        </Lead>
        <div className="divide-y divide-(--outline-variant)">
          <Row title={s('banks.spent')} value={money(found.spent_minor)} />
          <Row
            title={s('banks.received')}
            value={money(found.received_minor)}
          />
        </div>
        <Field
          label={s('banks.name')}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          disabled={pending}
          error={bank ? undefined : s('fields.noName')}
          onChange={({ target }) => setName(target.value)}
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(t, error)}
          </p>
        ) : null}
        <div className="grid gap-2 md:flex md:flex-wrap">
          <Button
            disabled={!online || !bank}
            pending={pending}
            onClick={() => void onSave(bank).catch(() => undefined)}
          >
            {s('banks.save')}
          </Button>
          <Button variant="ghost" disabled={pending} onClick={onOther}>
            {s('assistant.other')}
          </Button>
        </div>
      </Block>
      <Block>
        <FoundRows
          title={s('banks.rows')}
          rows={rows}
          rest={count - rows.length}
        />
      </Block>
      <LeaveGuard
        changed
        text={s('banks.unsaved')}
        canSave={online && Boolean(bank)}
        onSave={() => onSave(bank)}
      />
    </>
  )
}
