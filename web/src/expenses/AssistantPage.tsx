import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  useCheckExpenseReceipts,
  useGetExpenseReceiptsRequest,
  type ExpenseReceiptsAdded,
  type ExpenseReceiptsCheck,
} from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { StatementArt } from '@/illustrations/StatementArt'
import { ADD, OVERVIEW, QUESTIONS } from './addresses'
import { receiptsFailure } from './assistantNotes'
import { AssistantSteps } from '@/assistant/AssistantSteps'
import { ReadReceipts } from './ReadReceipts'
import { InnerPage } from './SectionPage'

/** The API takes a text of a million characters. */
const MAX_TEXT = 1_000_000

/** Receipts read by any AI assistant: the request goes out as a text or a file, the
 * receipts come back the same way, and the member looks them through. */
export function AssistantPage() {
  const { t } = useTranslation('expenses')
  const request = useGetExpenseReceiptsRequest()
  const [read, setRead] = useState<ExpenseReceiptsCheck | null>(null)
  const [added, setAdded] = useState<ExpenseReceiptsAdded | null>(null)
  return (
    <InnerPage title={t('assistant.title')} back={ADD}>
      {added ? (
        <Added
          result={added}
          onMore={() => {
            setAdded(null)
            setRead(null)
          }}
        />
      ) : read ? (
        <ReadReceipts
          check={read}
          onAdded={setAdded}
          onBack={() => setRead(null)}
        />
      ) : request.data ? (
        <Steps request={request.data.text} onRead={setRead} />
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

function Steps({
  request,
  onRead,
}: {
  request: string
  onRead: (check: ExpenseReceiptsCheck) => void
}) {
  const { t } = useTranslation('expenses')
  const [answer, setAnswer] = useState('')
  const check = useCheckExpenseReceipts({
    mutation: {
      onSuccess: (found) => {
        if (!found.problem) onRead(found)
      },
    },
  })
  const send = (text: string) => {
    setAnswer(text)
    check.mutate({ data: { text } })
  }
  return (
    <AssistantSteps
      request={request}
      words={{
        fileName: t('assistant.fileName'),
        request: t('assistant.receiptsRequest'),
        sendTitle: t('assistant.sendReceipts'),
        send: t('assistant.sendReceiptsText'),
        load: t('assistant.loadReceipts'),
      }}
      maxLength={MAX_TEXT}
      multiple
      checking={check.isPending}
      failure={check.data ? receiptsFailure(t, check.data) : null}
      error={check.error}
      onAnswer={send}
      onRetry={() => send(answer)}
    />
  )
}

function Added({
  result: { added, matched, skipped, to_review: asked },
  onMore,
}: {
  result: ExpenseReceiptsAdded
  onMore: () => void
}) {
  const { t } = useTranslation('expenses')
  const joined =
    matched === 0
      ? null
      : added === 1
        ? t('read.matchedOne')
        : t('read.matched', { count: matched })
  const text =
    added === 0
      ? t('read.nothingText')
      : [
          `${[t('read.added', { count: added }), joined].filter(Boolean).join(', ')}.`,
          skipped > 0 ? t('read.skipped', { count: skipped }) : null,
          asked > 0 ? t('read.ask') : null,
        ]
          .filter(Boolean)
          .join(' ')
  return (
    <Summary
      art={<StatementArt />}
      title={t(added === 0 ? 'read.nothing' : 'read.ready')}
      text={text}
    >
      {asked > 0 ? (
        <Button asChild>
          <Link to={QUESTIONS}>
            {t('questions.answerSome', { count: asked })}
          </Link>
        </Button>
      ) : null}
      <Button asChild variant={asked > 0 ? 'secondary' : 'default'}>
        <Link to={OVERVIEW}>
          {t(asked > 0 ? 'questions.laterToOverview' : 'questions.toOverview')}
        </Link>
      </Button>
      <Button variant="ghost" onClick={onMore}>
        {t('read.more')}
      </Button>
    </Summary>
  )
}
