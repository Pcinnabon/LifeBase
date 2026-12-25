import { keepPreviousData, useQueries } from '@tanstack/react-query'
import { Package } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import {
  getListExpenseProductsQueryOptions,
  type ExpenseProductResponse,
} from '@/api/generated'
import { Block, RowLink } from '@/components/Block'
import { Choices } from '@/components/Choices'
import { LoadFailed } from '@/components/LoadFailed'
import { PageLoading } from '@/components/PageLoading'
import { SearchField } from '@/components/SearchField'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { ReceiptArt } from '@/illustrations/ReceiptArt'
import { openedFrom } from '@/layout/goBack'
import { isPeriod, PERIODS, type Period } from '@/workouts/statsFormat'
import { ADD, productAddress } from './addresses'
import { useCategories } from './categories'
import { moneyText } from './money'
import { SectionPage } from './SectionPage'

const PAGE = 50

/** What the receipts were made of: how much every product costs the member. */
export function ProductsPage() {
  const { t } = useTranslation('expenses')
  const [params, setParams] = useSearchParams()
  const asked = params.get('period')
  const period: Period = isPeriod(asked) ? asked : 'month'
  const [search, setSearch] = useState('')
  const words = useDeferredValue(search.trim())
  const [pages, setPages] = useState(1)
  const state = openedFrom(useLocation())
  const lists = useQueries({
    queries: Array.from({ length: pages }, (_, index) =>
      getListExpenseProductsQueryOptions(
        {
          period,
          ...(words ? { q: words } : {}),
          limit: PAGE,
          offset: index * PAGE,
        },
        { query: { placeholderData: keepPreviousData } },
      ),
    ),
  })
  const [first] = lists
  const items = lists.flatMap(({ data }) => data?.items ?? [])
  const failed = lists.find(({ isError }) => isError)
  const choosePeriod = (value: Period) => {
    setPages(1)
    setParams(value === 'month' ? {} : { period: value }, {
      replace: true,
      preventScrollReset: true,
    })
  }
  return (
    <SectionPage tab="products">
      <Block className="gap-3">
        <Choices
          label={t('products.period')}
          options={PERIODS.map((value) => ({
            value,
            label: t(`products.periods.${value}`),
          }))}
          value={period}
          onChange={choosePeriod}
        />
        <SearchField
          label={t('products.search')}
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPages(1)
          }}
        />
      </Block>
      {failed ? (
        <LoadFailed
          error={failed.error}
          onRetry={() => void failed.refetch()}
        />
      ) : first.isPending ? (
        <PageLoading shape="rows" />
      ) : items.length > 0 ? (
        <Block rows>
          {items.map((product) => (
            <ProductRow key={product.id} product={product} />
          ))}
        </Block>
      ) : words ? (
        <Block>
          <p className="py-6 text-center text-muted-foreground">
            {t('list.notFound')}
          </p>
        </Block>
      ) : (
        <Summary
          art={<ReceiptArt />}
          title={t('products.emptyTitle')}
          text={t('products.emptyText')}
        >
          <Button asChild>
            <Link to={ADD} state={state}>
              {t('receipt.title')}
            </Link>
          </Button>
          {period === 'all' ? null : (
            <Button variant="secondary" onClick={() => choosePeriod('all')}>
              {t('products.showAll')}
            </Button>
          )}
        </Summary>
      )}
      {(first.data?.total ?? 0) > items.length && items.length > 0 ? (
        <Button
          variant="secondary"
          className="mx-4 md:mx-0"
          onClick={() => setPages(pages + 1)}
        >
          {t('list.more')}
        </Button>
      ) : null}
    </SectionPage>
  )
}

function ProductRow({ product }: { product: ExpenseProductResponse }) {
  const { t, i18n } = useTranslation('expenses')
  const state = openedFrom(useLocation())
  const category = useCategories().of(product.category_id)
  return (
    <RowLink
      to={productAddress(product.id)}
      state={state}
      icon={category?.icon ?? Package}
      title={product.name ?? t('products.unnamed')}
      detail={[
        category?.name,
        t('products.purchases', { count: product.purchases }),
      ]
        .filter(Boolean)
        .join(' · ')}
      value={
        <b className="text-base font-semibold text-foreground">
          {moneyText(product.spent_minor, product.currency, i18n.language, {
            whole: true,
          })}
        </b>
      }
    />
  )
}
