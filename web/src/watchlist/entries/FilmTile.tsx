import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import type { TitleResponse } from '@/api/generated'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { titleAddress } from '../addresses'
import { STATUS_ICONS, type Voice } from '../voice'
import { scoreStyle } from './colors'
import { PosterShot } from './Poster'
import { averageText, useTitleWords } from './words'

/** A title in the list: its poster with the average rating, the name and the status. A
 * watched one that the member has not rated asks for a rating instead of the status. */
export function FilmTile({
  title,
  voice,
  open = false,
  inPlace = false,
  onRate,
}: {
  title: TitleResponse
  voice: Voice
  /** Its card stands beside the list. */
  open?: boolean
  /** The card opens beside the list, so the page keeps its place. */
  inPlace?: boolean
  /** Opens quick rating; undefined when nothing can be saved. */
  onRate?: () => void
}) {
  const { t, i18n } = useTranslation('watchlist')
  const { short } = useTitleWords()
  const location = useLocation()
  const Icon = STATUS_ICONS[title.status]
  const average = title.average_rating
  const about = short(title)
  const asks = title.status === 'done' && title.my_rating === null && onRate
  return (
    <li className="film-tile" data-open={open ? '' : undefined}>
      <Link
        to={{
          pathname: titleAddress(title.watchlist_id, title.id),
          search: location.search,
        }}
        state={openedFrom(location)}
        replace={inPlace}
        preventScrollReset={inPlace}
        aria-current={open ? 'true' : undefined}
      >
        <PosterShot path={title.poster_path} size="w342">
          {average === null ? null : (
            <strong style={scoreStyle(average)}>
              <span className="sr-only">
                {t('list.average', {
                  rating: averageText(average, i18n.language),
                })}
              </span>
              <span aria-hidden="true">
                {averageText(average, i18n.language)}
              </span>
            </strong>
          )}
        </PosterShot>
        <b className="mt-2 line-clamp-2 text-sm/4.5 font-semibold wrap-anywhere">
          {title.title}
        </b>
      </Link>
      {about ? (
        // The number of an episode is never cut off.
        <p
          className={cn(
            'text-[0.8125rem]/4.5 text-muted-foreground',
            title.episode === null && 'truncate',
          )}
        >
          {about}
        </p>
      ) : null}
      {asks ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`${t('list.rate')}: ${title.title}`}
          onClick={onRate}
          className="-mx-1 -mb-2 flex min-h-8 items-start gap-1 rounded-md px-1 pt-0.5 text-[0.8125rem]/4.5 font-semibold text-on-tone-container outline-none focus-visible:outline-2 focus-visible:outline-focus"
        >
          <Star aria-hidden="true" className="mt-px size-3.75" />
          {t('list.rate')}
        </button>
      ) : (
        // The longest status fits under a poster on a phone of 320 px too.
        <p className="mt-0.5 flex items-center gap-1 text-[clamp(0.6875rem,3.35vw,0.8125rem)]/4.5 text-muted-foreground">
          <Icon aria-hidden="true" className="size-3.75 shrink-0" />
          {t(`status.${voice}.${title.status}`)}
        </p>
      )}
    </li>
  )
}
