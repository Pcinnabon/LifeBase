import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TitleSort, useListTitles } from '@/api/generated'
import { ChoiceChip } from '@/components/Choices'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { extraFilterCount, listParams, type EntryFilters } from './filters'
import { ChoiceGroup, KindChips, LabelChips } from './formParts'
import { GenreChips } from './GenreChips'

/** From the usual orders to the rare ones. */
const ORDER = [
  'newest',
  'oldest',
  'title',
  'top_rated',
  'year_newest',
  'year_oldest',
  'watched_recently',
  'continue_watching',
] as const satisfies readonly TitleSort[]

interface Props {
  watchlistId: string
  filters: EntryFilters
  onChange: (filters: EntryFilters) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The order and the filters of a watchlist. They are used all at once by the button,
 * which says how many titles there will be. */
export function FiltersSheet({ open, onOpenChange, ...props }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        sheet
        showCloseButton
        aria-describedby={undefined}
        className="gap-5 pb-0 max-md:pb-0"
      >
        <Filters {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function Filters({
  watchlistId,
  filters,
  onChange,
  onClose,
}: Omit<Props, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { t } = useTranslation('watchlist')
  const [draft, setDraft] = useState(filters)
  const set = (changes: Partial<EntryFilters>) =>
    setDraft((current) => ({ ...current, ...changes }))
  const count = useListTitles(
    { ...listParams(watchlistId, draft), limit: 1 },
    { query: { placeholderData: keepPreviousData } },
  )
  const apply = (next: EntryFilters) => {
    onChange(next)
    onClose()
  }
  return (
    <>
      <DialogTitle>{t('filters.title')}</DialogTitle>
      <ChoiceGroup label={t('filters.sort')}>
        {ORDER.map((sort) => (
          <ChoiceChip
            key={sort}
            selected={draft.sort === sort}
            onSelect={() => set({ sort })}
          >
            {t(`sort.${sort}`)}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      <KindChips value={draft.kind} onChange={(kind) => set({ kind })}>
        <ChoiceChip
          selected={draft.kind === undefined}
          onSelect={() => set({ kind: undefined })}
        >
          {t('filters.all')}
        </ChoiceChip>
      </KindChips>
      <ChoiceGroup label={t('filters.mine')}>
        {[false, true].map((notRatedByMe) => (
          <ChoiceChip
            key={String(notRatedByMe)}
            selected={draft.notRatedByMe === notRatedByMe}
            onSelect={() => set({ notRatedByMe })}
          >
            {t(notRatedByMe ? 'filters.unrated' : 'filters.all')}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      <LabelChips
        watchlistId={watchlistId}
        chosen={draft.label ? [draft.label] : []}
        onToggle={(label) =>
          set({ label: label === draft.label ? undefined : label })
        }
      />
      {/* The longest group is the last one: the short ones are in sight at once. */}
      <GenreChips
        chosen={draft.genre ? [draft.genre] : []}
        onToggle={(genre) =>
          set({ genre: genre === draft.genre ? undefined : genre })
        }
      />
      {/* Always in reach, however many genres and labels there are. */}
      <div className="sticky bottom-0 -mx-4 grid grid-cols-[1.4fr_1fr] gap-2 bg-popover px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:-mx-6 md:px-6">
        <Button onClick={() => apply(draft)}>
          {count.data
            ? t('filters.applyCount', { count: count.data.total })
            : t('filters.apply')}
        </Button>
        <Button
          variant="ghost"
          disabled={extraFilterCount(draft) === 0}
          onClick={() =>
            apply({
              status: draft.status,
              q: draft.q,
              sort: TitleSort.newest,
              notRatedByMe: false,
            })
          }
        >
          {t('filters.clear')}
        </Button>
      </div>
    </>
  )
}
