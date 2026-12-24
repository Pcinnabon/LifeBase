import { Ellipsis, Link as LinkIcon, Plus, Tag } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import {
  useDeleteWatchlist,
  useListWatchlistLabels,
  useListWatchlistMembers,
  useRemoveWatchlistMember,
  useTransferWatchlistOwnership,
  useUpdateWatchlist,
  type MemberResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, Row, RowButton, RowLink } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Field } from '@/components/Field'
import { LeaveGuard } from '@/components/LeaveGuard'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { UserAvatar } from '@/profile/UserAvatar'
import { useOnline } from '@/pwa/online'
import { watchlist as section } from '@/sections'
import { inviteAddress, labelsAddress, listAddress } from './addresses'
import { useRefreshWatchlists, useWatchlistCache } from './cache'
import { ALL_LABELS, ALL_MEMBERS, WATCHLIST_NAME_MAX_LENGTH } from './limits'
import { ListFrame } from './ListFrame'
import type { GoneState } from './lost'
import { NewListSheet } from './NewListSheet'
import { voiceOf } from './voice'

/** Everything about a watchlist besides its titles. */
export function SettingsPage() {
  const { t } = useTranslation('watchlist')
  return (
    <ListFrame title={t('settings.title')} back={listAddress}>
      {(watchlist) => <Settings key={watchlist.id} watchlist={watchlist} />}
    </ListFrame>
  )
}

function Settings({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const form = useId()
  const location = useLocation()
  const close = useCloseTarget()
  const online = useOnline()
  const cache = useWatchlistCache()
  // Until the member types it is the name of the list, also when a newer one arrives.
  const [typed, type] = useState<string | null>(null)
  const name = typed ?? watchlist.name
  const [creating, setCreating] = useState(false)
  const rename = useUpdateWatchlist({
    mutation: { onSuccess: (renamed) => cache.store(renamed) },
  })
  const labels = useListWatchlistLabels(watchlist.id, ALL_LABELS)
  const owner = watchlist.my_role === 'owner'

  const trimmed = name.trim()
  const changed = owner && trimmed !== watchlist.name
  const valid = trimmed !== ''
  const store = () =>
    rename.mutateAsync({ watchlistId: watchlist.id, data: { name: trimmed } })
  const state = openedFrom(location)
  return (
    <Page
      title={s('settings.title')}
      section="watchlist"
      back={listAddress(watchlist.id)}
      close={close}
      tools={
        <BarSave
          form={form}
          changed={changed}
          valid={valid}
          pending={rename.isPending}
        />
      }
    >
      {owner && (online || changed) ? (
        <Block>
          <form
            id={form}
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (!changed || !valid || rename.isPending) return
              // The page shows why it failed.
              store().catch(() => undefined)
            }}
          >
            <Field
              label={s('settings.name')}
              value={name}
              maxLength={WATCHLIST_NAME_MAX_LENGTH}
              autoComplete="off"
              disabled={rename.isPending}
              error={
                valid
                  ? rename.error
                    ? s('card.notSaved', {
                        reason: errorMessage(t, rename.error),
                      })
                    : undefined
                  : s('settings.nameMissing')
              }
              onChange={(event) => type(event.target.value)}
            />
          </form>
        </Block>
      ) : (
        <Block>
          <dl className="flex items-baseline justify-between gap-6 text-base/6">
            <dt className="text-muted-foreground">{s('settings.name')}</dt>
            <dd className="min-w-0 text-right font-semibold wrap-anywhere">
              {watchlist.name}
            </dd>
          </dl>
        </Block>
      )}
      <Members watchlist={watchlist} />
      <Block rows>
        {owner ? (
          <RowLink
            icon={LinkIcon}
            title={s('settings.invite')}
            detail={s('settings.inviteText')}
            to={inviteAddress(watchlist.id)}
            state={state}
          />
        ) : null}
        <RowLink
          icon={Tag}
          title={s('settings.labels')}
          detail={labels.data?.total}
          to={labelsAddress(watchlist.id)}
          state={state}
        />
        {online ? (
          <RowButton
            icon={Plus}
            title={s('lists.new')}
            detail={s('lists.newText')}
            aria-haspopup="dialog"
            onClick={() => setCreating(true)}
          />
        ) : null}
      </Block>
      {online ? <Leaving watchlist={watchlist} /> : null}
      <NewListSheet open={creating} onOpenChange={setCreating} />
      <LeaveGuard
        changed={changed}
        text={
          valid
            ? s('settings.leave', { name: trimmed })
            : s('settings.nameMissing')
        }
        canSave={valid}
        onSave={store}
      />
    </Page>
  )
}

function useMembers(watchlistId: string) {
  return useListWatchlistMembers(watchlistId, ALL_MEMBERS)
}

