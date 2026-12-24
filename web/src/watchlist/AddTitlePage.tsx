import { ChevronRight, Pencil, Plus } from 'lucide-react'
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  useCreateTitle,
  useSearchMedia,
  type MediaSearchResult,
  type TitleCreate,
  type TitleKind,
  type TitleStatus,
  type WatchlistResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { Summary } from '@/components/Summary'
import { showToast } from '@/components/toastStore'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { BarSearch } from '@/layout/BarSearch'
import { useCloseTarget } from '@/layout/closeTarget'
import { isOpenedFrom, openedFrom, type OpenedFrom } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { addAddress, listAddress, titleAddress } from './addresses'
import { useRefreshEntries } from './cache'
import { isNumberWrong, localToday, toggle } from './entries/draft'
import { GenreChips } from './entries/GenreChips'
import { KindChips, LabelChips, StatusChoice } from './entries/formParts'
import { PosterShot } from './entries/Poster'
import { useGenres } from './entries/useGenres'
import { inText } from './entries/words'
import { TITLE_MAX_LENGTH, YEAR_MAX, YEAR_MIN } from './limits'
import { ListFrame } from './ListFrame'
import { voiceOf } from './voice'

/** TMDB is asked once typing pauses, and only for two letters or more. */
const SEARCH_DELAY_MS = 400
const MIN_QUERY_LENGTH = 2

/**
 * Adding a title: a search of TMDB, then a short form. Both steps have an address, so Back
 * returns to the search with what it found.
 */
export function AddTitlePage() {
  const { t } = useTranslation('watchlist')
  const [params] = useSearchParams()
  const location = useLocation()
  const picked = params.has('new')
  return (
    <ListFrame title={t('add.title')} back={listAddress}>
      {(watchlist) =>
        picked ? (
          <NewTitle
            key={location.key}
            watchlist={watchlist}
            {...formState(location.state)}
            typed={params.get('q') ?? ''}
          />
        ) : (
          <SearchTitles watchlist={watchlist} />
        )
      }
    </ListFrame>
  )
}

/** What the search passes to the form. */
interface FormState extends OpenedFrom {
  /** The result it was opened from; none when the title is typed by hand. */
  found?: MediaSearchResult
  /** The search itself was opened from the watchlist, two steps back in the history. */
  fromList: boolean
}

function formState(state: unknown): Partial<FormState> {
  return typeof state === 'object' ? (state ?? {}) : {}
}

function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

const ROWS =
  'grid grid-cols-[minmax(0,1fr)] rounded-xl bg-card py-1 text-card-foreground'
const ROW =
  'relative flex min-h-25 w-full items-center gap-4 px-4 py-3 text-left outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus [&>svg]:size-6 [&>svg]:shrink-0 [&>svg]:text-on-tone-container'
/** Rows are parted by a line that starts where their text does. */
const ITEM =
  'relative not-first:before:absolute not-first:before:top-0 not-first:before:right-4 not-first:before:left-22 not-first:before:h-px not-first:before:bg-(--outline-variant)'

function RowText({
  title,
  detail,
  known,
}: {
  title: string
  detail: ReactNode
  known?: string
}) {
  return (
    <span className="min-w-0 flex-1">
      <b className="line-clamp-2 text-[1.0625rem]/5.5 font-semibold wrap-anywhere">
        {title}
      </b>
      <small className="mt-0.5 block truncate text-sm/5 text-muted-foreground">
        {detail}
      </small>
      {known ? (
        <small className="mt-1 block text-sm/5 text-on-tone-container">
          {known}
        </small>
      ) : null}
    </span>
  )
}

