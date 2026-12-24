import { CircleAlert, X } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useListWatchlists } from '@/api/generated'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { Block } from '@/components/Block'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { MovieNightArt } from '@/illustrations/MovieNightArt'
import { BarStrip } from '@/layout/BarStrip'
import { useCloseTarget } from '@/layout/closeTarget'
import { Page } from '@/layout/Page'
import { useOnline } from '@/pwa/online'
import { watchlist as section } from '@/sections'
import { listAddress } from './addresses'
import { useWatchlistCache } from './cache'
import { WATCHLISTS_PAGE } from './limits'
import { ListCard } from './ListCard'
import { goneId, lostName } from './lost'
import { NewListSheet } from './NewListSheet'

/** Marks the first visit to the section as done, once there is a list or it was skipped. */
function useFirstVisit() {
  const user = useCurrentUser()
  const save = useSaveProfile()
  const done = user.completed_section_setups
  const first = !done.includes('watchlist')
  return {
    first,
    save,
    finish(onSuccess?: () => void) {
      if (!first) return
      save.mutate(
        { data: { completed_section_setups: [...done, 'watchlist'] } },
        { onSuccess },
      )
    },
  }
}

/**
 * The entry of the section: with one watchlist it opens at once, with several the member
 * picks one, with none they create one or wait for an invitation. A list that is gone
 * leads here too, and a strip in the bar says so.
 */
export function WatchlistsPage() {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnline()
  const visit = useFirstVisit()
  const query = useListWatchlists(WATCHLISTS_PAGE)
  const [creating, setCreating] = useState(false)
  const close = useCloseTarget()
  const lost = lostName(location.state)
  const gone = goneId(location.state)
  const cache = useWatchlistCache()
  const forget = useEffectEvent((id: string) => cache.forget(id))
  useEffect(() => {
    if (gone !== undefined) void forget(gone)
  }, [gone])
  const lists = query.data?.items

  if (lists?.length === 1 && lost === undefined) {
    return <Navigate to={listAddress(lists[0].id)} replace />
  }
  const create = (
    <Button className="lg:min-w-50" onClick={() => setCreating(true)}>
      {s('lists.create')}
    </Button>
  )
  return (
    <Page
      title={t(section.title)}
      section="watchlist"
      close={close}
      offline={lists?.length ? s('offline') : undefined}
      strip={
        lost === undefined ? null : (
          <BarStrip
            icon={CircleAlert}
            title={lost ? s('lost.named', { name: lost }) : s('lost.title')}
            text={s('lost.text')}
            action={{
              label: t('common.close'),
              icon: X,
              onSelect: () => void navigate('.', { replace: true }),
            }}
          />
        )
      }
      className="max-w-310 md:px-8"
    >
      {!lists && query.isError ? (
        <LoadFailed error={query.error} onRetry={() => void query.refetch()} />
      ) : !lists ? (
        <PageLoading shape="lists" />
      ) : lists.length === 0 ? (
        <Summary
          art={<MovieNightArt />}
          title={s('lists.emptyTitle')}
          text={s('lists.emptyText')}
        >
          {online ? create : null}
          {online && visit.first ? (
            <Button
              variant="ghost"
              pending={visit.save.isPending}
              onClick={() => visit.finish(() => void navigate('/'))}
            >
              {t('nav.skip')}
            </Button>
          ) : null}
          {visit.save.error ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(t, visit.save.error)}
            </p>
          ) : null}
        </Summary>
      ) : (
        <>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18.75rem),1fr))] gap-3">
            {lists.map((list) => (
              <li key={list.id} className="grid">
                <ListCard watchlist={list} />
              </li>
            ))}
          </ul>
          {online ? (
            <Block className="lg:justify-items-start lg:bg-transparent lg:p-0">
              {create}
            </Block>
          ) : null}
        </>
      )}
      <NewListSheet
        open={creating}
        onOpenChange={setCreating}
        onCreated={() => visit.finish()}
      />
    </Page>
  )
}
