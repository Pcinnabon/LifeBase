import { Film } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import type { TitleResponse, WatchlistResponse } from '@/api/generated'
import { RowLink } from '@/components/Block'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { titleAddress } from '@/watchlist/addresses'
import { PosterImage } from '@/watchlist/entries/Poster'
import { useEntries } from '@/watchlist/entries/useEntries'
import { candidates, params, usePlace } from './useWatchTiles'

/** The poster of a title, or a glyph in its place. */
export function Poster({
  entry,
  className,
}: {
  entry: TitleResponse
  className?: string
}) {
  return (
    <span
      className={cn(
        'relative grid aspect-2/3 w-11 shrink-0 place-items-center overflow-hidden rounded-md bg-tone-container text-on-tone-container',
        className,
      )}
    >
      <Film aria-hidden="true" className="size-6" />
      <PosterImage
        path={entry.poster_path}
        size="w185"
        eager
        className="absolute inset-0 size-full object-cover"
      />
    </span>
  )
}

function Group({ list }: { list: WatchlistResponse }) {
  const { t } = useTranslation()
  const { t: day } = useTranslation('today')
  const location = useLocation()
  const place = usePlace()
  const query = useEntries(params(list, 'now'))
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
            <RowLink
              key={entry.id}
              media={<Poster entry={entry} />}
              title={entry.title}
              detail={place(entry)}
              to={titleAddress(list.id, entry.id)}
              state={openedFrom(location)}
            />
          ))}
      </div>
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          pending={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {day('more')}
        </Button>
      ) : null}
    </section>
  )
}

/** What the member is watching in all lists together; a title opens its card. */
export function WatchDialog({
  lists,
  open,
  onOpenChange,
}: {
  lists: WatchlistResponse[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation('today')
  const groups = candidates(lists, 'now')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet showCloseButton aria-describedby={undefined}>
        <DialogTitle>{t('now')}</DialogTitle>
        {groups.length === 0 ? <p>{t('done')}</p> : null}
        {groups.map((list) => (
          <Group key={list.id} list={list} />
        ))}
      </DialogContent>
    </Dialog>
  )
}
