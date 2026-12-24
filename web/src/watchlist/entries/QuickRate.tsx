import { useQuery } from '@tanstack/react-query'
import { Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { listTitles, rateTitle, type TitleResponse } from '@/api/generated'
import { Skeleton } from '@/components/Skeleton'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { useRefreshEntries } from '../cache'
import { addWatchlistTexts } from '../texts'
import { scoreStyle } from './colors'
import { PosterShot } from './Poster'
import { RatingRibbon } from './RatingRibbon'
import { useTitleWords } from './words'

addWatchlistTexts()

/** How long the chosen number stays on the screen before the next title comes. */
const SHOWN_MS = 500

interface QueueProps {
  /** The watchlists whose watched titles are rated. */
  watchlistIds: readonly string[]
  /** The title it was opened from. */
  first?: TitleResponse
}

/** Rating what the member has watched, one title after another. Opened from a watchlist
 * and from Today. */
export function QuickRateSheet({
  open,
  onOpenChange,
  ...queue
}: QueueProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheet className="gap-5">
        <Queue {...queue} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function Queue({
  watchlistIds,
  first,
  onClose,
}: QueueProps & { onClose: () => void }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const queue = useQuery({
    // Not a key of the titles: what is rated here must not leave the queue under the hand.
    queryKey: ['quick-rate', ...watchlistIds],
    queryFn: async ({ signal }) => {
      const pages = await Promise.all(
        watchlistIds.map((watchlist_id) =>
          listTitles(
            {
              watchlist_id,
              status: ['done'],
              not_rated_by_me: true,
              sort: 'newest',
              limit: 100,
            },
            { signal },
          ),
        ),
      )
      const titles = pages.flatMap((page) => page.items)
      return first
        ? [first, ...titles.filter(({ id }) => id !== first.id)]
        : titles
    },
    staleTime: Infinity,
    gcTime: 0,
  })
  if (queue.data?.length) {
    return <Rating titles={queue.data} onClose={onClose} />
  }
  return (
    <>
      <DialogTitle>{s('quick.title')}</DialogTitle>
      {queue.isPending ? (
        <Skeleton shape="finds" count={1} />
      ) : queue.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, queue.error)}
        </p>
      ) : (
        <DialogDescription>{s('quick.done')}</DialogDescription>
      )}
      <Button variant="secondary" onClick={onClose}>
        {t('common.close')}
      </Button>
    </>
  )
}

function Rating({
  titles,
  onClose,
}: {
  titles: TitleResponse[]
  onClose: () => void
}) {
  const { t } = useTranslation('watchlist')
  const { full } = useTitleWords()
  const refresh = useRefreshEntries()
  const [position, setPosition] = useState(0)
  /** The ratings given here, by title. */
  const [given, setGiven] = useState<Partial<Record<string, number>>>({})
  const [chosen, setChosen] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const title = titles[position]
  const before = titles.at(position - 1)
  const beforeRating = position > 0 && before ? given[before.id] : undefined

  function next(ratings: Partial<Record<string, number>>) {
    setFailed(false)
    if (position + 1 < titles.length) {
      setPosition(position + 1)
      return
    }
    if (titles.every(({ id }) => ratings[id] !== undefined)) {
      showToast({ section: 'watchlist', text: t('quick.done') })
    }
    onClose()
  }
  async function rate(rating: number) {
    if (chosen !== null) return
    setChosen(rating)
    setFailed(false)
    const shown = new Promise((resolve) => {
      setTimeout(resolve, SHOWN_MS)
    })
    try {
      await rateTitle(title.id, { rating })
      await shown
      const ratings = { ...given, [title.id]: rating }
      setGiven(ratings)
      void refresh()
      next(ratings)
    } catch {
      setFailed(true)
    } finally {
      setChosen(null)
    }
  }

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <DialogTitle>{t('quick.title')}</DialogTitle>
        <DialogDescription className="shrink-0">
          {t('quick.progress', {
            current: position + 1,
            total: titles.length,
          })}
        </DialogDescription>
      </div>
      <div className="flex items-center gap-5" aria-live="polite">
        <PosterShot
          key={title.id}
          path={title.poster_path}
          size="w185"
          className="h-33 w-22 shrink-0"
        />
        <div className="min-w-0">
          <h3 className="font-heading text-lg/6 font-bold wrap-anywhere">
            {title.title}
          </h3>
          <p className="mt-1 text-[0.9375rem]/5.5 text-muted-foreground">
            {full(title)}
          </p>
        </div>
      </div>
      <RatingRibbon
        label={t('card.myRating')}
        value={chosen ?? given[title.id] ?? null}
        onChange={(rating) => void rate(rating)}
      />
      {before && beforeRating !== undefined ? (
        <button
          type="button"
          disabled={chosen !== null}
          onClick={() => {
            setFailed(false)
            setPosition(position - 1)
          }}
          style={scoreStyle(beforeRating)}
          className="flex h-12 w-full items-center gap-2.5 rounded-md text-left text-[0.9375rem]/5 outline-none focus-visible:outline-2 focus-visible:outline-focus"
        >
          <Undo2 aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">
            {t('quick.before', { title: before.title })}
          </span>
          <b className="rating-mark">{beforeRating}</b>
        </button>
      ) : null}
      {failed ? (
        <p role="alert" className="text-sm/5 text-destructive">
          {t('quick.failed')}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="ghost" onClick={onClose}>
          {t('quick.finish')}
        </Button>
        <Button
          variant="secondary"
          disabled={chosen !== null}
          onClick={() => next(given)}
        >
          {t('quick.skip')}
        </Button>
      </div>
    </>
  )
}
