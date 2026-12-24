import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import type { WatchlistResponse } from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { MovieNightArt } from '@/illustrations/MovieNightArt'
import { useCloseTarget } from '@/layout/closeTarget'
import { openedFrom, useLeaveTo } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { useOnline } from '@/pwa/online'
import { addAddress, listAddress } from './addresses'
import { DeleteTitle } from './entries/DeleteTitle'
import { TitleCard } from './entries/TitleCard'
import { useTitle } from './entries/titleCache'
import { useTitleWords } from './entries/words'
import { voiceOf } from './voice'

interface Props {
  watchlist: WatchlistResponse
  titleId: string
}

/** A title on a phone: a page of its own. */
export function TitlePage({ watchlist, titleId }: Props) {
  const { t } = useTranslation('watchlist')
  const { search } = useLocation()
  const close = useCloseTarget()
  const leave = useLeaveTo()
  const { full } = useTitleWords()
  const { data: title, error, refetch } = useTitle(titleId)
  const voice = voiceOf(watchlist)
  const back = listAddress(watchlist.id) + search
  return (
    <Page
      title={title?.title ?? watchlist.name}
      sub={title ? full(title) : undefined}
      large
      section="watchlist"
      back={back}
      close={close}
      offline={t('offline')}
      tools={
        title ? (
          <DeleteTitle
            title={title}
            voice={voice}
            onDeleted={() => leave(back)}
          />
        ) : null
      }
      className={title?.poster_path ? 'pt-0 md:pt-0' : undefined}
    >
      {title ? (
        <TitleCard key={title.id} title={title} voice={voice} />
      ) : error ? (
        <LoadFailed error={error} onRetry={() => void refetch()} />
      ) : (
        <PageLoading shape="chart" />
      )}
    </Page>
  )
}

/** The same title beside the list on a computer. */
export function TitlePanel({ watchlist, titleId }: Props) {
  const navigate = useNavigate()
  const { search } = useLocation()
  const { full } = useTitleWords()
  const { data: title, error, refetch } = useTitle(titleId)
  const voice = voiceOf(watchlist)
  if (!title) {
    return (
      <aside className="title-panel">
        {error ? (
          <LoadFailed error={error} onRetry={() => void refetch()} />
        ) : (
          <Skeleton shape="chart" />
        )}
      </aside>
    )
  }
  return (
    <aside
      key={title.id}
      aria-label={title.title}
      className="title-panel grid grid-cols-[minmax(0,1fr)] content-start gap-5 pb-5"
    >
      <TitleCard
        panel
        title={title}
        voice={voice}
        header={
          <header className="flex items-start gap-3 pr-2 pl-5">
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl/8 font-bold wrap-anywhere">
                {title.title}
              </h2>
              <p className="mt-1 text-[0.9375rem]/5.5 text-muted-foreground">
                {full(title)}
              </p>
            </div>
            <DeleteTitle
              title={title}
              voice={voice}
              onDeleted={() =>
                void navigate(listAddress(watchlist.id) + search, {
                  replace: true,
                  preventScrollReset: true,
                })
              }
            />
          </header>
        }
      />
    </aside>
  )
}

/** Before a title is chosen on a computer. */
export function PickTitle({ watchlistId }: { watchlistId: string }) {
  const { t } = useTranslation('watchlist')
  const location = useLocation()
  const online = useOnline()
  return (
    <aside className="title-panel grid justify-items-center gap-2 p-7 text-center">
      <div className="mb-2 w-56 max-w-full">
        <MovieNightArt />
      </div>
      <h2 className="text-xl/7 font-bold">{t('card.pickTitle')}</h2>
      <p className="max-w-[32ch] text-[0.9375rem]/5.5 text-muted-foreground">
        {t('card.pickText')}
      </p>
      {online ? (
        <Button asChild variant="secondary" className="mt-3">
          <Link to={addAddress(watchlistId)} state={openedFrom(location)}>
            <Plus />
            {t('list.addFirst')}
          </Link>
        </Button>
      ) : null}
    </aside>
  )
}
