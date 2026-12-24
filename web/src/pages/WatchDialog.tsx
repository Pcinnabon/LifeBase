import { Film } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TitleResponse, WatchlistResponse } from '@/api/generated'
import { RowButton } from '@/components/Block'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { EntrySheet } from '@/watchlist/entries/EntrySheet'
import { posterUrl } from '@/watchlist/entries/posters'
import { useEntries } from '@/watchlist/entries/useEntries'
import { candidates, params, usePlace, type Mode } from './useWatchTiles'

/** The poster of a title, or a glyph in its place. */
export function Poster({
  entry,
  className,
}: {
  entry: TitleResponse
  className?: string
}) {
  const look = cn('w-11 shrink-0 rounded-md', className)
  return entry.poster_path ? (
    <img
      className={cn(look, 'aspect-2/3 object-cover')}
      alt=""
      referrerPolicy="no-referrer"
      src={posterUrl(entry.poster_path, 'w92')}
    />
  ) : (
    <span
      className={cn(
        look,
        'grid aspect-2/3 place-items-center bg-tone-container text-on-tone-container',
      )}
    >
      <Film aria-hidden="true" className="size-6" />
    </span>
  )
}

function Group({
  list,
  mode,
  onOpen,
}: {
  list: WatchlistResponse
  mode: Mode
  onOpen: (entry: TitleResponse) => void
}) {
  const { t } = useTranslation()
  const place = usePlace()
  const query = useEntries(params(list, mode))
  if (query.error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {errorMessage(t, query.error)}
      </p>
    )
  }
  if (!query.data) return <Skeleton count={2} />
  return (
    <section className="grid grid-cols-[minmax(0,1fr)]">
      <h3 className="font-sans text-sm font-semibold text-muted-foreground">
        {list.name}
      </h3>
      <div className="grid grid-cols-[minmax(0,1fr)] divide-y divide-(--outline-variant)">
        {query.data.pages
          .flatMap((page) => page.items)
          .map((entry) => (
            <RowButton
              key={entry.id}
              media={<Poster entry={entry} />}
              title={entry.title}
              detail={place(entry)}
              onClick={() => onOpen(entry)}
            />
          ))}
      </div>
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          pending={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {t('entries.list.showMore')}
        </Button>
      ) : null}
    </section>
  )
}

/** What the member is watching, or has watched and not rated, in all lists together. */
export function WatchDialog({
  lists,
  mode,
  open,
  onOpenChange,
}: {
  lists: WatchlistResponse[]
  mode: Mode
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation('today')
  const [selected, select] = useState<TitleResponse | null>(null)
  const groups = candidates(lists, mode)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <DialogTitle>{t(mode === 'now' ? 'now' : 'rate')}</DialogTitle>
        {groups.length === 0 ? <p>{t('done')}</p> : null}
        {groups.map((list) => (
          <Group key={list.id} list={list} mode={mode} onOpen={select} />
        ))}
        <EntrySheet entry={selected} onClose={() => select(null)} />
      </DialogContent>
    </Dialog>
  )
}
