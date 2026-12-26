import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useCheckExpenseStatement,
  type ExpenseImportResponse,
  type ExpenseStatementCheck,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Lead } from '@/components/Lead'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { statementFailure } from './assistantNotes'
import { AssistantSteps } from '@/assistant/AssistantSteps'
import { FoundRows } from './FoundRows'
import { aboutText } from './statementText'

/** The API takes an answer of so many characters. */
const MAX_TEXT = 300_000

/** A statement that was read in part: an assistant of the member's choice looks for the
 * rest. The file is still open, nobody chooses it again. */
export function FixStatement({
  file,
  bank,
  result,
  pending,
  error,
  onAdd,
}: {
  file: File
  /** The id of the bank. */
  bank: string
  /** What was read before. */
  result: ExpenseImportResponse
  pending: boolean
  error: unknown
  /** Adds what was read, together with what the answer has found. */
  onAdd: (answer: string | null, asIs: boolean) => void
}) {
  const { t } = useTranslation()
  const { t: s, i18n } = useTranslation('expenses')
  const online = useOnline()
  const check = useCheckExpenseStatement()
  const [answer, setAnswer] = useState<string | null>(null)
  const send = (text: string) => {
    setAnswer(text)
    check.mutate({ data: { file, bank, answer: text } })
  }
  const found = check.data
  if (found?.whole && !found.problem && answer !== null) {
    return (
      <Found
        found={found}
        about={aboutText(result, i18n.language)}
        pending={pending}
        error={error}
        onAdd={() => onAdd(answer, false)}
        onOther={() => check.reset()}
      />
    )
  }
  // An answer that found a part is added with the rest; one that is no use is left out.
  const useful = found && !found.problem ? answer : null
  return (
    <AssistantSteps
      request={result.request ?? ''}
      words={{
        fileName: s('fix.fileName'),
        request: s('fix.request'),
        sendTitle: s('assistant.sendStatement'),
        send: s('assistant.sendStatementText'),
        load: s('fix.load'),
      }}
      maxLength={MAX_TEXT}
      checking={check.isPending}
      failure={found ? statementFailure(s, found, i18n.language) : null}
      error={check.error}
      onAnswer={send}
      onRetry={() => {
        if (answer !== null) send(answer)
      }}
    >
      <Button
        variant="ghost"
        disabled={!online || check.isPending}
        pending={pending}
        onClick={() => onAdd(useful, true)}
      >
        {s('partly.asIs')}
      </Button>
      {error ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
    </AssistantSteps>
  )
}

function Found({
  found: { found = [], found_total = 0, gap_minor },
  about,
  pending,
  error,
  onAdd,
  onOther,
}: {
  found: ExpenseStatementCheck
  about: string
  pending: boolean
  error: unknown
  onAdd: () => void
  onOther: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  // Without a total of the bank there is nothing to agree with.
  const isEqual = gap_minor === 0
  return (
    <Block>
      <Lead title={s(isEqual ? 'fix.right' : 'fix.read')} caption={about}>
        {s(isEqual ? 'fix.rightText' : 'fix.readText')}
      </Lead>
      {found.length > 0 ? (
        <FoundRows
          title={s('fix.found')}
          rows={found}
          rest={found_total - found.length}
        />
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <div className="grid gap-2 md:flex">
        <Button disabled={!online} pending={pending} onClick={onAdd}>
          {s('fix.add')}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={onOther}>
          {s('assistant.other')}
        </Button>
      </div>
    </Block>
  )
}
