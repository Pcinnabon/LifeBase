import { ClipboardPaste, Download, FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams } from 'react-router'
import {
  useCheckProgram,
  useGetProgram,
  useGetProgramRequest,
  useGetProgramUpdateRequest,
  type AssistantRequest,
  type ProgramCheck,
  type RequestResults,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { CopyButton } from '@/components/CopyButton'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { PasteSheet } from '@/components/PasteSheet'
import { Step } from '@/components/Step'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useCloseTarget } from '@/layout/closeTarget'
import { openerOf } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { downloadText } from '@/lib/download'
import { NEW_PREVIEW, programAddress, PROGRAMS } from '../addresses'
import type { Handover } from './handover'
import { problemText } from './mistakes'

/** The API takes a text of 300 000 characters; a program is far smaller. */
const MAX_TEXT = 300_000

/** A new program from any AI assistant: the request goes out as a text or a file, the
 * program comes back the same way. */
export function NewByAssistantPage() {
  const { t } = useTranslation('workouts')
  const request = useGetProgramRequest()
  return (
    <Assistant title={t('assistant.title')} back={PROGRAMS} request={request} />
  )
}

/** The next version of a program: the request holds the program and its results. */
export function UpdateByAssistantPage() {
  const { t } = useTranslation('workouts')
  const { programId = '' } = useParams()
  const program = useGetProgram(programId)
  const request = useGetProgramUpdateRequest(programId)
  const name = program.data?.document.name
  return (
    <Assistant
      title={name ? t('assistant.updateTitle', { name }) : t('assistant.title')}
      back={programAddress(programId)}
      program={{ id: programId, name: name ?? '' }}
      request={request}
    />
  )
}

function Assistant({
  title,
  back,
  program,
  request,
}: {
  title: string
  back: string
  program?: { id: string; name: string }
  request: {
    data: AssistantRequest | undefined
    isError: boolean
    error: unknown
    refetch: () => unknown
  }
}) {
  const close = useCloseTarget()
  const location = useLocation()
  return (
    <Page
      title={title}
      section="workouts"
      back={openerOf(location, back)}
      close={close}
    >
      {request.data ? (
        <Steps request={request.data} program={program} />
      ) : request.isError ? (
        <LoadFailed
          error={request.error}
          onRetry={() => void request.refetch()}
        />
      ) : (
        <PageLoading shape="rows" />
      )}
    </Page>
  )
}

/** Why an answer cannot be used, with its own words for the assistant. */
type Failure = { text: string; check?: ProgramCheck }

function Steps({
  request: { text, results },
  program,
}: {
  request: AssistantRequest
  program?: { id: string; name: string }
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const navigate = useNavigate()
  const location = useLocation()
  const file = useRef<HTMLInputElement>(null)
  // Once the request is out, the next step is the main one.
  const [sent, setSent] = useState(false)
  const [refused, setRefused] = useState(false)
  const [open, setOpen] = useState<'inside' | 'paste' | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const check = useCheckProgram({
    mutation: {
      onSuccess: (found) => {
        setOpen(null)
        if (found.document || found.problem === 'invalid') {
          const handover: Handover = { check: found, programId: program?.id }
          void navigate(NEW_PREVIEW, {
            state: { from: location.pathname, handover },
          })
        } else {
          setFailure({ text: problemText(s, found), check: found })
        }
      },
    },
  })
  const load = (answer: string) => {
    setFailure(null)
    if (answer.length > MAX_TEXT) {
      setOpen(null)
      setFailure({ text: s('assistant.tooBig') })
    } else {
      check.mutate({ data: { text: answer } })
    }
  }
  const error = check.error && !open ? errorMessage(t, check.error) : null
  return (
    <>
      <Block>
        <ol className="grid gap-6">
          <Step
            number={1}
            title={s('assistant.send')}
            text={
              !results
                ? s('assistant.sendText')
                : results.workouts > 0
                  ? s('assistant.sendUpdate', { count: results.workouts })
                  : s('assistant.sendUpdateNone')
            }
          >
            <CopyButton
              variant={sent ? 'secondary' : 'default'}
              text={text}
              label={s('assistant.copy')}
              copied={s('assistant.copied')}
              onCopied={() => {
                setSent(true)
                setRefused(false)
              }}
              onFailed={() => setRefused(true)}
            />
            <Button
              variant="secondary"
              onClick={() => {
                downloadText(s('assistant.fileName'), text, 'text/plain')
                setSent(true)
              }}
            >
              <Download />
              {s('assistant.download')}
            </Button>
            <Button variant="ghost" onClick={() => setOpen('inside')}>
              {s('assistant.inside')}
            </Button>
            {refused ? (
              <p role="alert" className="w-full text-sm text-destructive">
                {s('assistant.copyFailed')}
              </p>
            ) : null}
          </Step>
          <Step
            number={2}
            title={s('assistant.answer')}
            text={s(
              program ? 'assistant.answerUpdate' : 'assistant.answerText',
            )}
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
              pending={check.isPending && open !== 'paste'}
              onClick={() => file.current?.click()}
            >
              <FileUp />
              {s('assistant.chooseFile')}
            </Button>
            <Button variant="secondary" onClick={() => setOpen('paste')}>
              <ClipboardPaste />
              {s('assistant.paste')}
            </Button>
            {failure?.check ? (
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
        hidden
        aria-label={s('assistant.chooseFile')}
        accept=".json,.txt,.md,application/json,text/plain,text/markdown"
        onChange={({ target }) => {
          const [chosen] = target.files ?? []
          // The same file can be chosen again after it was corrected.
          target.value = ''
          if (!chosen) return
          if (chosen.size > MAX_TEXT * 4) {
            setFailure({ text: s('assistant.tooBig') })
            return
          }
          void chosen.text().then(load)
        }}
      />
      {open === 'inside' ? (
        <Inside
          program={program?.name}
          results={results}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === 'paste' ? (
        <PasteSheet
          title={s('assistant.paste')}
          text={s('assistant.pasteText')}
          label={s('assistant.pasteLabel')}
          submit={s('assistant.check')}
          pending={check.isPending}
          error={check.error}
          onCheck={load}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  )
}

/** What the member is about to give to another company, in a few lines. */
function Inside({
  program,
  results,
  onClose,
}: {
  program?: string
  results?: RequestResults | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('workouts')
  const rows: [title: string, value: string][] = results
    ? [
        [s('assistant.program'), program ?? ''],
        [
          s('assistant.results'),
          s('document.workouts', { count: results.workouts }),
        ],
        [
          s('assistant.missed'),
          results.missed > 0
            ? s('assistant.missedValue', { count: results.missed })
            : '0',
        ],
        [s('assistant.notes'), String(results.notes)],
      ]
    : [
        [s('assistant.asksFirst'), s('assistant.asksFirstText')],
        [s('assistant.then'), s('assistant.thenText')],
        [s('assistant.suggests'), s('assistant.suggestsText')],
        [s('assistant.sends'), s('assistant.sendsText')],
      ]
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent sheet aria-describedby={undefined}>
        <DialogTitle>{s('assistant.inside')}</DialogTitle>
        <dl className="divide-y divide-(--outline-variant)">
          {rows.map(([title, value]) => (
            <div key={title} className="grid gap-0.5 py-3">
              <dt className="text-sm/5 text-muted-foreground">{title}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{t('common.close')}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
