import { UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { FriendState } from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { openedFrom } from '@/layout/goBack'
import { FriendRow } from '@/profile/FriendRow'
import { FRIENDS, useFriendRequests } from '@/profile/useFriends'

/** Who asks to be friends: one person is answered here, several on the page of friends. */
export function HomeFriends() {
  const { t } = useTranslation('member')
  const from = openedFrom(useLocation())
  const { requests } = useFriendRequests()
  if (requests.length === 0) return null
  const [person] = requests
  return (
    <Block rows aria-label={t('friends.received')}>
      {requests.length === 1 ? (
        <FriendRow
          key={person.id}
          person={person}
          state={FriendState.received}
          detail={t('friends.wants')}
        />
      ) : (
        <RowLink
          icon={UsersRound}
          title={t('friends.waitingForYou')}
          detail={t('friends.requests', { count: requests.length })}
          to={FRIENDS}
          state={from}
        />
      )}
    </Block>
  )
}
