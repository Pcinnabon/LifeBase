import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Star, ChevronRight, Mail, Sunrise } from 'lucide-react'
import { RatingPicker } from '@/watchlist/entries/RatingPicker'
import { Button } from '@/components/ui/button'
import { action, badge, row, SeriesCard } from './TodayCards'

const movies = ['sea', 'orbit'] as const
const series = ['north'] as const
const entries = [...series, ...movies, 'dawn', 'rain'] as const
const listOf = (id: string) =>
  id === 'orbit' || id === 'dawn' ? 'collection' : 'list'
const initial = { north: 5 }

export function useTodayWatchlist(
  films: boolean,
  trail: string[],
  open: (...path: string[]) => void,
  num: (label: string) => ReactNode,
) {
  const { t } = useTranslation('showcase')
  const [episodes, setEpisodes] = useState(initial)
  const [ratings, rate] = useState<Record<string, number | null>>({})
  const [accepted, accept] = useState(false)
  const watching = entries.filter(
    (id) => id === 'dawn' || id === 'rain' || (!films && id === 'north'),
  )
  const unrated = movies.filter((id) => !ratings[id])
  function reset() {
    accept(false)
    setEpisodes(initial)
    rate({})
  }
  const page = trail.at(-1)
  const entry = entries.find((id) => id === page)
  const show =
    page === 'now'
      ? watching
      : page === 'club'
        ? ['rain' as const]
        : page === 'unrated'
          ? unrated
          : entries.filter(
              (id) => (!films || id !== 'north') && listOf(id) === page,
            )
  const card = (
    <button
      data-section="watchlist"
      className={row + ' text-left'}
      onClick={() => open('now')}
    >
      {films ? (
        <span className="grid h-20 w-14 place-items-center rounded-md bg-gradient-to-t from-tone to-tone-container text-on-tone">
          <Sunrise size={32} />
        </span>
      ) : (
        <span className={badge}>
          {t('day.north')
            .split(' ')
            .map((word) => word[0])
            .join('')}
        </span>
      )}
      <span className="grid flex-1">
        <small className="font-medium text-on-tone-container">
          {num('H1.4')} {t('day.watching')}
        </small>
        <strong>{t(films ? 'day.dawn' : 'day.north')}</strong>
        <small>
          {films
            ? t('day.movie')
            : t('day.episode', { episode: episodes.north })}
        </small>
      </span>
      <ChevronRight />
    </button>
  )
  const invite = !accepted && (
    <article className={row}>
      <span className={badge}>
        <Mail />
      </span>
      <div className="min-w-32 flex-1">
        <strong>
          {num('H1.6')} {t('day.invite')}
        </strong>
        <p className="text-sm">{t('day.invited')}</p>
      </div>
      <Button
        className={action + ' ml-auto'}
        onClick={() => {
          accept(true)
          open('club')
        }}
      >
        {t('day.accept')}
      </Button>
    </article>
  )
  const events = [
    ['dawn', 'added', 'recent'],
    ['sea', 'rated', 'earlier'],
    ['rain', 'watchingRain', 'afternoon'],
    ['orbit', 'orbitReview', 'morning'],
    ['sea', 'seaFinished', 'yesterday'],
    ['rain', 'rainNote', 'twoDays'],
    ['orbit', 'orbitAdded', 'lastWeek'],
  ] as const
  const feed = (
    <aside className="grid h-fit gap-3">
      <h2 className="font-heading text-lg font-bold">
        {num('H2')} {t('day.feed')}
      </h2>
      {events.map(([id, message, time], index) => (
        <button
          key={message}
          data-event=""
          className="flex w-full items-start gap-3 rounded-lg bg-card p-4 text-left hover:bg-card/80"
          onClick={() => open(listOf(id), id)}
        >
          <span
            data-section={index % 2 ? 'watchlist' : 'workouts'}
            className={badge + ' rounded-full'}
          >
            {t(`day.${message}`)[0]}
          </span>
          <span className="flex-1">
            <strong className="text-sm">
              {num('H2.' + (index + 1))} {t(`day.${message}`)}
            </strong>
            <small className="mt-1 block text-muted-foreground">
              {t(`day.${listOf(id)}`)} · {t(`day.${time}`)}
            </small>
          </span>
        </button>
      ))}
    </aside>
  )
  const summary = unrated.length > 0 && (
    <button
      data-section="watchlist"
      className={row + ' text-left'}
      onClick={() => open('unrated')}
    >
      <span className={badge}>
        <Star />
      </span>
      <span className="flex-1">
        <strong>
          {num('H1.5')} {t('day.rate')}
        </strong>
        <span className="block text-sm text-muted-foreground">
          {t('day.unrated', { count: unrated.length })}
        </span>
      </span>
      <ChevronRight />
    </button>
  )
  const detail = (
    <section
      data-section="watchlist"
      className={page ? 'grid gap-4 py-6' : 'grid gap-4 pb-6'}
    >
      {entry ? (
        <>
          <p className="text-sm text-on-tone-container">
            {t(trail[0] === 'club' ? 'day.club' : `day.${listOf(entry)}`)}
          </p>
          <h2 className="font-heading text-xl font-bold">
            {num('W3')} {t(`day.${entry}`)}
          </h2>
          {entry === 'north' ? (
            <SeriesCard
              episode={episodes.north}
              change={(delta) => setEpisodes({ north: episodes.north + delta })}
              undo={episodes.north > initial.north}
            />
          ) : (
            <>
              <p>{t('day.rate')}</p>
              <RatingPicker
                label={t('day.rate')}
                value={ratings[entry] ?? null}
                onChange={(value) => rate({ ...ratings, [entry]: value })}
              />
            </>
          )}
        </>
      ) : page ? (
        <>
          <h2 className="font-heading text-lg font-bold">
            {num('W2')}{' '}
            {t(
              page === 'now'
                ? 'day.now'
                : page === 'club'
                  ? 'day.club'
                  : page === 'unrated'
                    ? 'day.choose'
                    : page === 'collection'
                      ? 'day.collection'
                      : 'day.list',
            )}
          </h2>
          {show.map((id) => (
            <button
              key={id}
              className={row + ' text-left'}
              onClick={() => open(page, id)}
            >
              <span className="flex-1">
                <strong>{t(`day.${id}`)}</strong>
                <small className="block">
                  {t(page === 'club' ? 'day.club' : `day.${listOf(id)}`)}{' '}
                  {id === 'north' &&
                    t('day.episode', { episode: episodes.north })}
                </small>
              </span>
              {ratings[id]}
              <ChevronRight />
            </button>
          ))}
          {!show.length && t('journey.done')}
        </>
      ) : (
        <>
          <div className="demo-movie-actions relative bg-card">
            <div className="mx-auto grid max-w-2xl gap-3 px-3 py-6 @2xl:px-6">
              <Button className={action} onClick={() => open('now')}>
                {t('day.now')}
              </Button>
              {accepted && (
                <Button className={action} onClick={() => open('club')}>
                  {t('day.club')}
                </Button>
              )}

              {(['list', 'collection'] as const).map((id) => (
                <Button
                  key={id}
                  className={action}
                  variant="secondary"
                  onClick={() => open(id)}
                >
                  {t(`day.${id}`)}
                  <ChevronRight />
                </Button>
              ))}
            </div>
          </div>
          <div className="mx-auto grid w-full max-w-2xl gap-4 px-3 @2xl:px-6">
            {invite}
            {summary}
          </div>
        </>
      )}
    </section>
  )
  return { card, invite, feed, summary, detail, reset }
}
