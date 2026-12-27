import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  useListExpenseBanks,
  useListExpenseStatements,
  useUploadExpenseStatement,
  type ExpenseBankResponse,
  type ExpenseImportResponse,
  type ExpenseWaitingResponse,
} from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { openerOf } from '@/layout/goBack'
import { OVERVIEW, UPLOAD } from './addresses'
import { FixStatement } from './FixStatement'
import { HandedOver, HandOver } from './HandOver'
import { HiddenFile, PDF } from '@/components/HiddenFile'
import { InnerPage } from './SectionPage'
import { UploadFailed } from './UploadFailed'
import { UploadForm } from './UploadForm'
import { PartlyRead, UploadResult } from './UploadResult'
import { useRefreshExpenses } from './useRefreshExpenses'

/** Statements shown under the form; all of them are on a page of their own. */
const LATEST = 3

type Step = 'result' | 'failed' | 'fix' | 'handed'

/** What came of the last file. The file itself stays only here, in the memory of the page:
 * the server does not keep it, so every next step sends it again. */
type Outcome =
  | { step: 'failed'; error: unknown }
  | { step: 'result'; result: ExpenseImportResponse; asIs: boolean }
  | { step: 'handed'; waiting: ExpenseWaitingResponse }

/** The step an entry of the history stands for. */
function stepOf(state: unknown): Step | null {
  const step =
    typeof state === 'object' && state !== null && 'step' in state
      ? state.step
      : null
  return step === 'result' ||
    step === 'failed' ||
    step === 'fix' ||
    step === 'handed'
    ? step
    : null
}

/**
 * A bank statement, from the choice of the bank to what came of it. The steps are entries
 * of the history at one address, so Back works as on separate pages: from a file that did
 * not fit to the form, from the assistant to what is missing, from the result to the
 * overview. After a reload nothing is left of them, and the page starts from the form.
 */
export function UploadPage() {
  const { t } = useTranslation('expenses')
  const refresh = useRefreshExpenses()
  const banks = useListExpenseBanks()
  const statements = useListExpenseStatements({ limit: LATEST, offset: 0 })
  const [query, setQuery] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const upload = useUploadExpenseStatement({ mutation: { onSuccess: refresh } })
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // Where the form was opened from: the result takes its place in the history.
  const [origin, setOrigin] = useState('')

  const items = banks.data?.items ?? []
  const latest = statements.data?.items ?? []
  // The bank asked for, or the one of the last statement: most people have one.
  const bank: ExpenseBankResponse | undefined =
    items.find(({ id }) => id === query.get('bank')) ??
    items.find(({ name }) => name === latest[0]?.account_name) ??
    items.at(0)

  const asked = stepOf(location.state)
  const step =
    outcome && (asked === outcome.step || asked === 'fix') ? asked : null
  const here = location.pathname + location.search
  const from = openerOf(location, '')

  const toForm = () => {
    upload.reset()
    if (step === 'failed') void navigate(-1)
    else void navigate(here, { replace: true, state: { from } })
  }
  const send = (chosen: File) => {
    if (!bank) return
    const opener = step ? origin : from
    if (step) toForm()
    setOrigin(opener)
    setFile(chosen)
    upload.mutate(
      { data: { file: chosen, bank: bank.id } },
      {
        onSuccess: (result) => {
          setOutcome({ step: 'result', result, asIs: false })
          void navigate(here, {
            replace: true,
            state: { from: opener, step: 'result' },
          })
        },
        // A failure stands over the form: Back returns to it.
        onError: (error) => {
          setOutcome({ step: 'failed', error })
          void navigate(here, { state: { from: UPLOAD, step: 'failed' } })
        },
      },
    )
  }
  /** The same file once more, with the member's word that something may be missing, or
   * with an answer of an assistant. */
  const add = (answer: string | null, asIs: boolean) => {
    if (!bank || !file) return
    upload.mutate(
      {
        data: {
          file,
          bank: bank.id,
          as_is: asIs,
          ...(answer === null ? {} : { answer }),
        },
      },
      {
        onSuccess: (result) => {
          setOutcome({ step: 'result', result, asIs })
          if (step === 'fix') void navigate(-1)
        },
      },
    )
  }

  /** The file stays on the server for the member's own assistant. */
  const handed = (waiting: ExpenseWaitingResponse) => {
    setOutcome({ step: 'handed', waiting })
    void navigate(here, {
      replace: true,
      state: { from: origin, step: 'handed' },
    })
  }

  const partly =
    outcome?.step === 'result' && outcome.result.status === 'partly'
  const isForm = step === null || (step === 'fix' && !partly)
  return (
    <InnerPage
      title={t(step === 'fix' && partly ? 'fix.title' : 'upload.title')}
      back={step === 'failed' || step === 'fix' ? UPLOAD : OVERVIEW}
      wide={isForm}
      offline={t('upload.offline')}
    >
      {banks.isError ? (
        <LoadFailed error={banks.error} onRetry={() => void banks.refetch()} />
      ) : !bank || statements.isPending ? (
        <PageLoading shape="rows" />
      ) : isForm || !outcome || !file ? (
        <UploadForm
          banks={items}
          bank={bank}
          statements={latest}
          total={statements.data?.total ?? 0}
          reading={upload.isPending}
          onBank={(id) =>
            setQuery(
              { bank: id },
              { replace: true, state: { from }, preventScrollReset: true },
            )
          }
          onFile={() => input.current?.click()}
        />
      ) : outcome.step === 'failed' ? (
        <UploadFailed
          error={outcome.error}
          bank={bank.name}
          onFile={() => input.current?.click()}
          onBank={toForm}
          onRetry={() => send(file)}
          other={<HandOver file={file} onHanded={handed} />}
        />
      ) : outcome.step === 'handed' ? (
        <HandedOver waiting={outcome.waiting} />
      ) : !partly ? (
        <UploadResult
          result={outcome.result}
          asIs={outcome.asIs}
          onMore={toForm}
        />
      ) : step === 'fix' ? (
        <FixStatement
          file={file}
          bank={bank.id}
          result={outcome.result}
          pending={upload.isPending}
          error={upload.error}
          onAdd={add}
        />
      ) : (
        <PartlyRead
          result={outcome.result}
          pending={upload.isPending}
          error={upload.error}
          onFix={() => {
            upload.reset()
            void navigate(here, { state: { from: UPLOAD, step: 'fix' } })
          }}
          onAdd={() => add(null, true)}
          onLeave={toForm}
          other={<HandOver file={file} bank={bank.id} onHanded={handed} />}
        />
      )}
      <HiddenFile
        input={input}
        label={t('upload.choose')}
        accept={PDF}
        onFiles={([chosen]) => send(chosen)}
      />
    </InnerPage>
  )
}
