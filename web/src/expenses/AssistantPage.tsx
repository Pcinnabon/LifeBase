import type { TFunction } from 'i18next'
import { ClipboardPaste, FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useCheckExpenseReceipts,
  useGetExpenseReceiptsRequest,
  type ExpenseReceiptsAdded,
  type ExpenseReceiptsCheck,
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
import { OVERVIEW, QUESTIONS } from './addresses'
import { ReadReceipts } from './ReadReceipts'
import { RequestButtons } from './RequestButtons'
import { InnerPage } from './SectionPage'

/** The API takes a text of a million characters. */
const MAX_TEXT = 1_000_000

/** Receipts read by any AI assistant: the request goes out as a text or a file, the
 * receipts come back the same way, and the member looks them through. */
export function AssistantPage() {
  const { t } = useTranslation('expenses')
  const request = useGetExpenseReceiptsRequest()
  const [check, setCheck] = useState<ExpenseReceiptsCheck | null>(null)
  const [added, setAdded] = useState<ExpenseReceiptsAdded | null>(null)
  return (
    <InnerPage title={t('assistant.title')} back={OVERVIEW}>
      {added ? (
        <Added
          result={added}
          onMore={() => {
            setAdded(null)
            setCheck(null)
          }}
        />
      ) : check ? (
        <ReadReceipts
          check={check}
          onAdded={setAdded}
          onBack={() => setCheck(null)}
        />
      ) : request.data ? (
        <Steps request={request.data.text} onRead={setCheck} />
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

/** Why there are no receipts in the answer, and what to do. */
function problemText(
  t: TFunction<'expenses'>,
  { problem, near, line }: ExpenseReceiptsCheck,
): string {
  switch (problem) {
    case 'cut':
      return near ? t('assistant.cutNear', { name: near }) : t('assistant.cut')
    case 'broken':
      return line ? t('assistant.brokenLine', { line }) : t('assistant.broken')
    case 'foreign':
      return t('assistant.foreign')
    case 'empty':
      return t('assistant.empty')
    case 'too_many':
      return t('assistant.tooMany')
    default:
      return t('assistant.noJson')
  }
}

function Steps({
  request,
  onRead,
}: {
  request: string
  onRead: (check: ExpenseReceiptsCheck) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const file = useRef<HTMLInputElement>(null)
  // Once the request is out, the next step is the main one.
  const [sent, setSent] = useState(false)
  const [pasting, setPasting] = useState(false)
  // `forAssistant`: it can correct the answer when it reads this.
  const [failure, setFailure] = useState<{
    text: string
    forAssistant: boolean
  } | null>(null)
  const check = useCheckExpenseReceipts({
    mutation: {
      onSuccess: (found) => {
        setPasting(false)
        if (found.problem) {
          setFailure({ text: problemText(s, found), forAssistant: true })
        } else {
          onRead(found)
        }
      },
    },
  })
  const tooBig = () => {
    setPasting(false)
    setFailure({ text: s('assistant.tooBig'), forAssistant: false })
  }
  const load = (answer: string) => {
    setFailure(null)
    if (answer.length > MAX_TEXT) tooBig()
    else check.mutate({ data: { text: answer } })
  }
  const loadFiles = async (chosen: File[]) => {
    check.reset()
    if (chosen.some(({ size }) => size > MAX_TEXT * 4)) {
      tooBig()
      return
    }
    // Several answers are read as one, piece by piece.
    const texts = await Promise.all(chosen.map((one) => one.text()))
    load(texts.join('\n'))
  }
  const error = check.error && !pasting ? errorMessage(t, check.error) : null
  return (
    <>
      <Block>
        <ol className="grid gap-6">
          <Step
            number={1}
            title={s('assistant.send')}
            text={s('assistant.sendText')}
          >
            <RequestButtons
              request={request}
              fileName={s('assistant.fileName')}
              sent={sent}
              onSent={() => setSent(true)}
            />
          </Step>
          <Step
            number={2}
            title={s('assistant.photos')}
            text={s('assistant.photosText')}
          />
          <Step
            number={3}
            title={s('assistant.load')}
            text={failure ? undefined : s('assistant.loadText')}
          >
            {(failure ?? error) ? (
              <p role="alert" className="w-full text-destructive">
                {failure?.text ?? error}
              </p>
            ) : null}
            <Button
              variant={sent ? 'default' : 'secondary'}
              disabled={!online}
              pending={check.isPending && !pasting}
              onClick={() => file.current?.click()}
            >
              <FileUp />
              {s('assistant.chooseFile')}
            </Button>
            <Button
              variant="secondary"
              disabled={!online}
              onClick={() => {
                check.reset()
                setPasting(true)
              }}
            >
              <ClipboardPaste />
              {s('assistant.paste')}
            </Button>
            {failure?.forAssistant ? (
              <CopyButton
                variant="ghost"
                text={failure.text}
                label={s('assistant.copyError')}
                copied={s('assistant.copied')}
              />
            ) : null}
          </Step>
        </ol>
      </Block>
      <input
        ref={file}
        type="file"
        multiple
        hidden
        aria-label={s('assistant.chooseFile')}
        accept=".json,.txt,.md,application/json,text/plain,text/markdown"
        onChange={({ target }) => {
          const chosen = [...(target.files ?? [])]
          // The same file can be chosen again after it was corrected.
          target.value = ''
          if (chosen.length > 0) void loadFiles(chosen)
        }}
      />
      {pasting ? (
        <PasteSheet
          title={s('assistant.paste')}
          text={s('assistant.pasteText')}
          label={s('assistant.pasteLabel')}
          submit={s('assistant.check')}
          pending={check.isPending}
          error={check.error}
          onCheck={load}
          onClose={() => setPasting(false)}
        />
      ) : null}
    </>
  )
}

function Added({
  result: { added, matched, skipped, to_review },
  onMore,
}: {
  result: ExpenseReceiptsAdded
  onMore: () => void
}) {
  const { t } = useTranslation('expenses')
  return (
    <Block role="status" title={t('assistant.ready')}>
      <p>
        {[
          t('assistant.added', { count: added }),
          skipped > 0 ? t('assistant.skipped', { count: skipped }) : null,
        ]
          .filter(Boolean)
          .join('. ')}
      </p>
      {added > 0 ? (
        <p className="text-sm/5 text-muted-foreground">
          {matched > 0
            ? t('assistant.matched', { count: matched })
            : t('receipt.alone')}
        </p>
      ) : null}
      <div className="grid gap-3 md:flex">
        {to_review > 0 ? (
          <Button asChild>
            <Link to={QUESTIONS}>{t('questions.answer')}</Link>
          </Button>
        ) : null}
        <Button asChild variant={to_review > 0 ? 'secondary' : 'default'}>
          <Link to={OVERVIEW}>{t('questions.toOverview')}</Link>
        </Button>
        <Button variant="ghost" onClick={onMore}>
          {t('assistant.more')}
        </Button>
      </div>
    </Block>
  )
}
