import { useQueryClient } from '@tanstack/react-query'
import {
  ChevronDown,
  ChevronUp,
  Repeat,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  getListAssistantConnectionsQueryKey,
  useDeleteAssistantConnection,
  useListAssistantActions,
  useListAssistantConnections,
  type AssistantConnectionResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Block, RowButton } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Facts } from '@/expenses/Facts'
import type { PanelProps } from '@/profile/panel'
import { useOnline } from '@/pwa/online'
import { ActionPage, Actions, SHOWN } from './Actions'
import { useDay, useMoment } from './moment'
import { NOTICE, TEXT } from './look'
import { NewKeySheet } from './NewKeySheet'
import { PermissionsSheet } from './PermissionsSheet'
import { usePermissionsLine } from './permissionWords'
import { addAssistantsTexts } from './texts'
import { Ways } from './Ways'

addAssistantsTexts()

/** The member's assistant: how to connect one, or what the connected one may do and has
 * done. There is one at a time, a new one takes its place. */
export function AssistantsPanel({ heading }: PanelProps) {
  const { t: s } = useTranslation('assistants')
  const { data, error, refetch } = useListAssistantConnections()
  const [making, setMaking] = useState(false)
  const onKey = () => setMaking(true)
  if (!data) {
    return error ? (
      <LoadFailed error={error} onRetry={() => void refetch()} />
    ) : (
      <PageLoading shape="cards" />
    )
  }
  const connection = data.items[0]
  return (
    <>
      {connection ? (
        <Connected
          key={connection.id}
          heading={heading}
          connection={connection}
          address={data.address}
          onKey={onKey}
        />
      ) : (
        <>
          <Block heading={heading}>
            <p className={TEXT}>{s('text')}</p>
          </Block>
          <Ways address={data.address} onKey={onKey} />
        </>
      )}
      <NewKeySheet
        open={making}
        former={connection?.name}
        onClose={() => setMaking(false)}
      />
    </>
  )
}

function Connected({
  heading,
  connection,
  address,
  onKey,
}: {
  heading: PanelProps['heading']
  connection: AssistantConnectionResponse
  address: string
  onKey: () => void
}) {
  const { t: s } = useTranslation('assistants')
  const day = useDay()
  const moment = useMoment()
  const line = usePermissionsLine()
  const actions = useListAssistantActions(connection.id, { limit: SHOWN })
  const [showsAll, setShowsAll] = useState(false)
  const [another, setAnother] = useState(false)
  const [changing, setChanging] = useState(false)
  const ways = useId()
  const isLink = connection.kind === 'link'
  const latest = actions.data?.items ?? []
  const total = actions.data?.total ?? 0
  return (
    <>
      <Block heading={heading}>
        {actions.data && total === 0 ? (
          <p role="status" className={NOTICE}>
            {s('new')}
          </p>
        ) : null}
        <h3 className="text-base/5 font-bold wrap-anywhere">
          {connection.name}
        </h3>
        <Facts
          facts={[
            [
              s('since'),
              s(isLink ? 'sinceLink' : 'sinceKey', {
                date: day(connection.created_at),
              }),
            ],
            [
              s('used'),
              connection.last_used_at
                ? moment(connection.last_used_at)
                : s('neverUsed'),
            ],
            [s('allowed'), line(connection.permissions)],
            [
              s('keyWorks'),
              isLink ? null : s('until', { date: day(connection.expires_at) }),
            ],
          ]}
        />
        {isLink ? <p className={TEXT}>{s('linkEnds')}</p> : null}
      </Block>
      <Block title={s('log.title')}>
        {actions.error && !actions.data ? (
          <p role="alert" className="text-sm/5 text-destructive">
            {s('log.failed')}
          </p>
        ) : null}
        {actions.data && total === 0 ? (
          <p className={TEXT}>{s('log.empty')}</p>
        ) : null}
        {latest.length > 0 ? <Actions actions={latest} /> : null}
        {total > latest.length ? (
          <Button
            variant="secondary"
            className="md:min-w-44 md:justify-self-start"
            onClick={() => setShowsAll(true)}
          >
            {s('log.all', { count: total })}
          </Button>
        ) : null}
      </Block>
      <Block rows>
        <RowButton
          plain
          icon={SlidersHorizontal}
          title={s('may.change')}
          aria-haspopup="dialog"
          onClick={() => setChanging(true)}
        />
        <Disconnect connection={connection} />
        <RowButton
          plain
          icon={Repeat}
          title={s('another')}
          end={another ? ChevronUp : ChevronDown}
          aria-expanded={another}
          aria-controls={ways}
          onClick={() => setAnother(!another)}
        />
      </Block>
      <div
        id={ways}
        hidden={!another}
        className="flex min-w-0 flex-col gap-3 [&[hidden]]:hidden"
      >
        {another ? (
          <>
            <Block>
              <p className={TEXT}>
                {s('anotherText', { name: connection.name })}
              </p>
            </Block>
            <Ways address={address} onKey={onKey} />
          </>
        ) : null}
      </div>
      <PermissionsSheet
        open={changing}
        connection={connection}
        onClose={() => setChanging(false)}
      />
      <Dialog open={showsAll} onOpenChange={setShowsAll}>
        <DialogContent sheet aria-describedby={undefined}>
          <AllActions connectionId={connection.id} total={total} />
        </DialogContent>
      </Dialog>
    </>
  )
}

const PAGE = 20

function AllActions({
  connectionId,
  total,
}: {
  connectionId: string
  total: number
}) {
  const { t: s } = useTranslation('assistants')
  const [pages, setPages] = useState(1)
  return (
    <>
      <DialogTitle>{s('log.title')}</DialogTitle>
      <div className="divide-y divide-(--outline-variant)">
        {Array.from({ length: pages }, (_, index) => (
          <ActionPage
            key={index}
            connectionId={connectionId}
            limit={PAGE}
            offset={index * PAGE}
          />
        ))}
      </div>
      <p className="text-sm/5 text-muted-foreground">{s('log.kept')}</p>
      {total > pages * PAGE ? (
        <Button variant="secondary" onClick={() => setPages(pages + 1)}>
          {s('log.more')}
        </Button>
      ) : null}
    </>
  )
}

function Disconnect({
  connection,
}: {
  connection: AssistantConnectionResponse
}) {
  const { t: s } = useTranslation('assistants')
  const online = useOnline()
  const queryClient = useQueryClient()
  const [asking, setAsking] = useState(false)
  const remove = useDeleteAssistantConnection()
  const send = () =>
    remove.mutate(
      { connectionId: connection.id },
      {
        onSettled: (_, error) => {
          // Disconnected meanwhile on another device: that is what was asked for.
          const isGone =
            error instanceof ApiError && error.code === ErrorCode.not_found
          if (error && !isGone) return
          setAsking(false)
          showToast({ text: s('disconnected') })
          void queryClient.invalidateQueries({
            queryKey: getListAssistantConnectionsQueryKey(),
          })
        },
      },
    )
  return (
    <>
      <RowButton
        plain
        icon={X}
        title={s('disconnect')}
        end={null}
        disabled={!online}
        className="text-destructive disabled:opacity-50"
        aria-haspopup="dialog"
        onClick={() => {
          remove.reset()
          setAsking(true)
        }}
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={s('disconnectTitle', { name: connection.name })}
        text={s('disconnectText')}
        confirm={s('disconnect')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={send}
      />
    </>
  )
}
