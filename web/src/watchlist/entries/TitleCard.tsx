import { Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import {
  TitleStatus,
  useListWatchlistMembers,
  type TitleResponse,
} from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { PlusOneIcon } from '@/components/PlusOneIcon'
import { Button } from '@/components/ui/button'
import { openedFrom } from '@/layout/goBack'
import { cn } from '@/lib/utils'
import { UserAvatar } from '@/profile/UserAvatar'
import { useOnline } from '@/pwa/online'
import { editAddress } from '../addresses'
import { ALL_MEMBERS } from '../limits'
import { STATUS_ICONS, type Voice } from '../voice'
import { LABEL_CLASSES, scoreStyle } from './colors'
import { isEpisodic } from './draft'
import { PlanTitle } from './PlanTitle'
import { PosterImage } from './Poster'
import { RatingRibbon } from './RatingRibbon'
import { useTitleActions } from './titleCache'
import { dayText } from './words'

type Actions = ReturnType<typeof useTitleActions>

interface PartProps {
  title: TitleResponse
  voice: Voice
  actions: Actions
  /** Nothing can be saved now. */
  readOnly: boolean
}

function Statuses({ title, voice, actions, readOnly }: PartProps) {
  const { t } = useTranslation('watchlist')
  return (
    <div role="group" aria-label={t('status.name')} className="title-status">
      {Object.values(TitleStatus).map((status) => {
        const Icon = STATUS_ICONS[status]
        return (
          <button
            key={status}
            type="button"
            aria-pressed={status === title.status}
            disabled={readOnly}
            onClick={() => {
              if (status !== title.status) void actions.setStatus(status)
            }}
          >
            <Icon aria-hidden="true" className="size-5.5" />
            {t(`status.${voice}.${status}`)}
          </button>
        )
      })}
    </div>
  )
}

/** Where the members stopped in a series. The numbers open the form, the button marks one
 * more episode at once. */
function Progress({ title, actions, readOnly }: PartProps) {
  const { t } = useTranslation('watchlist')
  const location = useLocation()
  const { season, episode } = title
  const numbers =
    season === null && episode === null ? (
      <span>{t('card.noPlace')}</span>
    ) : (
      <>
        <span>
          {t('card.season')}
          <b>{season ?? 1}</b>
        </span>
        <span>
          {t('card.episode')}
          <b>{episode ?? '–'}</b>
        </span>
      </>
    )
  const look =
    'flex min-w-0 flex-1 items-center gap-8 text-sm/5 text-muted-foreground'
  return (
    <div className="title-progress">
      {readOnly ? (
        <div className={look}>{numbers}</div>
      ) : (
        <Link
          to={{
            pathname: editAddress(title.watchlist_id, title.id),
            search: location.search,
          }}
          state={openedFrom(location)}
          className={cn(
            look,
            'rounded-md outline-none focus-visible:outline-2 focus-visible:outline-focus',
          )}
        >
          {numbers}
          <Pencil
            aria-label={t('card.edit')}
            className="ml-auto size-5 shrink-0 text-foreground"
          />
        </Link>
      )}
      {readOnly || title.status !== 'now' ? null : (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('card.next')}
          onClick={() => void actions.nextEpisode()}
        >
          <PlusOneIcon className="size-5" />
        </Button>
      )}
    </div>
  )
}

/** The member's own rating and, in a list with friends, everyone's. */
function Ratings({ title, voice, actions, readOnly }: PartProps) {
  const { t, i18n } = useTranslation('watchlist')
  const me = useCurrentUser()
  const shared = voice === 'shared'
  const members = useListWatchlistMembers(title.watchlist_id, ALL_MEMBERS, {
    query: { enabled: shared },
  })
  const others = title.ratings.flatMap(({ user_id, rating }) => {
    const member = members.data?.items.find((one) => one.user_id === user_id)
    return member && user_id !== me.id ? [{ member, rating }] : []
  })
  return (
    <div className="grid gap-3">
      <div className="flex min-h-8 items-center justify-between">
        <h2 className="font-sans text-base/5 font-bold tracking-normal">
          {t('card.myRating')}
        </h2>
        {title.my_rating === null || readOnly ? null : (
          <Button
            variant="ghost"
            className="h-8 px-0 text-muted-foreground"
            onClick={() => void actions.rate(null)}
          >
            {t('card.clear')}
          </Button>
        )}
      </div>
      <RatingRibbon
        label={t('card.myRating')}
        value={title.my_rating}
        disabled={readOnly}
        onChange={(rating) => void actions.rate(rating)}
      />
      {shared && title.average_rating !== null ? (
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {others.map(({ member, rating }) => (
            <li
              key={member.user_id}
              style={scoreStyle(rating)}
              className="flex min-w-0 items-center gap-2.5"
            >
              <UserAvatar user={member} className="size-9 text-sm" />
              <span className="grid min-w-0">
                <small className="truncate text-[0.8125rem]/4.5 text-muted-foreground">
                  @{member.username}
                </small>
                <b className="font-heading text-base/5 text-(--on-soft-score)">
                  {rating}
                </b>
              </span>
            </li>
          ))}
          <li className="ml-auto grid text-right">
            <small className="text-[0.8125rem]/4.5 text-muted-foreground">
              {t('card.average')}
            </small>
            <b className="font-heading text-base/5">
              {title.average_rating.toLocaleString(i18n.language, {
                maximumFractionDigits: 1,
              })}
            </b>
          </li>
        </ul>
      ) : null}
    </div>
  )
}

