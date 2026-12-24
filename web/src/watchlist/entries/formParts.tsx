import { useId, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { TitleKind, TitleStatus, useListWatchlistLabels } from '@/api/generated'
import { ChoiceChip } from '@/components/Choices'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { Voice } from '../voice'
import { ALL_LABELS } from '../limits'
import { LABEL_CLASSES } from './colors'
import { useGenres } from './useGenres'

/** Parts shared by the filters, the form of a new title and the form of an old one. */

/** A heading with options under it. */
export function ChoiceGroup({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <h2 className="font-sans text-[0.9375rem]/5 font-bold tracking-normal">
        {label}
      </h2>
      <div className="-mr-2 flex flex-wrap gap-x-1 gap-y-2">{children}</div>
    </div>
  )
}

export function KindChips({
  value,
  onChange,
  children,
}: {
  value: TitleKind | undefined
  onChange: (kind: TitleKind) => void
  /** Before them. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  return (
    <ChoiceGroup label={s('edit.kind')}>
      {children}
      {Object.values(TitleKind).map((kind) => (
        <ChoiceChip
          key={kind}
          selected={kind === value}
          onSelect={() => onChange(kind)}
        >
          {t(`entries.kind.${kind}`)}
        </ChoiceChip>
      ))}
    </ChoiceGroup>
  )
}

export function GenreChips({
  chosen,
  onToggle,
}: {
  chosen: readonly string[]
  onToggle: (genreId: string) => void
}) {
  const { t } = useTranslation('watchlist')
  const genres = useGenres()
  if (genres.length === 0) return null
  return (
    <ChoiceGroup label={t('edit.genres')}>
      {genres.map(({ id, name }) => (
        <ChoiceChip
          key={id}
          selected={chosen.includes(id)}
          onSelect={() => onToggle(id)}
        >
          {name}
        </ChoiceChip>
      ))}
    </ChoiceGroup>
  )
}

/** A chosen label takes its own colour. Nothing while the list has no labels. */
export function LabelChips({
  watchlistId,
  chosen,
  onToggle,
}: {
  watchlistId: string
  chosen: readonly string[]
  onToggle: (labelId: string) => void
}) {
  const { t } = useTranslation('watchlist')
  const labels = useListWatchlistLabels(watchlistId, ALL_LABELS)
  if (!labels.data?.items.length) return null
  return (
    <ChoiceGroup label={t('edit.labels')}>
      {labels.data.items.map((label) => (
        <ChoiceChip
          key={label.id}
          selected={chosen.includes(label.id)}
          chosen={LABEL_CLASSES[label.color]}
          onSelect={() => onToggle(label.id)}
        >
          {label.name}
        </ChoiceChip>
      ))}
    </ChoiceGroup>
  )
}

export function StatusChoice({
  value,
  voice,
  onChange,
}: {
  value: TitleStatus
  voice: Voice
  onChange: (status: TitleStatus) => void
}) {
  const { t } = useTranslation('watchlist')
  return (
    <ChoiceGroup label={t('status.name')}>
      {Object.values(TitleStatus).map((status) => (
        <ChoiceChip
          key={status}
          selected={status === value}
          onSelect={() => onChange(status)}
        >
          {t(`status.${voice}.${status}`)}
        </ChoiceChip>
      ))}
    </ChoiceGroup>
  )
}

/** A text of several lines as a row of a form (Field for one line). */
export function NoteField({
  label,
  ...props
}: ComponentProps<'textarea'> & { label: string }) {
  const id = useId()
  return (
    <div data-slot="field" className="relative">
      <Label
        htmlFor={id}
        className="pointer-events-none absolute top-2 left-0 z-1"
      >
        {label}
      </Label>
      <Textarea id={id} className="min-h-16 pt-7 pb-3" {...props} />
    </div>
  )
}
