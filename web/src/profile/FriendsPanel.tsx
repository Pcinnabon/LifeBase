import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  FriendState,
  useListFriends,
  useRemoveFriend,
  type FriendPerson,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Block } from '@/components/Block'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { FriendsArt } from '@/illustrations/FriendsArt'
import { useOnline } from '@/pwa/online'
import { AddFriendSheet } from './AddFriendSheet'
import { FriendRow } from './FriendRow'
import type { PanelProps } from './panel'
import { useRefreshFriends } from './useFriends'

/** Friends of the member: one list of people for every section. */
export function FriendsPanel({ heading }: PanelProps) {
  const { t: s } = useTranslation('member')
  const online = useOnline()
  const { data, error, isError, refetch } = useListFriends()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<FriendPerson | null>(null)
  if (!data) {
    return isError ? (
      <LoadFailed
        title={s('friends.failed')}
        error={error}
        onRetry={() => void refetch()}
      />
    ) : (
      <PageLoading shape="rows" />
    )
  }
  const { friends, received, sent } = data
  // The title of the panel stands in the first block, whichever it is.
  const title = heading ? <div className="pt-3 pb-2">{heading}</div> : null
  const add = (
    <Button disabled={!online} onClick={() => setAdding(true)}>
      {s('friends.add')}
    </Button>
  )
  return (
    <>
      {friends.length + received.length + sent.length === 0 ? (
        <Summary
          art={<FriendsArt />}
          title={s('friends.none')}
          text={s('friends.noneText')}
        >
          {add}
        </Summary>
      ) : (
        <>
          {received.length > 0 ? (
            <Block rows heading={title} title={s('friends.received')}>
              {received.map((person) => (
                <FriendRow
                  key={person.id}
                  person={person}
                  state={FriendState.received}
                />
              ))}
            </Block>
          ) : null}
          <Block
            rows
            heading={received.length > 0 ? null : title}
            title={s('friends.mine')}
            actions={add}
          >
            {friends.length > 0 ? (
              friends.map((person) => (
                <FriendRow
                  key={person.id}
                  person={person}
                  state={FriendState.friend}
                  onRemove={() => setRemoving(person)}
                />
              ))
            ) : (
              <p className="pt-1 pb-3 text-sm/5 text-muted-foreground">
                {s('friends.noneYet')}
              </p>
            )}
          </Block>
          {sent.length > 0 ? (
            <Block rows title={s('friends.sent')}>
              {sent.map((person) => (
                <FriendRow
                  key={person.id}
                  person={person}
                  state={FriendState.sent}
                  titled
                />
              ))}
            </Block>
          ) : null}
        </>
      )}
      <AddFriendSheet
        people={data}
        open={adding}
        onClose={() => setAdding(false)}
      />
      <Removing person={removing} onClose={() => setRemoving(null)} />
    </>
  )
}

/** Asks before a friendship ends. */
function Removing({
  person,
  onClose,
}: {
  person: FriendPerson | null
  onClose: () => void
}) {
  const { t: s } = useTranslation('member')
  const refresh = useRefreshFriends()
  // The window keeps its text while it fades out.
  const [last, setLast] = useState(person)
  if (person && person !== last) setLast(person)
  const done = async () => {
    onClose()
    showToast({ text: s('friends.removed') })
    await refresh()
  }
  const remove = useRemoveFriend({
    mutation: {
      onSuccess: done,
      // The other one was faster.
      onError: (error) =>
        error instanceof ApiError && error.code === ErrorCode.person_not_found
          ? done()
          : undefined,
    },
  })
  return (
    <ConfirmDialog
      open={person !== null}
      onOpenChange={() => {
        remove.reset()
        onClose()
      }}
      title={s('friends.removeTitle')}
      text={s('friends.removeText', {
        name: last?.display_name,
        username: last?.username,
      })}
      confirm={s('friends.remove')}
      pending={remove.isPending}
      error={remove.error}
      onConfirm={() => {
        if (person) remove.mutate({ personId: person.id })
      }}
    />
  )
}