function Members({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const me = useCurrentUser()
  const online = useOnline()
  const members = useMembers(watchlist.id)
  const [chosen, choose] = useState<MemberResponse | null>(null)
  const manage = watchlist.my_role === 'owner' && online
  if (!members.data) {
    return members.isError ? (
      <Block>
        <p role="alert" className="text-sm/5 text-destructive">
          {errorMessage(t, members.error)}
        </p>
      </Block>
    ) : online ? (
      <Skeleton count={watchlist.member_count} />
    ) : null
  }
  return (
    <Block
      rows
      heading={
        <h2 className="pt-3 pb-1 font-sans text-[0.9375rem]/5 font-bold tracking-normal">
          {s('settings.members', { count: members.data.total })}
        </h2>
      }
      aria-label={s('settings.members', { count: members.data.total })}
    >
      {members.data.items.map((member) => {
        const mine = member.user_id === me.id
        const actions = manage && !mine
        return (
          <div key={member.user_id} className="flex items-center">
            <Row
              className="min-w-0 flex-1"
              media={<UserAvatar user={member} className="size-11" />}
              title={mine ? s('settings.you') : member.display_name}
              detail={`@${member.username}`}
              value={member.role === 'owner' ? s('settings.owner') : undefined}
            />
            {actions ? (
              <Button
                variant="ghost"
                size="icon"
                className="-mr-3"
                aria-haspopup="dialog"
                aria-label={s('settings.memberActions', {
                  name: member.display_name,
                })}
                onClick={() => choose(member)}
              >
                <Ellipsis />
              </Button>
            ) : null}
          </div>
        )
      })}
      <MemberActions
        watchlist={watchlist}
        member={chosen}
        onClose={() => choose(null)}
      />
    </Block>
  )
}

/** What the owner does with a member: a sheet with two actions, each asks once more. */
function MemberActions({
  watchlist,
  member,
  onClose,
}: {
  watchlist: WatchlistResponse
  member: MemberResponse | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const refresh = useRefreshWatchlists()
  const [asking, ask] = useState<'transfer' | 'remove' | null>(null)
  // The windows keep the name while they fade out.
  const [last, setLast] = useState(member)
  if (member && member !== last) setLast(member)
  const done = () => {
    ask(null)
    return refresh()
  }
  const remove = useRemoveWatchlistMember({ mutation: { onSuccess: done } })
  const transfer = useTransferWatchlistOwnership({
    mutation: { onSuccess: done },
  })
  const open = (action: 'transfer' | 'remove') => {
    remove.reset()
    transfer.reset()
    ask(action)
    onClose()
  }
  const username = last?.username ?? ''
  return (
    <>
      <Dialog open={member !== null} onOpenChange={onClose}>
        <DialogContent sheet aria-describedby={undefined}>
          <DialogTitle>{`${last?.display_name} · @${username}`}</DialogTitle>
          <DialogFooter>
            <Button variant="secondary" onClick={() => open('transfer')}>
              {s('settings.transfer')}
            </Button>
            <Button variant="destructive" onClick={() => open('remove')}>
              {s('settings.remove')}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {t('common.cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={asking === 'transfer'}
        onOpenChange={() => ask(null)}
        title={s('settings.transferTitle')}
        text={s('settings.transferText', { username })}
        confirm={s('settings.transferConfirm')}
        pending={transfer.isPending}
        error={transfer.error}
        onConfirm={() => {
          if (!last) return
          transfer.mutate({
            watchlistId: watchlist.id,
            data: { user_id: last.user_id },
          })
        }}
      />
      <ConfirmDialog
        open={asking === 'remove'}
        onOpenChange={() => ask(null)}
        title={s('settings.removeTitle', { username })}
        text={s('settings.removeText')}
        confirm={s('settings.removeConfirm')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (!last) return
          remove.mutate({ watchlistId: watchlist.id, userId: last.user_id })
        }}
      />
    </>
  )
}

/** Leaving the watchlist, and deleting it for everyone. */
function Leaving({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t: s } = useTranslation('watchlist')
  const me = useCurrentUser()
  const navigate = useNavigate()
  const cache = useWatchlistCache()
  const members = useMembers(watchlist.id)
  const [asking, ask] = useState<'leave' | 'delete' | null>(null)
  const gone = () => {
    cache.hide(watchlist.id)
    // The section picks what to show next.
    const state: GoneState = { gone: watchlist.id }
    return navigate(section.path, { replace: true, state })
  }
  const leave = useRemoveWatchlistMember({ mutation: { onSuccess: gone } })
  const remove = useDeleteWatchlist({ mutation: { onSuccess: gone } })
  const owner = watchlist.my_role === 'owner'
  const last = watchlist.member_count === 1
  // The server gives the list to the member who joined first.
  const heir = members.data?.items
    .filter((member) => member.user_id !== me.id)
    .toSorted((a, b) => a.joined_at.localeCompare(b.joined_at))
    .at(0)
  const text = !owner
    ? s('settings.leaveMember')
    : last
      ? s('settings.leaveLast')
      : heir
        ? s('settings.leaveOwner', { username: heir.username })
        : s('settings.leaveOwnerUnknown')
  return (
    <Block className="gap-2">
      <Button
        variant="secondary"
        onClick={() => {
          leave.reset()
          ask('leave')
        }}
      >
        {s('settings.leaveList')}
      </Button>
      {owner ? (
        <Button
          variant="destructive"
          onClick={() => {
            remove.reset()
            ask('delete')
          }}
        >
          {s('settings.deleteList')}
        </Button>
      ) : null}
      <ConfirmDialog
        open={asking === 'leave'}
        onOpenChange={() => ask(null)}
        title={s('settings.leaveTitle')}
        text={text}
        confirm={s(last ? 'settings.leaveDelete' : 'settings.leaveConfirm')}
        pending={leave.isPending}
        error={leave.error}
        onConfirm={() =>
          leave.mutate({ watchlistId: watchlist.id, userId: me.id })
        }
      />
      <ConfirmDialog
        open={asking === 'delete'}
        onOpenChange={() => ask(null)}
        title={s('settings.deleteTitle')}
        text={s(`settings.deleteText_${voiceOf(watchlist)}`, {
          count: watchlist.title_counts.total,
        })}
        confirm={s('settings.delete')}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => remove.mutate({ watchlistId: watchlist.id })}
      />
    </Block>
  )
}
