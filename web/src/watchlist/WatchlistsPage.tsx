import { watchlist as watchlistSection } from '@/sections'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router'
import { useListWatchlists, type WatchlistResponse } from '@/api/generated'
import { useCurrentUser, useSaveProfile } from '@/auth/session'
import { PopcornIllustration } from '@/illustrations/Popcorn'
import { HomeCollection } from '@/pages/HomeCollection'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { WATCHLISTS_PAGE } from './limits'
import { WatchlistNameDialog } from './WatchlistNameDialog'

/**
 * The watchlist section's entry: with one watchlist it opens at once, with several the
 * user picks one, with none they create one or wait for an invite.
 */
export function WatchlistsPage() {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const save = useSaveProfile()
  const navigate = useNavigate()
  const setup = !user.completed_section_setups.includes('watchlist')
  function finish(skip: boolean) {
    if (setup)
      save.mutate(
        {
          data: {
            completed_section_setups: [
              ...user.completed_section_setups,
              'watchlist',
            ],
          },
        },
        {
          onSuccess: () => {
            if (skip) void navigate('/')
          },
        },
      )
  }
  const query = useListWatchlists(WATCHLISTS_PAGE)
  const [creating, setCreating] = useState(false)

  if (query.isPending) {
    return <p className="text-muted-foreground">{t('common.loading')}</p>
  }
  if (query.isError) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-destructive">
          {errorMessage(t, query.error)}
        </p>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          {t('common.retry')}
        </Button>
      </div>
    )
  }
  const watchlists = query.data.items
  if (watchlists.length === 1) {
    return <Navigate to={`/watchlist/${watchlists[0].id}`} replace />
  }

  const createButton = (
    <Button
      className="min-h-11"
      variant={watchlists.length ? 'secondary' : 'default'}
      onClick={() => setCreating(true)}
    >
      {t('watchlist.create')}
    </Button>
  )
  return (
    <section
      data-section="watchlist"
      className="flex flex-1 flex-col gap-4 pb-6"
    >
      <h1 className="sr-only">{t('nav.movies')}</h1>
      {!watchlists.length ? (
        <div className="m-auto flex max-w-md flex-col items-center gap-4 p-6 text-center">
          <PopcornIllustration className="h-36 w-full" />
          <h2 className="font-heading font-bold">
            {t(watchlistSection.emptyTitle)}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t(watchlistSection.emptyText)}
          </p>
          {createButton}
          {setup && (
            <Button
              variant="ghost"
              disabled={save.isPending}
              onClick={() => finish(true)}
            >
              {t('nav.skip')}
            </Button>
          )}
          {save.isError && <p role="alert">{errorMessage(t, save.error)}</p>}
        </div>
      ) : (
        <>
          <div className="movie-actions relative bg-card">
            <ul className="mx-auto grid max-w-2xl gap-3 px-3 py-6 md:px-6">
              <li className="grid" role="presentation">
                <HomeCollection lists={watchlists} mode="now" />
              </li>
              {watchlists.map((list) => (
                <li key={list.id}>
                  <WatchlistCard watchlist={list} />
                </li>
              ))}
            </ul>
          </div>
          <div className="mx-auto grid w-full max-w-2xl gap-4 px-3 md:px-6">
            <HomeCollection lists={watchlists} mode="unrated" />
            {createButton}
          </div>
        </>
      )}
      <WatchlistNameDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={() => finish(false)}
      />
    </section>
  )
}

function WatchlistCard({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation()
  return (
    <Button
      className="h-auto min-h-11 w-full whitespace-normal"
      variant="secondary"
      asChild
    >
      <Link to={`/watchlist/${watchlist.id}`}>
        <span className="break-words">{watchlist.name}</span>
        <ChevronRight />
        <span className="sr-only">
          {watchlist.my_role === 'owner' && t('watchlist.owner')}
          {t('watchlist.entries', {
            count: watchlist.title_counts.total,
          })}{' '}
          · {t('watchlist.members', { count: watchlist.member_count })}
        </span>
      </Link>
    </Button>
  )
}
