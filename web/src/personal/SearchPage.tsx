import { keepPreviousData } from '@tanstack/react-query'
import { Check, Flag, Repeat, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import { useListErrands, type ListErrandsParams } from '@/api/generated'
import { useCurrentUser } from '@/auth/session'
import { Block, RowLink } from '@/components/Block'
import { BarSearch } from '@/layout/BarSearch'
import { openedFrom } from '@/layout/goBack'
import { todayIn } from '@/workouts/format'
import { DONE, SEARCH } from './addresses'
import { ClosedRow } from './DonePage'
import { ErrandBlock, ListState } from './ErrandList'
import { ListPage } from './SectionPage'
import { useErrands } from './useErrandData'
import { useStaying } from './useStaying'

const KINDS = {
  important: { icon: Flag, params: { importance: 'high' } },
  repeating: { icon: Repeat, params: { repeating: true } },
} satisfies Record<string, { icon: LucideIcon; params: ListErrandsParams }>
type Kind = keyof typeof KINDS
const isKind = (text: string | null): text is Kind => !!text && text in KINDS

/** Looks through all errands by their titles; without a word it offers a few lists. */
export function SearchPage() {
  const [params] = useSearchParams()
  const show = params.get('show')
  return isKind(show) ? <Kind key={show} kind={show} /> : <Search />
}

/** The important ones, or those that repeat. */
function Kind({ kind }: { kind: Kind }) {
  const { t } = useTranslation('personal')
  const today = todayIn(useCurrentUser().timezone)
  const { list, finishing } = useStaying(useErrands(KINDS[kind].params))
  return (
    <ListPage title={t(`search.${kind}`)}>
      <ListState list={list} none={t('list.none')}>
        <ErrandBlock errands={list.items} finishing={finishing} today={today} />
      </ListState>
      {finishing.dialog}
    </ListPage>
  )
}

function Search() {
  const { t } = useTranslation('personal')
  const [text, setText] = useState('')
  const words = text.trim()
  return (
    <ListPage
      title={t('search.title')}
      search={
        <BarSearch
          cover
          autoFocus
          label={t('search.label')}
          value={text}
          maxLength={100}
          onChange={({ target }) => setText(target.value)}
          onClear={() => setText('')}
        />
      }
    >
      {words ? <Found words={words} /> : <Offers />}
    </ListPage>
  )
}

function Offers() {
  const { t } = useTranslation('personal')
  const state = openedFrom(useLocation())
  const high = useListErrands({ ...KINDS.important.params, limit: 1 })
  const repeating = useListErrands({ ...KINDS.repeating.params, limit: 1 })
  const done = useListErrands({ view: 'closed', limit: 1 })
  const rows = [
    ['important', `${SEARCH}?show=important`, Flag, high],
    ['repeating', `${SEARCH}?show=repeating`, Repeat, repeating],
    ['done', DONE, Check, done],
  ] as const
  return (
    <Block rows>
      {rows.map(([name, to, icon, { data }]) => (
        <RowLink
          key={name}
          plain
          icon={icon}
          to={to}
          state={state}
          title={t(`search.${name}`)}
          value={data?.total || null}
        />
      ))}
    </Block>
  )
}

function Found({ words }: { words: string }) {
  const { t } = useTranslation('personal')
  const today = todayIn(useCurrentUser().timezone)
  const { list: open, finishing } = useStaying(useErrands({ search: words }))
  const closed = useListErrands(
    { search: words, view: 'closed', limit: 20 },
    { query: { placeholderData: keepPreviousData } },
  )
  // What was ticked off just now is still in its place above.
  const done = (closed.data?.items ?? []).filter(
    ({ id }) => !open.items.some((one) => one.id === id),
  )
  return (
    <>
      {open.items.length > 0 || done.length === 0 ? (
        <ListState list={open} none={t('search.none')}>
          <ErrandBlock
            errands={open.items}
            finishing={finishing}
            today={today}
          />
        </ListState>
      ) : null}
      {done.length > 0 ? (
        <Block rows title={t('done.title')}>
          {done.map((errand) => (
            <ClosedRow key={errand.id} errand={errand} today={today} />
          ))}
        </Block>
      ) : null}
      {finishing.dialog}
    </>
  )
}