function SearchTitles({ watchlist }: { watchlist: WatchlistResponse }) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const close = useCloseTarget()
  const navigate = useNavigate()
  const location = useLocation()
  const genres = useGenres()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useDebounced(text.trim(), SEARCH_DELAY_MS)
  const ready = q.length >= MIN_QUERY_LENGTH
  const search = useSearchMedia(
    { q, watchlist_id: watchlist.id },
    { query: { enabled: ready, staleTime: 5 * 60 * 1000, retry: false } },
  )
  // The address keeps the search for Back.
  const keep = useEffectEvent((query: string) => {
    if (query === (params.get('q') ?? '')) return
    setParams(query ? { q: query } : {}, {
      replace: true,
      state: location.state,
    })
  })
  useEffect(() => keep(q), [q])

  const form = {
    pathname: addAddress(watchlist.id),
    search: `?${new URLSearchParams({ new: '', ...(q ? { q } : {}) }).toString()}`,
  }
  const from: FormState = {
    ...openedFrom(location),
    fromList: isOpenedFrom(location, listAddress(watchlist.id)),
  }
  const byHand = (
    <Link to={form} state={from} className={ROW}>
      <span className="grid size-14 shrink-0 place-items-center rounded-md bg-tone-container text-on-tone-container">
        <Pencil aria-hidden="true" className="size-6" />
      </span>
      <RowText title={s('add.manual')} detail={s('add.manualText')} />
      <ChevronRight aria-hidden="true" />
    </Link>
  )
  const byHandButton = (
    <Button asChild variant="secondary">
      <Link to={form} state={from}>
        {s('add.manual')}
      </Link>
    </Button>
  )
  const describe = (result: MediaSearchResult) => {
    const genre = genres.find(({ id }) => id === result.genre_ids[0])
    return [
      t(`entries.kind.${result.suggested_kind}`),
      result.year,
      genre ? inText(genre.name) : null,
    ]
      .filter((part) => part !== null)
      .join(' · ')
  }

  const caption = (content: ReactNode, status = false) => (
    <p
      role={status ? 'status' : undefined}
      className="px-4 pt-3 pb-2 text-base/6"
    >
      {content}
    </p>
  )
  let content: ReactNode
  if (!ready) {
    content = (
      <div className={ROWS}>
        {caption(s('add.start'))}
        <div>{byHand}</div>
      </div>
    )
  } else if (search.data?.items.length === 0) {
    content = (
      <Summary
        art={<ChooseArt />}
        title={s('add.emptyTitle')}
        text={s('add.emptyText')}
      >
        {byHandButton}
      </Summary>
    )
  } else if (search.data) {
    const { items } = search.data
    content = (
      <div className={ROWS}>
        {caption(s('add.found', { count: items.length }), true)}
        <ul>
          {items.map((result) => {
            const known = result.title_id
            const poster = (
              <PosterShot
                path={result.poster_path}
                size="w185"
                className="h-19 w-14 shrink-0"
              />
            )
            const about = (
              <RowText
                title={result.title}
                detail={describe(result)}
                known={known ? s('add.known') : undefined}
              />
            )
            return (
              <li
                key={`${result.tmdb_type}-${result.tmdb_id}`}
                className={ITEM}
              >
                {known ? (
                  <Link to={titleAddress(watchlist.id, known)} className={ROW}>
                    {poster}
                    {about}
                    <ChevronRight aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={ROW}
                    onClick={() =>
                      void navigate(form, {
                        state: { ...from, found: result },
                      })
                    }
                  >
                    {poster}
                    {about}
                    <Plus aria-hidden="true" />
                  </button>
                )}
              </li>
            )
          })}
          <li className={ITEM}>{byHand}</li>
        </ul>
      </div>
    )
  } else if (search.isError) {
    content = (
      <LoadFailed
        title={s('add.failed')}
        error={search.error}
        onRetry={() => void search.refetch()}
      >
        {byHandButton}
      </LoadFailed>
    )
  } else {
    content = <PageLoading shape="finds" />
  }
  return (
    <Page
      title={s('add.title')}
      section="watchlist"
      back={listAddress(watchlist.id)}
      close={close}
      search={
        <BarSearch
          cover
          autoFocus
          label={s('add.search')}
          value={text}
          maxLength={100}
          onChange={(event) => setText(event.target.value)}
          onClear={() => setText('')}
        />
      }
    >
      {content}
    </Page>
  )
}

