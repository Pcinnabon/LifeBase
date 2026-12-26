import { ClipboardPaste, FileUp } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Block } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { ANSWER, HiddenFile } from '@/components/HiddenFile'
import { PasteSheet } from '@/components/PasteSheet'
import { Step } from '@/components/Step'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import type { Failure } from './failure'
import { RequestButtons } from './RequestButtons'

/**
 * The same three steps wherever an assistant of the member's choice helps: a new bank, a
 * statement read in part, receipts, recipes. The request goes out, the answer comes back, and one
 * that does not fit always looks the same: why, and notes to send back.
 */
export function AssistantSteps({
  intro,
  before,
  ready = true,
  request,
  requestFailed,
  words,
  maxLength,
  multiple = false,
  checking,
  failure,
  error,
  hint,
  children,
  onAnswer,
  onRetry,
}: {
  /** What all of it is for. */
  intro?: string
  /** What comes first: a step of the page's own, number 1. */
  before?: ReactNode
  /** The first step is done: the request is the main thing now. */
  ready?: boolean
  /** Null while it is being put together. */
  request: string | null
  /** It could not be put together. */
  requestFailed?: { error: unknown; onRetry: () => void }
  words: {
    fileName: string
    request: string
    sendTitle: string
    send: string
    load: string
  }
  /** What the API takes, in characters. */
  maxLength: number
  /** Several answers are read as one. */
  multiple?: boolean
  checking: boolean
  failure: Failure | null
  /** The check itself failed: no network, a server that is busy. */
  error: unknown
  /** Instead of what the third step says. */
  hint?: string
  /** One more way out under a failure. */
  children?: ReactNode
  onAnswer: (text: string) => void
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistant')
  const online = useOnline()
  const file = useRef<HTMLInputElement>(null)
  // Once the request is out, the next step is the main one; so with the notes.
  const [sent, setSent] = useState(false)
  const [noted, setNoted] = useState<Failure | null>(null)
  const [pasting, setPasting] = useState(false)
  const [tooBig, setTooBig] = useState(false)
  const first = before ? 2 : 1
  const problem = tooBig
    ? s('steps.tooBig')
    : error
      ? errorMessage(t, error)
      : failure?.text
  const note = tooBig || error ? undefined : failure?.note
  const isNoteMain = note !== undefined && noted !== failure

  const load = (text: string) => {
    setPasting(false)
    setTooBig(text.length > maxLength)
    if (text.length <= maxLength) onAnswer(text)
  }
  const loadFiles = async (files: File[]) => {
    // Four bytes a character at most.
    if (files.some(({ size }) => size > maxLength * 4)) {
      setTooBig(true)
      return
    }
    const texts = await Promise.all(files.map((one) => one.text()))
    load(texts.join('\n'))
  }
  return (
    <>
      <Block>
        {intro ? <p className="text-muted-foreground">{intro}</p> : null}
        <ol className="grid gap-6">
          {before}
          <Step number={first} title={s('steps.request')} text={words.request}>
            {requestFailed ? (
              <>
                <p role="alert" className="w-full text-destructive">
                  {errorMessage(t, requestFailed.error)}
                </p>
                <Button disabled={!online} onClick={requestFailed.onRetry}>
                  {t('common.retry')}
                </Button>
              </>
            ) : (
              <RequestButtons
                request={request}
                fileName={words.fileName}
                sent={sent || !ready}
                onSent={() => setSent(true)}
              />
            )}
          </Step>
          <Step
            number={first + 1}
            title={words.sendTitle}
            text={`${words.send} ${s('steps.youSend')}`}
          />
          <Step
            number={first + 2}
            title={s('steps.load')}
            text={(problem ?? hint) ? undefined : words.load}
          >
            {problem ? (
              <p role="alert" className="w-full text-destructive">
                {problem}
              </p>
            ) : hint ? (
              <p role="status" className="w-full font-medium">
                {hint}
              </p>
            ) : null}
            {note !== undefined ? (
              <CopyButton
                key={note}
                variant={isNoteMain ? 'default' : 'secondary'}
                text={note}
                label={s('steps.copyNote')}
                copied={s('steps.copied')}
                onCopied={() => setNoted(failure)}
              />
            ) : null}
            {error && !tooBig ? (
              <Button disabled={!online} pending={checking} onClick={onRetry}>
                {t('common.retry')}
              </Button>
            ) : null}
            <Button
              variant={
                sent && !isNoteMain && !(error && !tooBig)
                  ? 'default'
                  : 'secondary'
              }
              disabled={!online}
              pending={checking && !error}
              onClick={() => file.current?.click()}
            >
              <FileUp />
              {s(checking ? 'steps.checking' : 'steps.chooseAnswer')}
            </Button>
            <Button
              variant="secondary"
              disabled={!online || checking}
              onClick={() => setPasting(true)}
            >
              <ClipboardPaste />
              {s('steps.paste')}
            </Button>
            {problem ? children : null}
            {note !== undefined && failure?.aboutNote ? (
              <p className="w-full text-sm/5 text-muted-foreground">
                {failure.aboutNote}
              </p>
            ) : null}
          </Step>
        </ol>
      </Block>
      <HiddenFile
        input={file}
        label={s('steps.chooseAnswer')}
        accept={ANSWER}
        multiple={multiple}
        onFiles={(files) => void loadFiles(files)}
      />
      {pasting ? (
        <PasteSheet
          title={s('steps.paste')}
          text={s('steps.pasteText')}
          label={s('steps.pasteLabel')}
          submit={s('steps.check')}
          pending={false}
          error={null}
          onCheck={load}
          onClose={() => setPasting(false)}
        />
      ) : null}
    </>
  )
}
