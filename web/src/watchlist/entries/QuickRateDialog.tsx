import { useQuery } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  listTitles,
  type ListTitlesParams,
  rateTitle,
  type TitleResponse,
  useListTitles,
} from '@/api/generated'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { errorMessage } from '@/i18n/errors'
import { cn } from '@/lib/utils'
import { useRefreshEntries } from '../cache'
import { genreClasses } from './colors'
import { posterUrl } from './posters'
import { RatingPicker } from './RatingPicker'

/** Watched entries the signed-in member has not rated: the queue of quick rating. */
function unratedParams(watchlistId: string): ListTitlesParams {
  return {
    watchlist_id: watchlistId,
    status: ['done'],
    not_rated_by_me: true,
    sort: 'newest',
  }
}

/** A button with the number of watched entries the member has not rated yet; it opens
 * quick rating and is hidden when there is nothing to rate. */
export function QuickRateButton({ watchlistId }: { watchlistId: string }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const count = useListTitles({ ...unratedParams(watchlistId), limit: 1 })
  const total = count.data?.total ?? 0
  return (
    <>
      {total > 0 ? (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Star />
          {t('entries.quickRate.button', { count: total })}
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="max-h-[92svh] overflow-y-auto sm:max-w-md max-sm:top-auto max-sm:bottom-0 max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none"
          showCloseButton
        >
          {open ? (
            <QuickRate
              watchlistId={watchlistId}
              onDone={() => setOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** One entry at a time: a rating saves it and shows the next; "Skip" moves on. The queue
 * is read once when quick rating opens, so rated entries do not reshuffle it. */
function QuickRate({
  watchlistId,
  onDone,
}: {
  watchlistId: string
  onDone: () => void
}) {
  const { t } = useTranslation()
  const refresh = useRefreshEntries()
  const params = { ...unratedParams(watchlistId), limit: 100 }
  const queue = useQuery({
    // A key outside /api/v1/titles: refreshing the list after each rating must not
    // refetch the queue, or the entries would shift under the member.
    queryKey: ['quick-rate', watchlistId],
    queryFn: ({ signal }) => listTitles(params, { signal }),
    staleTime: Infinity,
    gcTime: 0,
  })
  const [position, setPosition] = useState(0)
  const [rated, setRated] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)

  if (queue.isPending) {
    return (
      <>
        <DialogTitle>{t('entries.quickRate.title')}</DialogTitle>
        <p className="text-muted-foreground">{t('common.loading')}</p>
      </>
    )
  }
  if (queue.isError) {
    return (
      <>
        <DialogTitle>{t('entries.quickRate.title')}</DialogTitle>
        <p role="alert" className="text-destructive">
          {errorMessage(t, queue.error)}
        </p>
      </>
    )
  }
  const items = queue.data.items
  const entry = items[position] as TitleResponse | undefined

  if (entry === undefined) {
    const skipped = items.length - rated
    return (
      <div className="space-y-4">
        <DialogTitle>{t('entries.quickRate.finished')}</DialogTitle>
        <DialogDescription>
          {t('entries.quickRate.summary', { count: rated })}
          {skipped > 0
            ? ` ${t('entries.quickRate.skipped', { count: skipped })}`
            : null}
        </DialogDescription>
        <Button className="w-full" onClick={onDone}>
          {t('entries.quickRate.close')}
        </Button>
      </div>
    )
  }

  const next = () => {
    setError(null)
    setPosition((current) => current + 1)
  }
  const rate = async (rating: number | null) => {
    if (rating === null || saving) return
    setSaving(true)
    setError(null)
    try {
      await rateTitle(entry.id, { rating })
      setRated((current) => current + 1)
      setPosition((current) => current + 1)
      await refresh()
    } catch (failure) {
      setError(failure)
    } finally {
      setSaving(false)
    }
  }
  const meta = [
    t(`entries.kind.${entry.kind}`),
    entry.year === null ? null : String(entry.year),
  ].filter((part) => part !== null)

  return (
    <div className="space-y-4">
      <div className="space-y-1 pr-8">
        <DialogTitle>{t('entries.quickRate.title')}</DialogTitle>
        <DialogDescription>
          {t('entries.quickRate.progress', {
            current: position + 1,
            total: items.length,
          })}
        </DialogDescription>
      </div>
      <div className="flex gap-4">
        {entry.poster_path ? (
          <img
            src={posterUrl(entry.poster_path, 'w342')}
            alt={t('entries.sheet.poster', { title: entry.title })}
            referrerPolicy="no-referrer"
            className="aspect-[2/3] w-28 shrink-0 rounded-lg bg-muted object-cover"
          />
        ) : null}
        <div className="min-w-0 space-y-2">
          <h3 className="text-lg leading-snug font-semibold break-words">
            {entry.title}
          </h3>
          {entry.original_title && entry.original_title !== entry.title ? (
            <p className="text-sm break-words text-muted-foreground">
              {entry.original_title}
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">{meta.join(' · ')}</p>
          <Genres entry={entry} />
        </div>
      </div>
      <RatingPicker
        value={null}
        onChange={(rating) => void rate(rating)}
        label={t('entries.sheet.myRating')}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(t, error)}
        </p>
      ) : null}
      <Button
        variant="ghost"
        className="w-full"
        disabled={saving}
        onClick={next}
      >
        {t('entries.quickRate.skip')}
      </Button>
    </div>
  )
}

function Genres({ entry }: { entry: TitleResponse }) {
  const { i18n } = useTranslation()
  const russian = i18n.language === 'ru'
  if (entry.genres.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {entry.genres.map((genre) => (
        <span
          key={genre.id}
          className={cn(
            'rounded-full px-2 py-0.5 text-xs font-medium',
            genreClasses(genre.tmdb_id),
          )}
        >
          {russian ? genre.name_ru : genre.name_en}
        </span>
      ))}
    </div>
  )
}