/** The form of a new title: filled from TMDB, or a name and a year typed by hand. */
function NewTitle({
  watchlist,
  found,
  fromList,
  typed,
}: Partial<FormState> & {
  watchlist: WatchlistResponse
  typed: string
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const close = useCloseTarget()
  const navigate = useNavigate()
  const refresh = useRefreshEntries()
  const [name, setName] = useState(found?.title ?? typed)
  const [year, setYear] = useState('')
  const [kind, setKind] = useState<TitleKind>(found?.suggested_kind ?? 'movie')
  const [status, setStatus] = useState<TitleStatus>('want')
  const [genreIds, setGenreIds] = useState<string[]>(found?.genre_ids ?? [])
  const [labelIds, setLabelIds] = useState<string[]>([])
  /** An empty name is only wrong once the member tried to add it. */
  const [tried, setTried] = useState(false)
  const create = useCreateTitle({
    mutation: {
      onSuccess: (title) => {
        void refresh()
        showToast({
          section: 'watchlist',
          text: s('add.added', { title: title.title }),
        })
        // Back to the list as it was; Back from there does not open the form again.
        if (fromList) void navigate(-2)
        else void navigate(listAddress(watchlist.id), { replace: true })
      },
    },
  })
  const title = name.trim()
  const yearWrong = isNumberWrong(year, YEAR_MIN, YEAR_MAX)

  function submit() {
    setTried(true)
    if (!title || yearWrong || create.isPending) return
    const data: TitleCreate = {
      watchlist_id: watchlist.id,
      title,
      kind,
      status,
      genre_ids: genreIds,
      label_ids: labelIds,
      // A finished one counts from today, in the user's time zone.
      ...(status === 'done' ? { watched_on: localToday() } : {}),
      // The server fetches TMDB's own data; these stay if TMDB cannot be reached.
      ...(found
        ? {
            tmdb_type: found.tmdb_type,
            tmdb_id: found.tmdb_id,
            original_title: found.original_title,
            year: found.year,
            poster_path: found.poster_path,
          }
        : year.trim()
          ? { year: Number(year) }
          : {}),
    }
    create.mutate({ data })
  }
  const back = `${addAddress(watchlist.id)}${typed ? `?${new URLSearchParams({ q: typed }).toString()}` : ''}`
  return (
    <Page title={s('add.form')} section="watchlist" back={back} close={close}>
      <form
        noValidate
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <Block className="gap-6">
          {found ? (
            <div className="flex items-center gap-5">
              <PosterShot
                path={found.poster_path}
                size="w185"
                className="h-33 w-22 shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-lg/6 font-bold wrap-anywhere">
                  {found.title}
                </h2>
                <p className="mt-1 text-[0.9375rem]/5.5 text-muted-foreground">
                  {[found.year, 'TMDB'].filter(Boolean).join(' · ')}
                </p>
                {found.overview ? (
                  <p className="mt-1 line-clamp-3 text-sm/5 text-muted-foreground">
                    {found.overview}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <Field
                label={s('edit.name')}
                value={name}
                maxLength={TITLE_MAX_LENGTH}
                autoComplete="off"
                autoFocus
                error={tried && !title ? s('edit.nameMissing') : undefined}
                onChange={(event) => setName(event.target.value)}
              />
              <Field
                inputMode="numeric"
                label={s('edit.year')}
                value={year}
                error={
                  yearWrong && (tried || year.trim().length > 3)
                    ? s('edit.yearWrong', { from: YEAR_MIN, to: YEAR_MAX })
                    : undefined
                }
                onChange={(event) => setYear(event.target.value)}
              />
            </>
          )}
        </Block>
        <Block className="gap-6">
          <KindChips value={kind} onChange={setKind} />
          <GenreChips
            chosen={genreIds}
            onToggle={(id) => setGenreIds(toggle(genreIds, id))}
          />
        </Block>
        <Block className="gap-6">
          <StatusChoice
            value={status}
            voice={voiceOf(watchlist)}
            onChange={setStatus}
          />
          <LabelChips
            watchlistId={watchlist.id}
            chosen={labelIds}
            onToggle={(id) => setLabelIds(toggle(labelIds, id))}
          />
          {create.error ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {errorMessage(t, create.error)}
            </p>
          ) : null}
          <Button type="submit" pending={create.isPending}>
            {s('add.submit')}
          </Button>
        </Block>
      </form>
    </Page>
  )
}
