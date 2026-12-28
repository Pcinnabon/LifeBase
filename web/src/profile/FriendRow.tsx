import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ErrorCode,
  FriendState,
  useAddFriend,
  useRemoveFriend,
  type FriendPerson,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { Row } from '@/components/Block'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { UserAvatar } from './UserAvatar'
import { useRefreshFriends } from './useFriends'

/** A person and what can be done: ask, answer, take the request back or remove. */
export function FriendRow({
  person,
  state,
  onRemove,
  alone = false,
}: {
  person: FriendPerson
  state: FriendState
  /** Ends the friendship, after a question. Without it a friend is only named as one. */
  onRemove?: () => void
  /** A request outside the page of friends: it says what it is and names both answers. */
  alone?: boolean
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const online = useOnline()
  const refresh = useRefreshFriends()
  const failed = (error: unknown) => {
    showToast({ text: errorMessage(t, error), failed: true })
    // The person took the request back or is gone: the lists show what became of it.
    if (
      error instanceof ApiError &&
      error.code === ErrorCode.person_not_found
    ) {
      void refresh()
    }
  }
  const { id: personId, display_name: name } = person
  const asks = state === FriendState.received
  const add = useAddFriend({
    mutation: {
      onSuccess: async (found) => {
        const friend = found.state === FriendState.friend
        showToast({ text: s(friend ? 'friends.added' : 'friends.asked') })
        await refresh()
      },
      onError: failed,
    },
  })
  const remove = useRemoveFriend({
    mutation: {
      onSuccess: async () => {
        if (asks) showToast({ text: s('friends.declined') })
        await refresh()
      },
      onError: failed,
    },
  })
  const busy = !online || add.isPending || remove.isPending
  if (alone) {
    return (
      <div className="pb-3">
        <Row
          media={<UserAvatar user={person} className="size-11" />}
          title={name}
          detail={s('friends.wants')}
        />
        <div className="grid grid-cols-2 gap-2 md:flex">
          <Button
            size="sm"
            disabled={busy}
            pending={add.isPending}
            aria-label={s('friends.acceptPerson', { name })}
            onClick={() => add.mutate({ personId })}
          >
            {s('friends.accept')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            pending={remove.isPending}
            aria-label={s('friends.declinePerson', { name })}
            onClick={() => remove.mutate({ personId })}
          >
            {s('friends.decline')}
          </Button>
        </div>
      </div>
    )
  }
  const said =
    state === FriendState.sent
      ? s('friends.waiting')
      : state === FriendState.friend && !onRemove
        ? s('friends.already')
        : null
  return (
    // What does not fit beside the name goes under it: on a tablet the menu of the profile
    // leaves little room.
    <div className="flex flex-wrap items-center justify-end gap-x-2">
      <Row
        className="min-w-0 flex-[1_1_11rem]"
        media={<UserAvatar user={person} className="size-11" />}
        title={name}
        detail={`@${person.username}`}
      />
      <div className="flex min-h-12 items-center gap-2">
        {said ? (
          <span className="text-sm text-muted-foreground">{said}</span>
        ) : null}
        {state === FriendState.none || asks ? (
          <Button
            variant={asks ? 'default' : 'secondary'}
            size="sm"
            disabled={busy}
            pending={add.isPending}
            aria-label={s(asks ? 'friends.acceptPerson' : 'friends.askPerson', {
              name,
            })}
            onClick={() => add.mutate({ personId })}
          >
            {s(asks ? 'friends.accept' : 'friends.ask')}
          </Button>
        ) : null}
        {asks || state === FriendState.sent || onRemove ? (
          <Button
            variant="ghost"
            size="icon"
            className="-mr-3 text-muted-foreground"
            disabled={busy}
            pending={remove.isPending}
            aria-label={s(
              asks
                ? 'friends.declinePerson'
                : onRemove
                  ? 'friends.removePerson'
                  : 'friends.withdrawPerson',
              { name },
            )}
            onClick={onRemove ?? (() => remove.mutate({ personId }))}
          >
            <X />
          </Button>
        ) : null}
      </div>
    </div>
  )
}
