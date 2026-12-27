import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { FriendState } from '@/api/generated'
import { Block } from '@/components/Block'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { FriendRow } from '@/profile/FriendRow'
import { FRIENDS, useFriendRequests } from '@/profile/useFriends'

/** As many as fit under the tasks; the rest wait on the page of friends. */
const SHOWN = 2

/** Who asks to be friends: the answer is one tap away. */
export function HomeFriends() {
  const { t } = useTranslation('member')
  const from = openedFrom(useLocation())
  const { requests } = useFriendRequests()
  const more = requests.length - SHOWN
  if (requests.length === 0) return null
  return (
    <Block
      rows
      title={t('friends.received')}
      actions={
        more > 0 ? (
          <Button variant="secondary" asChild>
            <Link to={FRIENDS} state={from}>
              {t('friends.more', { count: more })}
            </Link>
          </Button>
        ) : null
      }
    >
      {requests.slice(0, SHOWN).map((person) => (
        <FriendRow
          key={person.id}
          person={person}
          state={FriendState.received}
        />
      ))}
    </Block>
  )
}
