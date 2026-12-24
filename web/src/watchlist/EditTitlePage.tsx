import { useEffect, useEffectEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'
import {
  updateTitle,
  type TitleResponse,
  type WatchlistResponse,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { Field } from '@/components/Field'
import { LeaveGuard } from '@/components/LeaveGuard'
import { LoadFailed } from '@/components/LoadFailed'
import { NoteField } from '@/components/NoteField'
import { PageLoading } from '@/components/PageLoading'
import { errorMessage } from '@/i18n/errors'
import { BarSave } from '@/layout/BarSave'
import { useCloseTarget } from '@/layout/closeTarget'
import { useLeaveTo } from '@/layout/goBack'
import { Page } from '@/layout/Page'
import { titleAddress } from './addresses'
import { useRefreshEntries } from './cache'
import {
  changesOf,
  draftOf,
  isEpisodic,
  localToday,
  toggle,
  wrongFields,
  type EntryDraft,
} from './entries/draft'
import { GenreChips } from './entries/GenreChips'
import { KindChips, LabelChips, StatusChoice } from './entries/formParts'
import { useTitle } from './entries/titleCache'
import { NOTE_MAX_LENGTH, TITLE_MAX_LENGTH, YEAR_MAX, YEAR_MIN } from './limits'
import { ListFrame } from './ListFrame'
import { voiceOf } from './voice'

/** Everything about a title that is written, not tapped. */
export function EditTitlePage() {
  const { t } = useTranslation('watchlist')
  const { titleId = '' } = useParams()
  const { search } = useLocation()
  const back = (watchlistId: string) =>
    titleAddress(watchlistId, titleId) + search
  return (
    <ListFrame title={t('edit.title')} back={back}>
      {(watchlist) => (
        <EditTitle
          key={titleId}
          watchlist={watchlist}
          titleId={titleId}
          back={back(watchlist.id)}
        />
      )}
    </ListFrame>
  )
}

function EditTitle({
  watchlist,
  titleId,
  back,
}: {
  watchlist: WatchlistResponse
  titleId: string
  back: string
}) {
  const { t } = useTranslation('watchlist')
  const close = useCloseTarget()
  const { data: title, error, refetch } = useTitle(titleId)
  if (title) return <Form watchlist={watchlist} title={title} back={back} />
  return (
    <Page
      title={t('edit.title')}
      section="watchlist"
      back={back}
      close={close}
      offline={t('offline')}
    >
      {error ? (
        <LoadFailed error={error} onRetry={() => void refetch()} />
      ) : (
        <PageLoading shape="chart" />
      )}
    </Page>
  )
}

function Form({
  watchlist,
  title,
  back,
}: {
  watchlist: WatchlistResponse
  title: TitleResponse
  back: string
}) {
  const { t } = useTranslation()
  const { t: s } = useTranslation('watchlist')
  const form = useId()
  const close = useCloseTarget()
  const leave = useLeaveTo()
  const refresh = useRefreshEntries()
  // What the form was opened with: another member's change does not reset it.
  const [before, setBefore] = useState(title)
  const [draft, setDraft] = useState<EntryDraft>(() => draftOf(title))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const set = (changes: Partial<EntryDraft>) =>
    setDraft((current) => ({ ...current, ...changes }))

  const wrong = wrongFields(draft)
  const valid = Object.values(wrong).every((field) => !field)
  const changed =
    !saved &&
    (Object.keys(changesOf(before, draft)).length > 0 ||
      draft.title.trim() === '')
  // Until something is changed here, the form shows what the server has now.
  if (title !== before && !changed && !saving && !saved) {
    setBefore(title)
    setDraft(draftOf(title))
  }
  // After the guard below has learnt that nothing is left to save.
  const finish = useEffectEvent(() => leave(back))
  useEffect(() => {
    if (saved) finish()
  }, [saved])

  async function store() {
    setSaving(true)
    setError(null)
    try {
      await updateTitle(before.id, changesOf(before, draft))
      await refresh()
    } catch (problem) {
      setError(problem)
      throw problem
    } finally {
      setSaving(false)
    }
  }
  const number = s('edit.numberWrong')
  return (
    <Page
      title={s('edit.title')}
      section="watchlist"
      back={back}
      close={close}
      tools={
        <BarSave form={form} changed={changed} valid={valid} pending={saving} />
      }
    >
      <form
        id={form}
        noValidate
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!changed || !valid || saving) return
          // The page shows why it failed.
          store().then(
            () => setSaved(true),
            () => undefined,
          )
        }}
      >
        <Block className="gap-6">
          {error ? (
            <p role="alert" className="text-sm/5 text-destructive">
              {s('card.notSaved', { reason: errorMessage(t, error) })}
            </p>
          ) : null}
          <Field
            label={s('edit.name')}
            value={draft.title}
            maxLength={TITLE_MAX_LENGTH}
            autoComplete="off"
            error={wrong.title ? s('edit.nameMissing') : undefined}
            onChange={(event) => set({ title: event.target.value })}
          />
        </Block>
        <Block className="gap-6">
          <StatusChoice
            value={draft.status}
            voice={voiceOf(watchlist)}
            onChange={(status) =>
              set({
                status,
                // Watched to the end: today, unless a day is known.
                ...(status === 'done' && !draft.watchedOn
                  ? { watchedOn: localToday() }
                  : {}),
              })
            }
          />
          {draft.status === 'done' ? (
            <Field
              type="date"
              label={s('edit.watchedOn')}
              value={draft.watchedOn}
              max={localToday()}
              onChange={(event) => set({ watchedOn: event.target.value })}
            />
          ) : null}
          {isEpisodic(draft.kind, title.tmdb_type) ? (
            <>
              <Field
                inputMode="numeric"
                label={s('card.season')}
                value={draft.season}
                error={wrong.season ? number : undefined}
                onChange={(event) => set({ season: event.target.value })}
              />
              <Field
                inputMode="numeric"
                label={s('card.episode')}
                value={draft.episode}
                error={wrong.episode ? number : undefined}
                onChange={(event) => set({ episode: event.target.value })}
              />
            </>
          ) : null}
        </Block>
        <Block className="gap-6">
          <LabelChips
            watchlistId={watchlist.id}
            chosen={draft.labelIds}
            onToggle={(id) => set({ labelIds: toggle(draft.labelIds, id) })}
          />
          <NoteField
            label={s('edit.note')}
            value={draft.note}
            maxLength={NOTE_MAX_LENGTH}
            onChange={(event) => set({ note: event.target.value })}
          />
        </Block>
        <Block className="gap-6">
          <KindChips value={draft.kind} onChange={(kind) => set({ kind })} />
          {/* The year of a title found on TMDB comes from there. */}
          {title.tmdb_id === null ? (
            <Field
              inputMode="numeric"
              label={s('edit.year')}
              value={draft.year}
              error={
                wrong.year
                  ? s('edit.yearWrong', { from: YEAR_MIN, to: YEAR_MAX })
                  : undefined
              }
              onChange={(event) => set({ year: event.target.value })}
            />
          ) : null}
          <GenreChips
            chosen={draft.genreIds}
            onToggle={(id) => set({ genreIds: toggle(draft.genreIds, id) })}
          />
        </Block>
      </form>
      <LeaveGuard
        changed={changed}
        text={s('edit.leave', { title: before.title })}
        canSave={valid}
        onSave={store}
      />
    </Page>
  )
}
