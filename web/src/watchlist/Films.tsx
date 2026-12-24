import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  TitleSort,
  useListWatchlistLabels,
  type TitleResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { cn } from '@/lib/utils'
import {
  listParams,
  narrowingFilterCount,
  type EntryFilters,
} from './entries/filters'
import { FilmTile } from './entries/FilmTile'
import { useEntries } from './entries/useEntries'
import { useGenres } from './entries/useGenres'
import { ALL_LABELS } from './limits'
import { voiceOf } from './voice'

/** A filter in use, over the posters: a tap removes it. */
function FilterChip({
  name,
  onRemove,
}: {
  name: string
  onRemove: () => void
}) {
  const { t } = useTranslation('watchlist')
  return (
    <button
      type="button"
      aria-label={t('list.remove', { name })}
      onClick={onRemove}
      className="flex min-h-10 min-w-0 items-center gap-1.5 rounded-md bg-tone px-3 text-sm/5 font-semibold text-on-tone outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
    >
      <span className="truncate">{name}</span>
      <X aria-hidden="true" className="size-4 shrink-0" />
    </button>
  )
}

function FilterChips({
  watchlistId,
  filters,
  onChange,
}: {
  watchlistId: string
  filters: EntryFilters
  onChange: (filters: EntryFilters) => void
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const genres = useGenres()
  const labels = useListWatchlistLabels(watchlistId, ALL_LABELS, {
    query: { enabled: filters.label !== undefined },
  })
  const genre = genres.find(({ id }) => id === filters.genre)
  const label = labels.data?.items.find(({ id }) => id === filters.label)
  return (
    <>
      {filters.kind ? (
        <FilterChip
          name={t(`entries.kind.${filters.kind}`)}
          onRemove={() => onChange({ ...filters, kind: undefined })}
        />
      ) : null}
      {genre ? (
        <FilterChip
          name={genre.name}
          onRemove={() => onChange({ ...filters, genre: undefined })}
        />
      ) : null}
      {filters.notRatedByMe ? (
        <FilterChip
          name={s('filters.unrated')}
          onRemove={() => onChange({ ...filters, notRatedByMe: false })}
        />
      ) : null}
      {label ? (
        <FilterChip
          name={label.name}
          onRemove={() => onChange({ ...filters, label: undefined })}
        />
      ) : null}
    </>
  )
}

/** The titles of a watchlist as posters, with what is being looked for above them. */
export function Films({
  watchlist,
  filters,
  onChange,
  openId,
  panel,
  onRate,
}: {
  watchlist: WatchlistResponse
  filters: EntryFilters
  onChange: (filters: EntryFilters) => void
  /** The title whose card is open beside the list. */
  openId?: string
  /** The card of a title, on a wide screen. */
  panel: ReactNode
  onRate?: (title: TitleResponse) => void
}) {
  const { t } = useTranslation('watchlist')
  const entries = useEntries(listParams(watchlist.id, filters))
  const looking = !!filters.q || narrowingFilterCount(filters) > 0
  const beside = (content: ReactNode) =>
    panel ? (
      <div className="grid grid-cols-[minmax(0,1fr)_23.75rem] items-start gap-6">
        {content}
        {panel}
      </div>
    ) : (
      content
    )

  if (!entries.data) {
    return beside(
      entries.isError ? (
        <LoadFailed
          error={entries.error}
          onRetry={() => void entries.refetch()}
        />
      ) : (
        <PageLoading shape="posters" />
      ),
    )
  }
  const titles = entries.data.pages.flatMap((page) => page.items)
  const total = entries.data.pages.at(-1)?.total ?? 0
  if (titles.length === 0) {
    return (
      <Summary
        art={<ChooseArt />}
        title={t('list.noneTitle')}
        text={t('list.noneText')}
      >
        <Button
          onClick={() =>
            onChange({ sort: TitleSort.newest, notRatedByMe: false })
          }
        >
          {t('list.clear')}
        </Button>
      </Summary>
    )
  }
  return beside(
    <section
      aria-busy={entries.isPlaceholderData || undefined}
      className={cn(
        'poster-grid transition-opacity duration-(--duration-base)',
        entries.isPlaceholderData && 'opacity-60',
      )}
    >
      {looking ? (
        <div
          data-wide=""
          className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-2"
        >
          <span role="status">{t('list.found', { count: total })}</span>
          <div className="flex min-w-0 flex-wrap gap-2 empty:hidden">
            <FilterChips
              watchlistId={watchlist.id}
              filters={filters}
              onChange={onChange}
            />
          </div>
        </div>
      ) : null}
      <ul className="contents">
        {titles.map((title) => (
          <FilmTile
            key={title.id}
            title={title}
            voice={voiceOf(watchlist)}
            open={title.id === openId}
            inPlace={!!panel}
            onRate={onRate && (() => onRate(title))}
          />
        ))}
      </ul>
      {entries.hasNextPage ? (
        <div data-wide="" className="grid justify-items-center gap-2.5 pt-2">
          <p className="text-sm/5 text-muted-foreground">
            {t('list.shown', { shown: titles.length, total })}
          </p>
          <Button
            variant="secondary"
            pending={entries.isFetchingNextPage}
            onClick={() => void entries.fetchNextPage()}
          >
            {t('list.more')}
          </Button>
        </div>
      ) : null}
    </section>,
  )
}
