import { useQueryClient } from '@tanstack/react-query'
import { KeyRound, Link2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  getListAssistantConnectionsQueryKey,
  useCreateAssistantKey,
  useDeleteAssistantConnection,
  useListAssistantActions,
  useListAssistantConnections,
  type AssistantConnectionResponse,
  type AssistantKeyCreated,
  type AssistantPermission,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { formatLongDate } from '@/auth/session'
import { Block, Row, RowButton } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CopyButton } from '@/components/CopyButton'
import { Field } from '@/components/Field'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import type { PanelProps } from '@/profile/panel'
import { useOnline } from '@/pwa/online'
import { PermissionRows } from './Permissions'
import { chosen, USUAL, usePermissionsLine } from './permissionWords'
import { addAssistantsTexts } from './texts'

addAssistantsTexts()

/** Far more than the server lets a member have. */
const ALL = { limit: 100 } as const
const LATEST_ACTIONS = 20
const DAYS = ['30', '90', '365'] as const

/** The assistants of the member: how to connect one, what each may do and has done. */
export function AssistantsPanel({ heading }: PanelProps) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const list = useListAssistantConnections(ALL)
  const line = usePermissionsLine()
  const [open, setOpen] = useState<AssistantConnectionResponse | null>(null)
  const [making, setMaking] = useState(false)
  const connections = list.data?.items
  return (
    <>
      <Block heading={heading}>
        <p className="text-[0.9375rem]/5.5 text-muted-foreground">
          {s('text')}
        </p>
        {list.error && !connections ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {errorMessage(t, list.error)}
          </p>
        ) : null}
      </Block>
      {list.data ? (
        <>
          <Block title={s('link.title')}>
            <p className="text-[0.9375rem]/5.5 text-muted-foreground">
              {s('link.text')}
            </p>
            <CopyLine
              label={s('link.address')}
              text={list.data.address}
              button={s('link.copy')}
            />
            <ol className="grid list-decimal gap-1 pl-5 text-[0.9375rem]/5.5">
              <li>{s('link.step1')}</li>
              <li>{s('link.step2')}</li>
              <li>{s('link.step3')}</li>
            </ol>
          </Block>
          <Block title={s('key.title')}>
            <p className="text-[0.9375rem]/5.5 text-muted-foreground">
              {s('key.text')}
            </p>
            <Button
              variant="secondary"
              className="md:min-w-44 md:justify-self-start"
              disabled={!online}
              onClick={() => setMaking(true)}
            >
              {s('key.create')}
            </Button>
          </Block>
        </>
      ) : null}
      {connections ? (
        <Block rows title={s('connected')}>
          {connections.length > 0 ? (
            connections.map((one) => (
              <RowButton
                key={one.id}
                icon={one.kind === 'link' ? Link2 : KeyRound}
                title={one.name}
                detail={`${line(one.permissions)} · ${
                  one.last_used_at
                    ? s('used', {
                        date: formatLongDate(i18n.language, one.last_used_at),
                      })
                    : s('neverUsed')
                }`}
                aria-haspopup="dialog"
                onClick={() => setOpen(one)}
              />
            ))
          ) : (
            <p className="pt-1 pb-3 text-sm/5 text-muted-foreground">
              {s('none')}
            </p>
          )}
        </Block>
      ) : null}
      <Dialog open={making} onOpenChange={setMaking}>
        <DialogContent sheet aria-describedby={undefined}>
          <NewKey onClose={() => setMaking(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={open !== null} onOpenChange={() => setOpen(null)}>
        <DialogContent sheet>
          {open ? (
            <Connection connection={open} onClose={() => setOpen(null)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** A text to copy; when the browser refuses, it can be selected by hand. */
function CopyLine({
  label,
  text,
  button,
}: {
  label: string
  text: string
  button: string
}) {
  const { t: s } = useTranslation('assistants')
  const [failed, setFailed] = useState(false)
  return (
    <div className="grid gap-3">
      <Field
        readOnly
        label={label}
        value={text}
        error={failed ? s('copyFailed') : undefined}
        onFocus={(event) => event.target.select()}
      />
      <CopyButton
        className="md:min-w-44 md:justify-self-start"
        text={text}
        label={button}
        copied={s('copied')}
        onCopied={() => setFailed(false)}
        onFailed={() => setFailed(true)}
      />
    </div>
  )
}

function useRefreshConnections() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({
      queryKey: getListAssistantConnectionsQueryKey(),
    })
}

/** A key for a program that cannot sign in by a link, then the text to copy, once. */
function NewKey({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const refresh = useRefreshConnections()
  const [name, setName] = useState('')
  const [allowed, setAllowed] = useState<AssistantPermission[]>(USUAL)
  const [days, setDays] = useState<(typeof DAYS)[number]>('90')
  const create = useCreateAssistantKey({ mutation: { onSuccess: refresh } })
  if (create.data) return <ReadyKey made={create.data} onClose={onClose} />
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        create.mutate({
          data: {
            name: name.trim(),
            permissions: chosen(allowed),
            days: Number(days),
          },
        })
      }}
    >
      <DialogTitle>{s('key.new')}</DialogTitle>
      <Field
        label={s('key.name')}
        hint={s('key.nameHint')}
        value={name}
        maxLength={100}
        onChange={(event) => setName(event.target.value)}
      />
      <PermissionRows value={allowed} onChange={setAllowed} />
      <div className="grid gap-2">
        <p className="text-sm/5 text-muted-foreground">{s('key.days')}</p>
        <Choices
          label={s('key.days')}
          options={DAYS.map((value) => ({
            value,
            label: s('key.daysCount', { count: Number(value) }),
          }))}
          value={days}
          onChange={setDays}
        />
      </div>
      {create.error ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {errorMessage(t, create.error)}
        </p>
      ) : null}
      <DialogFooter>
        <Button
          type="submit"
          disabled={!online || !name.trim()}
          pending={create.isPending}
        >
          {s('key.make')}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ReadyKey({
  made: { text },
  onClose,
}: {
  made: AssistantKeyCreated
  onClose: () => void
}) {
  const { t: s } = useTranslation('assistants')
  const [failed, setFailed] = useState(false)
  return (
    <>
      <DialogTitle>{s('ready.title')}</DialogTitle>
      <DialogDescription>{s('ready.text')}</DialogDescription>
      <textarea
        readOnly
        aria-label={s('ready.label')}
        value={text}
        onFocus={(event) => event.target.select()}
        className="h-44 w-full resize-none rounded-md bg-muted px-3 py-2.5 text-sm/5"
      />
      <p
        role={failed ? 'alert' : undefined}
        className={
          failed
            ? 'text-sm/5 text-destructive'
            : 'text-sm/5 text-muted-foreground'
        }
      >
        {failed ? s('copyFailed') : s('ready.secret')}
      </p>
      <DialogFooter>
        <CopyButton
          text={text}
          label={s('ready.copy')}
          copied={s('copied')}
          onCopied={() => setFailed(false)}
          onFailed={() => setFailed(true)}
        />
        <Button variant="ghost" onClick={onClose}>
          {s('ready.done')}
        </Button>
      </DialogFooter>
    </>
  )
}

/** What a member can tell apart in the log; the rest is "changed something". */
const ACTIONS = {
  create_expense_transaction: 'transaction',
  update_expense_transaction: 'correction',
  add_expense_receipt: 'receipt',
  add_expense_receipts: 'receipt',
  add_expense_waiting_statement: 'statement',
  upload_expense_statement: 'statement',
  keep_expense_waiting_statement: 'file',
  answer_expense_question: 'answer',
  add_expense_bank: 'bank',
  create_expense_category: 'category',
  update_expense_category: 'category',
  delete_expense_transaction: 'delete',
  delete_expense_receipt: 'delete',
  delete_expense_statement: 'delete',
  delete_expense_category: 'delete',
  delete_expense_rule: 'delete',
  delete_expense_bank: 'delete',
} as const

const isNamed = (operation: string): operation is keyof typeof ACTIONS =>
  operation in ACTIONS

/** One assistant: what it may do, what it has changed, and the way to disconnect it. */
function Connection({
  connection,
  onClose,
}: {
  connection: AssistantConnectionResponse
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const refresh = useRefreshConnections()
  const line = usePermissionsLine()
  const [asking, setAsking] = useState(false)
  const actions = useListAssistantActions(connection.id, {
    limit: LATEST_ACTIONS,
  })
  const remove = useDeleteAssistantConnection({
    mutation: {
      onSuccess: () => {
        onClose()
        showToast({ text: s('disconnected') })
        return refresh()
      },
    },
  })
  // Disconnected meanwhile on another device: the list only has to be read again.
  const isGone =
    remove.error instanceof ApiError &&
    remove.error.code === ErrorCode.not_found
  const moment = new Intl.DateTimeFormat(i18n.language, {
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  })
  return (
    <>
      <DialogTitle className="wrap-anywhere">{connection.name}</DialogTitle>
      <DialogDescription>
        {line(connection.permissions)} ·{' '}
        {s('until', {
          date: formatLongDate(i18n.language, connection.expires_at),
        })}
      </DialogDescription>
      <section className="grid">
        <h3 className="font-semibold">{s('log.title')}</h3>
        {actions.data?.items.map(
          ({ id, created_at, operation, status_code }) => (
            <Row
              key={id}
              title={s(
                `log.${isNamed(operation) ? ACTIONS[operation] : 'other'}`,
              )}
              detail={moment.format(new Date(created_at))}
              value={status_code < 400 ? undefined : s('log.refused')}
            />
          ),
        )}
        {actions.data?.items.length === 0 ? (
          <p className="text-sm/5 text-muted-foreground">{s('log.empty')}</p>
        ) : null}
        {actions.error ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {errorMessage(t, actions.error)}
          </p>
        ) : null}
      </section>
      <DialogFooter>
        <Button
          variant="secondary"
          disabled={!online}
          onClick={() => {
            remove.reset()
            setAsking(true)
          }}
        >
          {s('disconnect')}
        </Button>
      </DialogFooter>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={s('disconnectTitle', { name: connection.name })}
        text={s('disconnectText')}
        confirm={s('disconnect')}
        pending={remove.isPending}
        error={isGone ? null : remove.error}
        onConfirm={() => remove.mutate({ connectionId: connection.id })}
      />
    </>
  )
}
