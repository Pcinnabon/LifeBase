import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  ErrorCode,
  findFriend,
  FriendState,
  type FriendsResponse,
} from '@/api/generated'
import { ApiError } from '@/api/http'
import { useCurrentUser } from '@/auth/session'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useOnline } from '@/pwa/online'
import { FriendRow } from './FriendRow'
import {
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_PATTERN,
} from './limits'
import { stateOf, useRefreshFriends } from './useFriends'

/** Whom to ask: anybody by the exact username, and people the member knows already. */
export function AddFriendSheet({
  people,
  open,
  onClose,
}: {
  people: FriendsResponse
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation('member')
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <DialogTitle>{t('friends.add')}</DialogTitle>
        <AddFriend people={people} />
      </DialogContent>
    </Dialog>
  )
}

function AddFriend({ people }: { people: FriendsResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('member')
  const online = useOnline()
  const user = useCurrentUser()
  const refresh = useRefreshFriends()
  const touch = useMediaQuery('(pointer: coarse)')
  // Somebody asked right here stays in the list and is shown as waiting.
  const [known] = useState(people.known)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState<'self' | 'nobody'>()
  // Not a query: a search is limited per hour, so it runs only when asked for. Only the
  // exact username finds a person, as the server answers: no suggestions.
  const search = useMutation({
    mutationFn: (username: string) => findFriend({ username }),
    // The lists may be older than the answer: this person has just asked, for example.
    onSuccess: ({ person, state }) =>
      stateOf(people, person.id) === state ? undefined : void refresh(),
  })
  const clear = () => {
    setWrong(undefined)
    search.reset()
  }
  const { data: found, error } = search
  const nobody =
    wrong === 'nobody' ||
    (error instanceof ApiError && error.code === ErrorCode.person_not_found)
  const state = found ? stateOf(people, found.person.id) : FriendState.none
  return (
    <>
      <form
        noValidate
        className="grid gap-3.5"
        onSubmit={(event) => {
          event.preventDefault()
          const username = normalizeUsername(typed)
          if (!username || search.isPending) return
          clear()
          // The keyboard of a phone would cover the answer. Elsewhere the field keeps the
          // focus, to be corrected at once.
          if (touch) event.currentTarget.querySelector('input')?.blur()
          if (username === user.username) setWrong('self')
          else if (USERNAME_PATTERN.test(username)) search.mutate(username)
          else setWrong('nobody')
        }}
      >
        <Field
          label={t('username.label')}
          prefix="@"
          value={typed}
          // One more for the "@", which is often copied with it.
          maxLength={USERNAME_MAX_LENGTH + 1}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          hint={s('friends.whole')}
          error={
            wrong === 'self'
              ? s('friends.self')
              : nobody
                ? s('friends.nobody')
                : error
                  ? errorMessage(t, error)
                  : undefined
          }
          onChange={({ target }) => {
            setTyped(target.value.replace(/^\s*@/, ''))
            clear()
          }}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={!online}
          pending={search.isPending}
        >
          {s('friends.find')}
        </Button>
      </form>
      {found ? (
        <div>
          {state === FriendState.received ? (
            <p className="text-sm/5 text-muted-foreground">
              {s('friends.mutual')}
            </p>
          ) : null}
          <FriendRow person={found.person} state={state} />
        </div>
      ) : nobody ? (
        <div className="grid gap-3.5">
          <p className="text-sm/5 text-muted-foreground">
            {s('friends.notHere')}
          </p>
          <Button variant="secondary" asChild>
            <Link to="/profile/invite">{s('invite.title')}</Link>
          </Button>
        </div>
      ) : known.length > 0 && !wrong && !error ? (
        <section>
          <h2 className="text-base/5 font-bold">{s('friends.known')}</h2>
          <p className="pt-1 pb-1 text-sm/5 text-muted-foreground">
            {s('friends.knownText')}
          </p>
          <div className="grid grid-cols-[minmax(0,1fr)] divide-y divide-(--outline-variant)">
            {known.map((person) => (
              <FriendRow
                key={person.id}
                person={person}
                state={stateOf(people, person.id)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </>
  )
}
