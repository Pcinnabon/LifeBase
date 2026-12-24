import { type Mode, params, candidates, useUnrated } from './useWatchTiles'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Film, Star, ChevronRight } from 'lucide-react'
import { type WatchlistResponse, type TitleResponse } from '@/api/generated'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { EntrySheet } from '@/watchlist/entries/EntrySheet'
import { useEntries } from '@/watchlist/entries/useEntries'
import { posterUrl } from '@/watchlist/entries/posters'
import { errorMessage } from '@/i18n/errors'
import { Skeleton } from '@/components/Skeleton'

function Progress({ entry }: { entry: TitleResponse }) {
  const { t } = useTranslation()
  return (
    <small>
      {entry.season !== null && entry.episode !== null
        ? t('entries.list.progress', {
            season: entry.season,
            episode: entry.episode,
          })
        : t(`entries.kind.${entry.kind}`)}
    </small>
  )
}
function Group({
  list,
  mode,
  open,
}: {
  list: WatchlistResponse
  mode: Mode
  open: (entry: TitleResponse) => void
}) {
  const { t } = useTranslation()
  const query = useEntries(params(list, mode))
  if (query.error) return <p role="alert">{errorMessage(t, query.error)}</p>
  if (!query.data) return <Skeleton count={2} />
  return (
    <>
      {query.data.pages
        .flatMap((page) => page.items)
        .map((entry) => (
          <button
            key={entry.id}
            className="flex items-center gap-3 rounded-lg border p-4 text-left"
            onClick={() => open(entry)}
          >
            <span className="grid min-w-0 flex-1 break-words">
              <strong>{entry.title}</strong>
              <small>{list.name}</small>
              <Progress entry={entry} />
            </span>
            <ChevronRight />
          </button>
        ))}
      {query.hasNextPage && (
        <Button
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {t('entries.list.showMore')}
        </Button>
      )}
    </>
  )
}

export function HomeCollection({
  lists,
  mode,
  entry,
  count: providedCount,
}: {
  lists: WatchlistResponse[]
  mode: Mode
  entry?: TitleResponse
  count?: number
}) {
  const { t } = useTranslation('today')
  const queries = useUnrated(
    mode === 'unrated' && providedCount === undefined ? lists : [],
  )
  const count =
    providedCount ??
    (mode === 'unrated'
      ? queries.reduce((n, q) => n + (q.data?.total ?? 0), 0)
      : undefined)
  const [open, show] = useState(false)
  const [selected, select] = useState<TitleResponse | null>(null)
  const title = t(mode === 'now' ? 'now' : 'rate')
  const preview = entry || count !== undefined
  const groups = candidates(lists, mode)
  if (queries.some((q) => q.isError)) return <p role="alert">{t('failed')}</p>
  if (count === 0) return null
  return (
    <>
      {preview ? (
        <button
          aria-haspopup="dialog"
          data-section="watchlist"
          className="flex items-center gap-3 rounded-lg border bg-card p-4 text-left"
          onClick={() => show(true)}
        >
          {entry?.poster_path ? (
            <img
              className="h-20 w-14 rounded-md object-cover"
              alt=""
              referrerPolicy="no-referrer"
              src={posterUrl(entry.poster_path, 'w92')}
            />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-md bg-tone-container text-on-tone-container">
              {entry ? <Film /> : <Star />}
            </span>
          )}
          <span className="grid min-w-0 flex-1 break-words">
            {entry ? (
              <>
                <small className="font-medium text-on-tone-container">
                  {t('watching')}
                </small>
                <strong>{entry.title}</strong>
                <Progress entry={entry} />
              </>
            ) : (
              <>
                <strong>{title}</strong>
                <small>{t('unrated', { count })}</small>
              </>
            )}
          </span>
          <ChevronRight />
        </button>
      ) : (
        <Button
          className="h-11"
          aria-haspopup="dialog"
          onClick={() => show(true)}
        >
          {title}
        </Button>
      )}
      <Dialog open={open} onOpenChange={show}>
        <DialogContent
          sheet
          showCloseButton
          data-section="watchlist"
          aria-describedby={undefined}
        >
          <DialogTitle>{title}</DialogTitle>
          {groups.length === 0 && <p>{t('done')}</p>}
          {groups.map((list) => (
            <Group key={list.id} list={list} mode={mode} open={select} />
          ))}
          <EntrySheet entry={selected} onClose={() => select(null)} />
        </DialogContent>
      </Dialog>
    </>
  )
}
