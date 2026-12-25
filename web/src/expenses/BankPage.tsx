import type { TFunction } from 'i18next'
import { ClipboardPaste, FileCheck2, FileUp } from 'lucide-react'
import { useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import {
  useCheckExpenseBank,
  useGetExpenseBankRequest,
  type BankTemplate,
  type ExpenseBankCheck,
  type ExpenseImportResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { PasteSheet } from '@/components/PasteSheet'
import { Step } from '@/components/Step'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { UPLOAD, uploadAddress } from './addresses'
import { BankPreview } from './BankPreview'
import { noteForAssistant, problemText } from './bankProblems'
import { RequestButtons } from './RequestButtons'
import { InnerPage } from './SectionPage'
import { UploadResult } from './UploadResult'

/** The API takes a template of so many characters. */
const MAX_TEXT = 50_000

/** What a template found, and the statement it was tried on. */
export interface Tried {
  check: ExpenseBankCheck
  template: BankTemplate
  statement: File
}

/** A bank the section does not know: any assistant describes its statement by the
 * request, the section reads the same statement by that and shows what it sees, and only
 * then the bank is kept. With an id, a new template takes the place of the bank's. */
export function BankPage() {
  const { t } = useTranslation('expenses')
  const { bankId: asked } = useParams()
  const bankId = asked === 'new' ? null : (asked ?? null)
  const request = useGetExpenseBankRequest()
  const [statement, setStatement] = useState<File | null>(null)
  const [tried, setTried] = useState<Tried | null>(null)
  const [uploaded, setUploaded] = useState<ExpenseImportResponse | null>(null)
  const [changed, setChanged] = useState(false)
  return (
    <InnerPage
      title={bankId ? t('banks.changeTitle') : t('banks.title')}
      back={UPLOAD}
    >
      {uploaded ? (
        <UploadResult result={uploaded} />
      ) : changed && bankId ? (
        <Block role="status" title={t('banks.changed')}>
          <p>{t('banks.changedText')}</p>
          <Button asChild className="md:justify-self-start md:px-8">
            <Link to={uploadAddress(bankId)}>{t('banks.toUpload')}</Link>
          </Button>
        </Block>
      ) : tried ? (
        <BankPreview
          tried={tried}
          bankId={bankId}
          onUploaded={setUploaded}
          onChanged={() => setChanged(true)}
          onBack={() => setTried(null)}
        />
      ) : request.data ? (
        <Steps
          request={request.data.text}
          statement={statement}
          onStatement={setStatement}
          onRead={setTried}
        />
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

interface Failure {
  text: string
  /** What the assistant corrects itself by, when it can. */
  note?: string
}

function failureOf(t: TFunction<'expenses'>, check: ExpenseBankCheck): Failure {
  // A scan: pictures of pages without a text. No template helps.
  if (check.problem === 'nothing_read' && !check.seen?.trim()) {
    return { text: t('banks.scan') }
  }
  return { text: problemText(t, check), note: noteForAssistant(t, check) }
}

function Steps({
  request,
  statement,
  onStatement,
  onRead,
}: {
  request: string
  statement: File | null
  onStatement: (file: File) => void
  onRead: (tried: Tried) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const statementInput = useRef<HTMLInputElement>(null)
  const answerInput = useRef<HTMLInputElement>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const check = useCheckExpenseBank()

  // As soon as both are here, in whichever order they came.
  const tryIt = (file: File | null, template: string | null) => {
    setFailure(null)
    check.reset()
    if (!file || template === null) return
    check.mutate(
      { data: { file, template } },
      {
        onSuccess: (found) => {
          if (found.problem || !found.template) {
            setFailure(failureOf(s, found))
          } else {
            onRead({ check: found, template: found.template, statement: file })
          }
        },
      },
    )
  }
  const load = (text: string) => {
    setPasting(false)
    if (text.length > MAX_TEXT) {
      setAnswer(null)
      setFailure({ text: s('banks.tooBig') })
      return
    }
    setAnswer(text)
    tryIt(statement, text)
  }
  const error = check.error ? errorMessage(t, check.error) : null
  return (
    <>
      <Block>
        <p>{s('banks.intro')}</p>
        <ol className="grid gap-6">
          <Step
            number={1}
            title={s('banks.statement')}
            text={statement ? undefined : s('banks.statementText')}
          >
            {statement ? (
              <p className="flex w-full min-w-0 items-center gap-2">
                <FileCheck2 aria-hidden="true" className="size-5 shrink-0" />
                <span className="min-w-0 break-words">{statement.name}</span>
              </p>
            ) : null}
            <Button
              variant={statement ? 'secondary' : 'default'}
              disabled={!online || check.isPending}
              onClick={() => statementInput.current?.click()}
            >
              <FileUp />
              {s(statement ? 'banks.otherStatement' : 'banks.chooseStatement')}
            </Button>
          </Step>
          <Step
            number={2}
            title={s('banks.request')}
            text={s('banks.requestText')}
          >
            <RequestButtons
              request={request}
              fileName={s('banks.fileName')}
              sent={sent || !statement}
              onSent={() => setSent(true)}
            />
          </Step>
          <Step
            number={3}
            title={s('banks.attach')}
            text={s('banks.attachText')}
          />
          <Step
            number={4}
            title={s('banks.load')}
            text={failure || error ? undefined : s('banks.loadText')}
          >
            {(failure ?? error) ? (
              <p role="alert" className="w-full text-destructive">
                {failure?.text ?? error}
              </p>
            ) : answer !== null && !statement ? (
              <p role="status" className="w-full font-medium">
                {s('banks.needStatement')}
              </p>
            ) : null}
            {failure?.note ? (
              <div className="grid w-full gap-2">
                <CopyButton
                  className="md:justify-self-start"
                  text={failure.note}
                  label={s('assistant.copyError')}
                  copied={s('assistant.copied')}
                />
                <p className="text-sm/5 text-muted-foreground">
                  {s('banks.noteText')}
                </p>
              </div>
            ) : null}
            <Button
              variant={sent && !failure?.note ? 'default' : 'secondary'}
              disabled={!online}
              pending={check.isPending}
              onClick={() => answerInput.current?.click()}
            >
              <FileUp />
              {s(check.isPending ? 'upload.reading' : 'banks.chooseAnswer')}
            </Button>
            <Button
              variant="secondary"
              disabled={!online || check.isPending}
              onClick={() => setPasting(true)}
            >
              <ClipboardPaste />
              {s('assistant.paste')}
            </Button>
          </Step>
        </ol>
      </Block>
      <HiddenFile
        input={statementInput}
        label={s('banks.chooseStatement')}
        accept=".pdf,application/pdf"
        onFile={(file) => {
          onStatement(file)
          tryIt(file, answer)
        }}
      />
      <HiddenFile
        input={answerInput}
        label={s('banks.chooseAnswer')}
        accept=".json,.txt,.md,application/json,text/plain,text/markdown"
        onFile={(file) => {
          // Four bytes a character at most.
          if (file.size > MAX_TEXT * 4) load(' '.repeat(MAX_TEXT + 1))
          else void file.text().then(load)
        }}
      />
      {pasting ? (
        <PasteSheet
          title={s('assistant.paste')}
          text={s('assistant.pasteText')}
          label={s('assistant.pasteLabel')}
          submit={s('assistant.check')}
          pending={false}
          error={null}
          onCheck={load}
          onClose={() => setPasting(false)}
        />
      ) : null}
    </>
  )
}

function HiddenFile({
  input,
  label,
  accept,
  onFile,
}: {
  input: RefObject<HTMLInputElement | null>
  label: string
  accept: string
  onFile: (file: File) => void
}) {
  return (
    <input
      ref={input}
      type="file"
      hidden
      aria-label={label}
      accept={accept}
      onChange={({ target }) => {
        const [chosen] = target.files ?? []
        // The same file can be chosen again after it was corrected.
        target.value = ''
        if (chosen) onFile(chosen)
      }}
    />
  )
}
