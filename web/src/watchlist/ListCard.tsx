import { ChevronRight, Film } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { TitleStatus, type WatchlistResponse } from '@/api/generated'
import { openedFrom } from '@/layout/goBack'
import { listAddress } from './addresses'
import { PosterImage } from './entries/Poster'
import { voiceOf } from './voice'

/** The last posters added, the newest in front; a glyph in the place of a picture that is
 * not there. */
function Fan({ posters }: { posters: string[] }) {
  const cards = posters.length > 0 ? posters.toReversed() : [null]
  return (
    <span className="poster-fan">
      {cards.map((path) => (
        <span key={path}>
          <Film aria-hidden="true" className="size-6" />
          <PosterImage path={path} size="w185" />
        </span>
      ))}
    </span>
  )
}

/** A watchlist on the page of all lists: its posters, members and what is in it. */
export function ListCard({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation('watchlist')
  const location = useLocation()
  const { member_count: members, title_counts: counts } = watchlist
  const voice = voiceOf(watchlist)
  const statuses = Object.values(TitleStatus).filter((id) => counts[id] > 0)
  return (
    <Link
      to={listAddress(watchlist.id)}
      state={openedFrom(location)}
      className="flex items-center gap-4 rounded-xl bg-card p-4 text-card-foreground transition-[scale,filter] duration-(--duration-press) ease-standard outline-none hover:brightness-[0.98] active:scale-y-[0.98] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus lg:px-5"
    >
      <Fan posters={watchlist.recent_posters} />
      <span className="min-w-0 flex-1">
        <b className="block font-heading text-lg/6 font-bold tracking-[-0.03em] wrap-anywhere">
          {watchlist.name}
        </b>
        <small className="mt-0.5 mb-1.5 block text-[0.9375rem]/5 text-muted-foreground">
          {members > 1 ? t('members', { count: members }) : t('onlyMe')}
        </small>
        <span className="flex flex-wrap gap-x-3.5 gap-y-0.5 text-sm/5 text-muted-foreground">
          {statuses.length === 0 ? t('lists.nothing') : null}
          {statuses.map((status) => (
            <span key={status}>
              <b className="font-semibold text-foreground">{counts[status]}</b>{' '}
              {t(`status.${voice}.${status}`).toLocaleLowerCase()}
            </span>
          ))}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-6 shrink-0" />
    </Link>
  )
}
