import { useQueryClient } from '@tanstack/react-query'
import { FileClock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  getListExpenseWaitingStatementsQueryKey,
  useDropExpenseWaitingStatement,
  useKeepExpenseWaitingStatement,
  useListAssistantConnections,
  useListExpenseWaitingStatements,
  type ExpenseWaitingResponse,
} from '@/api/generated'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CopyButton } from '@/components/CopyButton'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { StatementArt } from '@/illustrations/StatementArt'
import { useOnline } from '@/pwa/online'
import { OVERVIEW } from './addresses'

function useUntil() {
  const { i18n } = useTranslation()
  const format = new Intl.DateTimeFormat(i18n.language, {
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  })
  return ({ expires_at }: ExpenseWaitingResponse) =>
    format.format(new Date(expires_at))
}

function useRefreshWaiting() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      queryKey: getListExpenseWaitingStatementsQueryKey(),
    })
}

/** Leaves the file for the assistant the member has connected. It is the only time a file
 * is kept, so it happens only by this button; without an assistant there is no button. */
export function HandOver({
  file,
  bank,
  onHanded,
}: {
  file: File
  /** Its id; undefined when the file is not of the chosen bank. */
  bank?: string
  onHanded: (waiting: ExpenseWaitingResponse) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const refresh = useRefreshWaiting()
  const connections = useListAssistantConnections({ limit: 1 })
  const keep = useKeepExpenseWaitingStatement({
    mutation: {
      onSuccess: (waiting) => {
        onHanded(waiting)
        return refresh()
      },
    },
  })
  if (!connections.data?.total) return null
  return (
    <>
      <Button
        variant="secondary"
        disabled={!online}
        pending={keep.isPending}
        onClick={() =>
          keep.mutate({ data: { file, ...(bank ? { bank } : {}) } })
        }
      >
        {s('hand.open')}
      </Button>
      {keep.error ? (
        <p role="alert" className="text-center text-sm text-destructive">
          {errorMessage(t, keep.error)}
        </p>
      ) : null}
    </>
  )
}

/** The file waits: what to tell the assistant. */
export function HandedOver({ waiting }: { waiting: ExpenseWaitingResponse }) {
  const { t: s } = useTranslation('expenses')
  const until = useUntil()
  return (
    <Summary
      art={<StatementArt />}
      title={s('hand.title')}
      caption={waiting.name}
      text={s('hand.text', { date: until(waiting) })}
    >
      <CopyButton
        text={s('hand.say')}
        label={s('hand.copy')}
        copied={s('hand.copied')}
      />
      <Button asChild variant="secondary">
        <Link to={OVERVIEW}>{s('questions.toOverview')}</Link>
      </Button>
    </Summary>
  )
}

/** The files that still wait; each can be taken back. */
export function WaitingStatements() {
  const { t: s } = useTranslation('expenses')
  const online = useOnline()
  const until = useUntil()
  const refresh = useRefreshWaiting()
  const list = useListExpenseWaitingStatements()
  const [asking, ask] = useState<ExpenseWaitingResponse | null>(null)
  const drop = useDropExpenseWaitingStatement({
    mutation: {
      onSuccess: () => {
        ask(null)
        showToast({ section: 'expenses', text: s('hand.taken') })
        return refresh()
      },
    },
  })
  if (!list.data?.items.length) return null
  return (
    <Block rows title={s('hand.waiting')}>
      {list.data.items.map((one) => (
        <RowButton
          key={one.id}
          icon={FileClock}
          title={one.name}
          detail={s('hand.until', { date: until(one) })}
          value={s('hand.take')}
          end={null}
          disabled={!online}
          aria-haspopup="dialog"
          onClick={() => {
            drop.reset()
            ask(one)
          }}
        />
      ))}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={() => ask(null)}
        title={s('hand.takeTitle')}
        text={s('hand.takeText')}
        confirm={s('hand.take')}
        pending={drop.isPending}
        error={drop.error}
        onConfirm={() => {
          if (asking) drop.mutate({ waitingId: asking.id })
        }}
      />
    </Block>
  )
}
