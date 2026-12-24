import { ChevronDown, ChevronUp } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceChip } from '@/components/Choices'
import { Button } from '@/components/ui/button'
import { ChoiceGroup } from './formParts'
import { useGenres } from './useGenres'

/** How many rows are shown while the rest is folded. */
const ROWS = 2

interface Props {
  chosen: readonly string[]
  onToggle: (genreId: string) => void
}

/**
 * The genres. There are almost thirty, so only two rows are shown until the member opens
 * the rest. A chosen genre is always on the screen: those chosen when the group was last
 * folded stand first. A tap never moves a genre from under the finger.
 */
export function GenreChips(props: Props) {
  const genres = useGenres()
  return genres.length > 0 ? <Folding genres={genres} {...props} /> : null
}

function Folding({
  genres,
  chosen,
  onToggle,
}: Props & { genres: ReturnType<typeof useGenres> }) {
  const { t } = useTranslation('watchlist')
  const rows = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [first, setFirst] = useState(chosen)
  /** How many genres the rows hold; null while all are drawn to be measured. */
  const [fits, setFits] = useState<number | null>(null)

  // Before the browser paints, so the full list never flashes.
  useLayoutEffect(() => {
    if (fits !== null || !rows.current) return
    const tops = new Set<number>()
    const chips = Array.from(rows.current.children)
    const beyond = chips.findIndex(
      (chip) =>
        chip instanceof HTMLElement && tops.add(chip.offsetTop).size > ROWS,
    )
    setFits(beyond < 0 ? chips.length : beyond)
  }, [fits])
  useLayoutEffect(() => {
    const box = rows.current
    if (!box) return undefined
    let width = box.offsetWidth
    const observer = new ResizeObserver(() => {
      if (box.offsetWidth !== width) setFits(null)
      width = box.offsetWidth
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const ordered = [
    ...genres.filter(({ id }) => first.includes(id)),
    ...genres.filter(({ id }) => !first.includes(id)),
  ]
  const shown = ordered.filter(
    ({ id }, index) =>
      open || fits === null || index < fits || chosen.includes(id),
  )
  return (
    <ChoiceGroup
      label={t('edit.genres')}
      rows={rows}
      after={
        fits !== null && fits >= genres.length ? null : (
          <Button
            type="button"
            variant="link"
            size="sm"
            aria-expanded={open}
            className="justify-self-start px-3.5 text-sm hover:no-underline"
            onClick={() => {
              if (open) {
                setFirst(chosen)
                setFits(null)
              }
              setOpen(!open)
            }}
          >
            {open
              ? t('edit.fewerGenres')
              : t('edit.moreGenres', { count: genres.length - shown.length })}
            {open ? <ChevronUp /> : <ChevronDown />}
          </Button>
        )
      }
    >
      {shown.map(({ id, name }) => (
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
