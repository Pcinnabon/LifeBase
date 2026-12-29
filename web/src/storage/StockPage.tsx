import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { getListStockItemsQueryOptions } from '@/api/generated'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ChooseArt } from '@/illustrations/ChooseArt'
import { useOnline } from '@/pwa/online'
import { useCategories } from './categories'
import { ItemForm } from './ItemForm'
import { ItemRow } from './ItemRow'
import { ItemSheet } from './ItemSheet'
import { SectionPage } from './SectionPage'
import { usePages } from './usePages'
import { WithOverview } from './WithOverview'

/** The most the API gives at once. */
const PAGE = 100
/** So many pages come together: a home with more than 200 things is a rare one. */
const STEP = 2

/** Everything there is, by category. */
export function StockPage() {
  return (
    <SectionPage tab="stock">
      <WithOverview>{(data) => <Stock today={data.today} />}</WithOverview>
    </SectionPage>
  )
}

function Stock({ today }: { today: string }) {
  const { t } = useTranslation('storage')
  const online = useOnline()
  const [params, setParams] = useSearchParams()
  const show = params.get('show') === 'gone' ? 'gone' : 'home'
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState('')
  const { categories } = useCategories()
  const words = search.trim()
  // What is looked for is found whether it is at home or not.
  const { first, items, left, showMore, startOver } = usePages(
    PAGE,
    (part) =>
      getListStockItemsQueryOptions(
        { ...(words ? { q: words } : { at_home: show === 'home' }), ...part },
        { query: { placeholderData: keepPreviousData } },
      ),
    STEP,
  )
  const byCategory = [
    ...categories.map(({ id, name }) => ({
      id,
      name,
      items: items.filter((item) => item.category_id === id),
    })),
    {
      id: 'none',
      name: t('category.none'),
      items: items.filter(
        (item) => !categories.some((one) => one.id === item.category_id),
      ),
    },
  ].filter((group) => group.items.length > 0)
  const isEmpty = !first.isPending && !first.isError && items.length === 0
  const notFound = isEmpty && words !== ''
  return (
    <>
      <Block className={notFound ? 'bg-transparent pb-0' : undefined}>
        <SearchField
          label={t('home.search')}
          value={search}
          onChange={(value) => {
            setSearch(value)
            startOver()
          }}
        />
        {words ? null : (
          <Choices
            label={t('home.all')}
            options={[
              { value: 'home', label: t('stock.have') },
              { value: 'gone', label: t('home.gone') },
            ]}
            value={show}
            onChange={(value) => {
              startOver()
              setParams(value === 'gone' ? { show: value } : {}, {
                replace: true,
                preventScrollReset: true,
              })
            }}
          />
        )}
      </Block>
      {first.isError && !first.data ? (
        <LoadFailed error={first.error} onRetry={() => void first.refetch()} />
      ) : first.isPending ? (
        <PageLoading shape="rows" />
      ) : notFound ? (
        <Summary
          art={<ChooseArt />}
          title={t('stock.notFound')}
          text={t('stock.notFoundText')}
        >
          {online ? (
            <Button aria-haspopup="dialog" onClick={() => setAdding(true)}>
              {t('stock.addNamed', { name: words })}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => setSearch('')}>
            {t('stock.showAll')}
          </Button>
        </Summary>
      ) : isEmpty ? (
        <Block>
          <p className="text-muted-foreground">
            {t(show === 'gone' ? 'stock.gone' : 'stock.noneHome')}
          </p>
        </Block>
      ) : (
        byCategory.map((group) => (
          <Block key={group.id} rows title={group.name}>
            {group.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                today={today}
                onOpen={() => setOpen(item.id)}
              />
            ))}
          </Block>
        ))
      )}
      {left > 0 ? (
        <Button variant="secondary" className="mx-4 md:mx-0" onClick={showMore}>
          {t('home.more', { left })}
        </Button>
      ) : null}
      {open ? (
        <ItemSheet id={open} today={today} onClose={() => setOpen(null)} />
      ) : null}
      {adding ? (
        <ItemForm name={words} onClose={() => setAdding(false)} />
      ) : null}
    </>
  )
}
