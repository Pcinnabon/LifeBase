import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  useAcceptErrand,
  useDeclineErrand,
  type ErrandResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { FRIENDS, useFriends } from '@/profile/useFriends'
import { useOnline } from '@/pwa/online'
import { todayIn } from '@/workouts/format'
import { errandAddress } from './addresses'
import { Heading } from './ErrandList'
import { ErrandTitle } from './ErrandRow'
import { ListPage } from './SectionPage'
import { useErrands } from './useErrandData'
import { useRefreshErrands } from './useRefreshErrands'
import { whenText, whoText } from './words'

/** What friends ask of the member, and what the member has asked of them. */
export function GivenPage() {
  const { t } = useTranslation('personal')
  const location = useLocation()
  const today = todayIn(useCurrentUser().timezone)
  const asked = useErrands({ whose: 'asked' })
  const given = useErrands({ whose: 'given' })
  const { friends, isLoading } = useFriends()
  const failed = [asked.failed, given.failed].filter((list) => !!list)
  if (failed.length > 0) {
    return (
      <ListPage title={t('given.title')} place="given">
        <LoadFailed
          error={failed[0].error}
          onRetry={() => failed.forEach((list) => void list.refetch())}
        />
      </ListPage>
    )
  }
  const loading = asked.first.isPending || given.first.isPending || isLoading
  const none = asked.items.length === 0 && given.items.length === 0
  return (
    <ListPage title={t('given.title')} place="given">
      {loading ? <PageLoading shape="rows" /> : null}
      {asked.items.length > 0 ? (
        <Block
          rows
          heading={
            <Heading title={t('given.asked')} note={asked.items.length} />
          }
        >
          {asked.items.map((errand) => (
            <Asked key={errand.id} errand={errand} today={today} />
          ))}
        </Block>
      ) : null}
      {given.items.length > 0 ? (
        <Block
          rows
          heading={
            <Heading title={t('given.given')} note={given.items.length} />
          }
        >
          {given.items.map((errand) => (
            <Given key={errand.id} errand={errand} today={today} />
          ))}
        </Block>
      ) : null}
      {!loading && none ? (
        <Block>
          <p className="text-muted-foreground">
            {t(friends.length > 0 ? 'given.none' : 'given.alone')}
          </p>
        </Block>
      ) : null}
      {loading || friends.length > 0 ? null : (
        <Block rows>
          <RowLink
            plain
            to={FRIENDS}
            state={openedFrom(location)}
            title={t('friends.title')}
          />
        </Block>
      )}
    </ListPage>
  )
}

/** A friend waits for "I will" or "I cannot". */
function Asked({ errand, today }: { errand: ErrandResponse; today: string }) {
  const { t, i18n } = useTranslation('personal')
  const location = useLocation()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 py-4">
      <Link
        to={errandAddress(errand.id)}
        state={openedFrom(location)}
        className="outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-focus"
      >
        <span className="block font-heading text-lg/6 font-bold break-words">
          {errand.title}
        </span>
        <small className="mt-0.75 block text-sm/5 text-muted-foreground">
          {[
            t('who.from', { name: errand.owner?.display_name }),
            errand.date ? whenText(errand, today, i18n.language, t) : null,
          ]
            .filter(Boolean)
            .join(', ')}
        </small>
      </Link>
      <Answer errandId={errand.id} />
    </div>
  )
}

/** Only the friend can tick it, so the row says who has it and for when. */
function Given({ errand, today }: { errand: ErrandResponse; today: string }) {
  const { t, i18n } = useTranslation('personal')
  const location = useLocation()
  return (
    <RowLink
      plain
      to={errandAddress(errand.id)}
      state={openedFrom(location)}
      title={<ErrandTitle errand={errand} />}
      detail={
        <span className={cn(errand.late && 'text-destructive')}>
          {[
            whoText(errand, t),
            errand.date ? whenText(errand, today, i18n.language, t) : null,
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      }
    />
  )
}

/** The two answers to a friend. Declined, the errand is out of the member's sight. */
export function Answer({
  errandId,
  onDeclined,
}: {
  errandId: string
  onDeclined?: () => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('personal')
  const online = useOnline()
  const refresh = useRefreshErrands()
  const accept = useAcceptErrand({ mutation: { onSuccess: refresh } })
  const decline = useDeclineErrand({
    mutation: {
      onSuccess: () => {
        onDeclined?.()
        return refresh()
      },
    },
  })
  const error = accept.error ?? decline.error
  const pending = accept.isPending || decline.isPending
  return (
    <div className="grid gap-2">
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          disabled={!online || pending}
          pending={accept.isPending}
          onClick={() => accept.mutate({ errandId })}
        >
          {s('errand.accept')}
        </Button>
        <Button
          variant="secondary"
          disabled={!online || pending}
          pending={decline.isPending}
          onClick={() => decline.mutate({ errandId })}
        >
          {s('errand.decline')}
        </Button>
      </div>
    </div>
  )
}
