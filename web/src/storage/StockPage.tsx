import { keepPreviousData } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useListStockItems } from '@/api/generated'
import { Block } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { SearchField } from '@/components/SearchField'
import { Skeleton } from '@/components/Skeleton'
import { Button } from '@/components/ui/button'
import { useOnline } from '@/pwa/online'
import { useCategories } from './categories'
import { ItemForm } from './ItemForm'
import { ItemRow } from './ItemRow'
import { ItemSheet } from './ItemSheet'
import { SectionPage } from './SectionPage'
import { WithOverview } from './WithOverview'

const PAGE = 100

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
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [show, setShow] = useState<'home' | 'gone'>('home')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const { categories } = useCategories()
  const words = search.trim()
  const first = useListStockItems(
    // What is looked for is found whether it is at home or not.
    {
      limit: PAGE,
      offset: 0,
      ...(words ? { q: words } : { at_home: show === 'home' }),
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const second = useListStockItems(
    { limit: PAGE, offset: PAGE, at_home: show === 'home' },
    { query: { enabled: limit > PAGE && !words } },
  )
  const items = [
    ...(first.data?.items ?? []),
    ...(limit > PAGE && !words ? (second.data?.items ?? []) : []),
  ]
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
  return (
    <>
      <Block>
        <SearchField
          label={t('home.search')}
          value={search}
          onChange={setSearch}
        />
        {words ? null : (
          <Choices
            label={t('home.all')}
            options={[
              { value: 'home', label: t('stock.have') },
              { value: 'gone', label: t('home.gone') },
            ]}
            value={show}
            onChange={setShow}
          />
        )}
      </Block>
      {first.isError && !first.data ? (
        <LoadFailed error={first.error} onRetry={() => void first.refetch()} />
      ) : first.isPending ? (
        <Block>
          <Skeleton shape="rows" count={4} />
        </Block>
      ) : byCategory.length === 0 ? (
        <Block>
          <p className="py-6 text-center text-muted-foreground">
            {t('home.notFound')}
          </p>
          {words && online ? (
            <Button
              variant="secondary"
              aria-haspopup="dialog"
              onClick={() => setAdding(true)}
            >
              {t('home.add')}
            </Button>
          ) : null}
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
      {!words && (first.data?.total ?? 0) > PAGE && limit === PAGE ? (
        <Button
          variant="secondary"
          className="mx-4 md:mx-0"
          onClick={() => setLimit(PAGE * 2)}
        >
          {t('home.more')}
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