/** Labels, the note and the rest that changes in the form. */
function Details({ title, voice, readOnly }: Omit<PartProps, 'actions'>) {
  const { t, i18n } = useTranslation('watchlist')
  const location = useLocation()
  const { labels, note, original_title: original, watched_on: day } = title
  return (
    <>
      {labels.length > 0 ? (
        <ul aria-label={t('edit.labels')} className="flex flex-wrap gap-2">
          {labels.map((label) => (
            <li
              key={label.id}
              className={cn(
                'rounded-md px-3 py-2 text-sm/5 font-semibold wrap-anywhere',
                LABEL_CLASSES[label.color],
              )}
            >
              {label.name}
            </li>
          ))}
        </ul>
      ) : null}
      {note ? (
        <div className="grid gap-1">
          <h2 className="font-sans text-base/5 font-bold tracking-normal">
            {t('card.note')}
          </h2>
          <p className="text-[0.9375rem]/5.5 whitespace-pre-line wrap-anywhere text-muted-foreground">
            {note}
          </p>
        </div>
      ) : null}
      <div className="text-[0.9375rem]/5.5 text-muted-foreground empty:hidden">
        {original && original !== title.title ? (
          <p className="wrap-anywhere">
            {t('card.original', { title: original })}
          </p>
        ) : null}
        {title.status === 'done' && day ? (
          <p>
            {t(`card.watched_${voice}`, { date: dayText(day, i18n.language) })}
          </p>
        ) : null}
      </div>
      {readOnly ? null : (
        <Button asChild variant="secondary">
          <Link
            to={{
              pathname: editAddress(title.watchlist_id, title.id),
              search: location.search,
            }}
            state={openedFrom(location)}
          >
            <Pencil />
            {t('card.edit')}
          </Link>
        </Button>
      )}
    </>
  )
}

const PART = 'grid grid-cols-[minmax(0,1fr)] gap-4 px-4 md:px-7'

/**
 * Everything about a title: a page on a phone, a panel beside the list on a computer. The
 * poster touches what is above it and carries the status, which changes most often.
 */
export function TitleCard({
  title,
  voice,
  panel = false,
  header,
}: {
  title: TitleResponse
  voice: Voice
  panel?: boolean
  /** Under the poster; on a phone the name is in the bar. */
  header?: ReactNode
}) {
  const online = useOnline()
  const actions = useTitleActions(title)
  const [failed, setFailed] = useState<string | null>(null)
  const poster = title.poster_path !== failed ? title.poster_path : null
  const part = { title, voice, actions, readOnly: !online }
  const top = (
    <>
      <Statuses {...part} />
      {isEpisodic(title.kind, title.tmdb_type) &&
      (title.status === 'now' || title.status === 'pause') ? (
        <Progress {...part} />
      ) : null}
      {online && title.status !== 'done' ? (
        <PlanTitle title={title} voice={voice} />
      ) : null}
    </>
  )
  const block = panel ? 'px-5 md:px-5' : 'rounded-xl bg-card py-5'
  return (
    <>
      {poster ? (
        <div className="title-cover">
          <PosterImage
            path={poster}
            size="w780"
            eager
            onFail={() => setFailed(poster)}
          />
          <div className="title-glass">{top}</div>
        </div>
      ) : (
        <div className={cn(PART, block, 'gap-3', panel && 'pt-5')}>{top}</div>
      )}
      {header}
      <section className={cn(PART, block)}>
        <Ratings {...part} />
      </section>
      <section className={cn(PART, block, 'empty:hidden')}>
        <Details {...part} />
      </section>
    </>
  )
}
