import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  useListWatchlists,
  useListTitles,
  usePlanTitle,
  type TitleStatus,
} from '@/api/generated'
import { Block } from '@/components/Block'
import { ChoiceRow, Choices } from '@/components/Choices'
import { Field } from '@/components/Field'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/i18n/errors'
import { useOnline } from '@/pwa/online'
import { WATCHLISTS_PAGE } from '@/watchlist/limits'

/** What can still be watched. */
const TO_WATCH: TitleStatus[] = ['now', 'want', 'pause']

/** A movie or a series of one of the member's watchlists for an evening. */
export function FilmForm({
  day: given,
  onDone,
}: {
  day: string
  onDone: (day: string | null) => Promise<unknown>
}) {
  const { t: common } = useTranslation()
  const { t } = useTranslation('planner')
  const online = useOnline()
  const [listId, setListId] = useState<string>()
  const [q, setQ] = useState('')
  const [chosen, setChosen] = useState<string>()
  const [day, setDay] = useState(given)
  const [start, setStart] = useState('21:00')
  const lists = useListWatchlists(WATCHLISTS_PAGE)
  const items = lists.data?.items ?? []
  const list = listId ?? items[0]?.id
  const titles = useListTitles(
    {
      watchlist_id: list ?? '',
      status: TO_WATCH,
      sort: 'continue_watching',
      limit: 20,
      ...(q.trim() ? { q: q.trim() } : {}),
    },
    { query: { enabled: !!list } },
  )
  const plan = usePlanTitle({
    mutation: { onSuccess: ({ day: where }) => onDone(where) },
  })
  if (lists.data && items.length === 0) {
    return (
      <Block>
        <p className="py-4 text-center text-muted-foreground">
          {t('film.noLists')}
        </p>
      </Block>
    )
  }
  return (
    <>
      <Block>
        {items.length > 1 ? (
          <Choices
            className="auto-cols-[minmax(6rem,1fr)] overflow-x-auto"
            label={t('film.list')}
            value={list}
            onChange={(id) => {
              setListId(id)
              setChosen(undefined)
            }}
            options={items.map(({ id, name }) => ({ value: id, label: name }))}
          />
        ) : null}
        <Field
          type="search"
          label={t('film.search')}
          value={q}
          onChange={({ target }) => setQ(target.value)}
        >
          <Search
            aria-hidden="true"
            className="absolute right-0 bottom-3 size-5 text-muted-foreground"
          />
        </Field>
        {titles.isLoading || lists.isLoading ? (
          <Skeleton shape="rows" count={3} className="-mx-4" />
        ) : titles.data?.items.length ? (
          <div className="grid gap-1">
            {titles.data.items.map((title) => (
              <ChoiceRow
                key={title.id}
                selected={title.id === chosen}
                onSelect={() => setChosen(title.id)}
                detail={title.year ?? undefined}
              >
                {title.title}
              </ChoiceRow>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">{t('film.none')}</p>
        )}
      </Block>
      <Block title={t('form.when')}>
        <div className="grid grid-cols-2 gap-4">
          <Field
            type="date"
            label={t('form.day')}
            value={day}
            onChange={({ target }) => setDay(target.value)}
          />
          <Field
            type="time"
            label={t('form.start')}
            value={start}
            onChange={({ target }) => setStart(target.value)}
          />
        </div>
      </Block>
      <div className="grid gap-3 px-4 md:px-0">
        {plan.error ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(common, plan.error)}
          </p>
        ) : null}
        <Button
          disabled={!chosen || !day || !start || !online}
          pending={plan.isPending}
          onClick={() => {
            if (chosen) plan.mutate({ data: { title_id: chosen, day, start } })
          }}
        >
          {t('add.submit')}
        </Button>
      </div>
    </>
  )
}
